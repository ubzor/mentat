import { createOpenAI } from "@ai-sdk/openai";
import { Output, generateText } from "ai";
import { z } from "zod";

export type Locale = "ru" | "en";

export interface MentatAIConfig {
  baseURL: string;
  apiKey: string;
  model: string;
  whisperModel: string;
  /**
   * Dedicated ASR endpoint (stage 0016, temporary): when all three are
   * set, `transcribe()` sends the audio there (polza.ai GigaAM v3,
   * non-streaming) instead of the main endpoint's WHISPER_MODEL.
   */
  asrBaseURL: string | null;
  asrApiKey: string | null;
  asrModel: string | null;
}

/**
 * Reads the AI configuration from environment variables.
 * Supports any OpenAI-compatible endpoint (BYOK / OpenRouter / local).
 */
export function getAIConfig(): MentatAIConfig {
  const baseURL = process.env.AI_BASE_URL;
  if (!baseURL) {
    throw new Error("AI_BASE_URL is not set");
  }
  return {
    baseURL: baseURL.replace(/\/+$/, ""),
    apiKey: process.env.AI_API_KEY ?? "mentat-local",
    model: process.env.AI_MODEL ?? "gpt-4o-mini",
    whisperModel: process.env.WHISPER_MODEL ?? "whisper-1",
    asrBaseURL: process.env.ASR_API_BASE_URL
      ? process.env.ASR_API_BASE_URL.replace(/\/+$/, "")
      : null,
    asrApiKey: process.env.ASR_API_KEY || null,
    asrModel: process.env.ASR_MODEL || null,
  };
}

/**
 * A single action parsed from a user phrase.
 */
export const ParsedAction = z.discriminatedUnion("type", [
  z.object({
    type: z.literal("task"),
    title: z.string().min(1),
    note: z.string().optional(),
    /** ISO date YYYY-MM-DD, only if mentioned */
    date: z.string().optional(),
  }),
  z.object({
    type: z.literal("money"),
    title: z.string().min(1),
    /** smallest currency unit (cents) */
    amountCents: z.number().int(),
    entryType: z.enum(["expense", "purchase", "income"]),
    /**
     * Expense category (stage 0014). Optional in the schema on purpose:
     * structured outputs handle required enums more reliably when the
     * field can be absent, and consumers default to "other".
     */
    category: z
      .enum(["food", "transport", "shopping", "bills", "other"])
      .optional(),
    /** ISO date YYYY-MM-DD, only if mentioned */
    date: z.string().optional(),
  }),
  z.object({
    type: z.literal("food"),
    title: z.string().min(1),
    /** kilocalories (estimated by the model when not stated) */
    kcal: z.number().int(),
    /** macro grams (estimated by the model) */
    protein: z.number(),
    fat: z.number(),
    carbs: z.number(),
    /** total grams, only if a gram amount is stated in the phrase */
    grams: z.number().optional(),
    /**
     * Stage 0021 — the EXACT name from the user's foods library (the
     * known-foods list in the prompt) when the phrase's food
     * semantically matches one of them. The server then fills
     * kcal/protein/fat/carbs deterministically from the library row
     * (per-100 g × grams) — the model's own numbers are discarded.
     * Absent when nothing in the list matches.
     */
    knownFood: z.string().optional(),
  }),
  // Stage 0016: vitals (blood pressure / pulse / weight). The numeric
  // fields are what gets saved; `title` is a decorative short label in
  // the user's language (shown in the preview card and toasts).
  z.object({
    type: z.literal("health"),
    /** bp — blood pressure, pulse — pulse rate, weight — body weight */
    kind: z.enum(["bp", "pulse", "weight"]),
    title: z.string().min(1),
    /** systolic, mmHg (bp only) */
    systolic: z.number().int().optional(),
    /** diastolic, mmHg (bp only) */
    diastolic: z.number().int().optional(),
    /** beats per minute (pulse only) */
    bpm: z.number().int().optional(),
    /** kilograms (weight only, decimals allowed) */
    weightKg: z.number().optional(),
    /**
     * Only if the user explicitly names a time of day. The app has
     * exactly two vital slots (see the rules): morning / bedtime.
     */
    slot: z.enum(["morning", "bedtime"]).optional(),
  }),
  // Stage 0016 round 2: topping up a medication's remaining supply
  // (the "Пополнения" card on the Health tab). `medName` is what gets
  // matched against the user's regimen app-side; `title` is the
  // decorative short label (the confirm card and the auto-mode toast),
  // the numeric `amount` + `op` are what gets written.
  z.object({
    type: z.literal("stock"),
    /** decorative label in the user's language (e.g. "Золофт +28") */
    title: z.string().min(1),
    /** the medication name as the user said it */
    medName: z.string().min(1),
    /**
     * "add" — top the remaining stock UP BY amount ("Пополни Золофт на
     * 28 таблеток"); "set" — set the remaining stock TO amount
     * ("Установи количество таблеток у Золофт равное 29").
     */
    op: z.enum(["add", "set"]),
    /** units (tablets / capsules / ...), decimals allowed ("половина" → 0.5) */
    amount: z.number(),
  }),
]);

export type ParsedAction = z.infer<typeof ParsedAction>;

const ParsedResult = z.object({
  actions: z.array(ParsedAction),
});

const RULES_RU = `Разбери фразу пользователя на отдельные действия приложения Mentat. Названия (поле title) формулируй на русском языке, как в фразе пользователя.
Возможные типы действий:
- task: задача или напоминание. Поля: title (название), note (заметка, если есть), date (дата YYYY-MM-DD, только если указана).
- money: трата, покупка или доход. Поля: title (что), amountCents (сумма в копейках: число, указанное пользователем, умножить на 100, например "250" -> 25000), entryType ("expense" — расход, "purchase" — покупка, "income" — доход), category (категория: "food" — еда, напитки, кафе, рестораны; "transport" — транспорт, бензин, такси; "shopping" — одежда, товары, электроника; "bills" — коммуналка, интернет, подписки, услуги; "other" — переводы, зарплата, кэшбэк, всё остальное), date (YYYY-MM-DD, если указана).
- food: приём пищи. Поля: title (название продукта без указания количества, например "гречка"), kcal (калории в ккал — если не указаны, реалистично оцени ВСЮ съеденную порцию: если в фразе есть граммы, пересчитай на них, а не на 100 г), protein/fat/carbs (граммы — для ВСЕЙ съеденной порции в готовом виде, а не на 100 г), grams (общие граммы — только если количество в граммах прямо указано в фразе; это вес готовой еды). ВАЖНО: оценивай еду в ГОТОВОМ виде, готовую к употреблению (варёная каша, а не сухая крупа). Ориентиры для готовой еды (ккал на 100 г): гречка варёная — 110 (не 340, как у сухой крупы!), рис варёный — 130, макароны варёные — 130, куриная грудка готовая — 165, индейка готовая — 165, твёрдый сыр — 400 (нежирный сыр — 330).
- health: запись измерения давления, пульса или веса. Поля: kind — "bp" (давление), "pulse" (пульс) или "weight" (вес); title — короткая подпись на языке пользователя (например "Давление 113/71", "Пульс 67", "Вес 89,5"). Для kind "bp": systolic и diastolic — ДВА числа из "X на Y" (например "давление 113 на 71" → systolic=113, diastolic=71); это ОДНО действие health, а не два. Для kind "pulse": bpm — частота пульса в ударах в минуту. Для kind "weight": weightKg — вес в килограммах (дробная часть допустима, "89,5" → 89.5). slot — ТОЛЬКО если время суток прямо названо в фразе: "morning" (утро/утром) или "bedtime" (вечер/вечером/перед сном/до сна/на ночь); если время не названо — поле slot не присылай.
- stock: пополнение запаса препарата (сколько таблеток/капсул ещё осталось в приложении). Поля: title — короткая подпись на языке пользователя (например "Золофт +28" для пополнения, "Золофт = 29" для установки); medName — название препарата ТАК, как его назвал пользователь (например "Золофт"); op — "add", если запас пополняют НА количество ("пополни Золофт на 28 таблеток", "добавь 28 таблеток к Миртазепину"), и "set", если устанавливают/записывают КОНКРЕТНЫЙ остаток ("установи количество таблеток у Золофт равное 29", "запас Золофта теперь 29"); amount — число (дробное допустимо, "половина" → 0.5). ВАЖНО: это НЕ измерение здоровья (health) и НЕ трата (money) — это изменение запаса препарата.
Если в фразе нет ни одного понятного действия — верни пустой массив actions.
Возвращай только то, что прямо сказано в фразе, не выдумывай детали.`;

const RULES_EN = `Parse the user phrase into separate actions of the Mentat app. Phrase titles (the title field) in the user's language.
Possible action types:
- task: a task or reminder. Fields: title, note (if any), date (YYYY-MM-DD, only if mentioned).
- money: an expense, purchase or income. Fields: title, amountCents (smallest currency unit: the number the user said multiplied by 100, e.g. "250" -> 25000), entryType ("expense" | "purchase" | "income"), category (the category: "food" — food, drinks, cafes, restaurants; "transport" — transit, fuel, taxi; "shopping" — clothing, goods, electronics; "bills" — utilities, internet, subscriptions, services; "other" — transfers, salary, cashback, everything else), date (YYYY-MM-DD, if mentioned).
- food: a meal. Fields: title (the food name WITHOUT the amount, e.g. "buckwheat"), kcal (kilocalories — if not stated, estimate the WHOLE eaten portion realistically: if the phrase states grams, scale to them, not to 100 g), protein/fat/carbs (grams — for the WHOLE eaten portion in its ready state, not per 100 g), grams (total grams — only if a gram amount is explicitly stated in the phrase; that is the weight of the ready food). IMPORTANT: estimate food in its COOKED, ready-to-eat state (cooked porridge, not dry groats). Reference values for ready food (kcal per 100 g): cooked buckwheat — 110 (not 340 like dry groats!), cooked rice — 130, cooked pasta — 130, cooked chicken breast — 165, cooked turkey — 165, hard cheese — 400 (low-fat cheese — 330).
- health: logging a blood pressure / pulse / weight measurement. Fields: kind — "bp", "pulse" or "weight"; title — a short label in the user's language (e.g. "BP 113/71", "Pulse 67", "Weight 89.5"). For kind "bp": systolic and diastolic — the TWO numbers of "X over Y" (e.g. "blood pressure 113 over 71" → systolic=113, diastolic=71); this is ONE health action, not two. For kind "pulse": bpm — pulse rate in beats per minute. For kind "weight": weightKg — kilograms (decimals allowed, "89.5" → 89.5). slot — ONLY if a time of day is explicitly stated: "morning" (morning) or "bedtime" (evening / before sleep / at night); if not stated, do NOT send the slot field.
- stock: refilling a medication's remaining supply (how many tablets/capsules are left in the app). Fields: title — a short label in the user's language (e.g. "Zoloft +28" for a top-up, "Zoloft = 29" for setting); medName — the medication name exactly as the user said it (e.g. "Zoloft"); op — "add" when the supply is topped up BY an amount ("refill Zoloft by 28 tablets", "add 28 tablets to Mirtazapine"), "set" when a SPECIFIC remaining count is set/entered ("set the number of Zoloft tablets to 29", "the Zoloft stock is now 29"); amount — the number (decimals allowed, "half" → 0.5). IMPORTANT: this is NOT a health measurement (health) and NOT an expense (money) — it changes a medication's remaining supply.
If there is no recognizable action in the phrase, return an empty actions array.
Return only what is explicitly stated in the phrase; do not invent details.`;

/**
 * Stage 0021 — the dynamic "known foods" prompt section, appended ONLY
 * when the user's foods library is non-empty (with an empty library the
 * parse prompt is byte-identical to the pre-0021 one, so `knownFood` can
 * never be hallucinated from nothing). The LLM's job is NAME matching
 * only (semantic — it copes with Russian inflections, word order and
 * ASR noise); the numbers never enter the prompt — the server fills them
 * from the library row deterministically.
 */
function knownFoodsSection(names: string[], locale: Locale): string {
  const list = names.map((n) => `- ${n}`).join("\n");
  if (locale === "ru") {
    return `
Дополнительное правило для food-действий: поле knownFood — ТОЧНОЕ название из списка «Известные продукты пользователя» ниже (строка без изменений), если еда в фразе совпадает с одним из них. Совпадение — семантическое: один и тот же продукт с учётом падежей, порядка слов и близких синонимов (например, «жареной индейки» = «индейка жареная»). Калории и макросы известной еды подставятся из базы автоматически — выдумывать их не нужно (grams заполни, как обычно, если граммы указаны). Если совпадений нет — поле knownFood НЕ присылай.
Известные продукты пользователя:
${list}`;
  }
  return `
Extra rule for food actions: the knownFood field — the EXACT name from the "User's known foods" list below (the string unchanged) when the phrase's food matches one of them. The match is semantic: the same product with case, word order and close synonyms accounted for (e.g. "fried turkey" = "turkey, fried"). The known food's calories and macros are filled in from the database automatically — do not invent them (fill grams as usual when stated). When nothing matches, do NOT send knownFood.
User's known foods:
${list}`;
}

/**
 * Parses a natural-language phrase (ru/en) into structured actions
 * using the Vercel AI SDK with structured outputs.
 *
 * Stage 0021: `knownFoods` — the user's foods-library names. They are
 * appended to the prompt (see knownFoodsSection) so the model can mark a
 * food action with `knownFood` (exact list name) when it matches one of
 * them; such actions SKIP the stage-0020 plausibility guard here — the
 * calling route overwrites their values deterministically from the
 * library row. Unmatched food actions keep the estimate + guard path.
 */
export async function parsePhrase(
  text: string,
  locale: Locale = "ru",
  knownFoods: string[] = [],
): Promise<ParsedAction[]> {
  const cfg = getAIConfig();
  const provider = createOpenAI({ baseURL: cfg.baseURL, apiKey: cfg.apiKey });

  const known = knownFoods.map((n) => n.trim()).filter(Boolean);
  const knownSection = known.length > 0 ? knownFoodsSection(known, locale) : "";

  const prompt = `${
    locale === "ru" ? RULES_RU : RULES_EN
  }${knownSection}

Фраза (phrase): "${text.replace(/"/g, "'")}"`;

  const { output: result } = await generateText({
    model: provider(cfg.model),
    output: Output.object({ schema: ParsedResult }),
    prompt,
  });
  // Stage 0020 (skipped for stage-0021 library matches): the parse LLM's
  // food estimates are unguarded single-shot guesses — run every food
  // action through the plausibility guard before the values reach the
  // confirm card (implausible pairs are re-estimated via the step-by-step
  // path; see correctFoodAction). A library-matched action's values are
  // replaced by the route from the table row, so the guard is moot for it.
  for (const action of result.actions) {
    if (action.type !== "food") continue;
    const matched = known.some(
      (n) => n.toLowerCase() === (action.knownFood ?? "").trim().toLowerCase(),
    );
    if (!matched) await correctFoodAction(action, locale);
  }
  return result.actions;
}

/**
 * Nutritional estimate for a manual add: the user enters only the food
 * name and the amount in grams; the model returns kcal + macros.
 */
export const FoodEstimate = z.object({
  /** kilocalories, whole */
  kcal: z.number().int(),
  /** grams */
  protein: z.number(),
  fat: z.number(),
  carbs: z.number(),
});

export type FoodEstimate = z.infer<typeof FoodEstimate>;

/**
 * The estimate prompt is step-by-step on purpose: asking a small model for
 * kcal + macros of a multi-ingredient dish in one shot makes it invent
 * unrealistically high fat values (e.g. a 40 g pâté sandwich came back as
 * 131 kcal with 10.5 g fat). Decomposing into ingredients with per-100 g
 * table values, summing, and checking via the Atwater equation keeps the
 * numbers on the order of standard food composition tables.
 */
const ESTIMATE_RU = `Оцени пищевую ценность порции по шагам.
ВАЖНО: указанное количество — это вес еды в ГОТОВОМ, готовом к употреблению виде (приготовленной: сваренной, приготовленной на плите, подогретой), а НЕ вес сухих или сырых ингредиентов. Бери калорийность и макросы на 100 г именно готового продукта (варёная гречка — не сухая крупа, приготовленное мясо — не сырое).
Шаг 1. Разложи блюдо на ингредиенты и назначь каждому примерный вес в граммах так, чтобы сумма весов равнялась указанному количеству готовой порции.
Шаг 2. Для каждого ингредиента возьми калорийность и белки/жиры/углеводы на 100 г готового продукта из стандартных таблиц химического состава. Примеры ориентиров (ккал на 100 г; белки/жиры/углеводы в г на 100 г): готовая варёная гречка — 110; 3.4/0.6/21 (сухая крупа — 343). Варёный рис — 130; 2.7/0.3/28 (сухой — 350). Куриная грудка готовая (варёная/запечённая) — 165; 31/3.6/0. Индейка готовая (варёная/запечённая) — 165; 30/3.6/0. Твёрдый сыр (напр., пармезан) — 400; 30/30/2 (нежирный сыр — 330; 26/22/2). Хлеб пшеничный — 265; 9/3/50. Хлеб ржаной — 215; 7/1/41. Батон — 290; 9/3/56. Паштет печёночный — 220; 10/20/1. Куриная печень — 150; 17/8/0.
Шаг 3. Пересчитай значения каждого ингредиента на его фактический вес в порции и просуммируй.
Шаг 4. Проверка: kcal = 4*белки + 9*жиры + 4*углеводы.
Верни только итог для ВСЕЙ порции: kcal — килокалории (целое число), protein/fat/carbs — белки/жиры/углеводы в граммах (округлить до 0.1).`;

const ESTIMATE_EN = `Estimate the nutritional value of a portion step by step.
IMPORTANT: the given amount is the weight of the food in its COOKED, ready-to-eat state (prepared: boiled, cooked, reheated), NOT the weight of dry or raw ingredients. Take the kcal and macros per 100 g of the ready product (cooked buckwheat, not dry groats; prepared meat, not raw).
Step 1. Break the dish into ingredients and assign each an approximate weight in grams so the weights sum to the given amount of the ready portion.
Step 2. For each ingredient take the kcal and protein/fat/carbs per 100 g of the ready product from standard food composition tables. Reference points (kcal per 100 g; protein/fat/carbs in g per 100 g): cooked buckwheat (groats) — 110; 3.4/0.6/21 (dry groats — 343). Cooked white rice — 130; 2.7/0.3/28 (dry — 350). Cooked chicken breast (boiled/baked) — 165; 31/3.6/0. Cooked turkey (boiled/baked) — 165; 30/3.6/0. Hard cheese (e.g. parmesan) — 400; 30/30/2 (low-fat cheese — 330; 26/22/2). White bread — 265; 9/3/50. Rye bread — 215; 7/1/41. Baguette — 290; 9/3/56. Liver pâté — 220; 10/20/1. Chicken liver — 150; 17/8/0.
Step 3. Scale each ingredient's values to its actual weight in the portion and sum them up.
Step 4. Check: kcal = 4*protein + 9*fat + 4*carbs.
Return only the total for the WHOLE portion: kcal — kilocalories (whole number), protein/fat/carbs — grams (round to 0.1).`;

/** Atwater equation: kcal from macro grams. */
function atwaterKcal(p: number, f: number, c: number): number {
  return 4 * p + 9 * f + 4 * c;
}

/**
 * Stage 0020 — plausibility limits for LLM-estimated food values.
 *
 * MAX_KCAL_PER_GRAM: no real food exceeds ~8 kcal/g (butter is the
 * real-world maximum at ~7.3 kcal/g; even pure fat is 9 kcal/g and no food
 * is 100% fat). A higher density means the model returned a per-100 g
 * number or hallucinated (2026-12-17 incident: 495 kcal for a 30 g turkey
 * portion = 16.5 kcal/g; 100 kcal for 10 g cheese = 10 kcal/g).
 *
 * DRY_MATTER_FACTOR: protein + fat + carbs (the portion's dry matter) can
 * never exceed the portion's total weight; the 10 % margin absorbs the
 * model's rounding (incident: 30 g protein + 33 g fat in a 30 g portion).
 */
const MAX_KCAL_PER_GRAM = 8;
const DRY_MATTER_FACTOR = 1.1;

/**
 * Stage 0020 — guards an LLM-estimated (kcal, macros) pair for a food
 * portion:
 *  1. Atwater consistency — when the kcal contradicts the model's own
 *     macros beyond max(5 kcal, 5 %), trust the macro-derived value (the
 *     same guard `estimateFoodValues` applies to its own output);
 *  2. physical plausibility, only when a gram amount is known — the energy
 *     density must not exceed MAX_KCAL_PER_GRAM and the dry matter must not
 *     exceed DRY_MATTER_FACTOR × grams.
 * Returns the corrected values, or null when the pair describes nothing
 * the user could have eaten (then the caller should re-estimate).
 */
function guardFoodValues(
  kcal: number,
  protein: number,
  fat: number,
  carbs: number,
  grams: number | undefined,
): { kcal: number; protein: number; fat: number; carbs: number } | null {
  const macroKcal = atwaterKcal(protein, fat, carbs);
  let fixed = kcal;
  if (
    macroKcal > 0 &&
    kcal > 0 &&
    Math.abs(kcal - macroKcal) > Math.max(5, 0.05 * macroKcal)
  ) {
    fixed = Math.round(macroKcal);
  }
  if (grams && grams > 0) {
    if (fixed / grams > MAX_KCAL_PER_GRAM) return null;
    if (protein + fat + carbs > grams * DRY_MATTER_FACTOR) return null;
  }
  return { kcal: fixed, protein, fat, carbs };
}

/**
 * Stage 0020 — post-processes a food action estimated by the parse LLM
 * (in place).
 *
 * The parse path is a single-shot "extract + estimate" call: unlike the
 * manual-add path (`estimateFoodValues` — step-by-step decomposition
 * prompt + per-100 g anchors + Atwater instruction + guard) it has no
 * discipline around the numbers, so the model occasionally returns
 * physically impossible values (2026-12-17 incident). When the pair is
 * rejected by `guardFoodValues` it is replaced by a fresh estimate from
 * the proven step-by-step path; when that fails (no grams to estimate
 * from, or the AI endpoint errors) the macros are kept and the kcal is at
 * least made consistent with them via the Atwater equation.
 */
async function correctFoodAction(
  action: Extract<ParsedAction, { type: "food" }>,
  locale: Locale,
): Promise<void> {
  const grams = action.grams ?? undefined;
  const guarded = guardFoodValues(
    action.kcal,
    action.protein,
    action.fat,
    action.carbs,
    grams,
  );
  if (guarded) {
    action.kcal = guarded.kcal;
    return;
  }
  if (grams && grams > 0) {
    try {
      const est = await estimateFoodValues(action.title, grams, locale);
      action.kcal = est.kcal;
      action.protein = est.protein;
      action.fat = est.fat;
      action.carbs = est.carbs;
      return;
    } catch {
      // fall through to the macro-derived fallback
    }
  }
  const macroKcal = atwaterKcal(action.protein, action.fat, action.carbs);
  if (macroKcal > 0) action.kcal = Math.round(macroKcal);
}

export async function estimateFoodValues(
  title: string,
  grams: number,
  locale: Locale = "ru",
): Promise<FoodEstimate> {
  const cfg = getAIConfig();
  const provider = createOpenAI({ baseURL: cfg.baseURL, apiKey: cfg.apiKey });

  const prompt = `${
    locale === "ru" ? ESTIMATE_RU : ESTIMATE_EN
  }

Фраза (item): "${title.replace(/"/g, "'")}", количество (amount): ${Math.round(grams)} г (g)`;

  const { output } = await generateText({
    model: provider(cfg.model),
    output: Output.object({ schema: FoodEstimate }),
    prompt,
  });

  // Guard against model noise: when the returned kcal contradicts the model's
  // own macros (deviation beyond max(5 kcal, 5%)), trust the macro-derived value.
  const macroKcal = atwaterKcal(output.protein, output.fat, output.carbs);
  if (
    macroKcal > 0 &&
    output.kcal > 0 &&
    Math.abs(output.kcal - macroKcal) > Math.max(5, 0.05 * macroKcal)
  ) {
    output.kcal = Math.round(macroKcal);
  }
  return output;
}

const MIME_EXT: Record<string, string> = {
  "audio/webm": "webm",
  "audio/ogg": "ogg",
  "audio/mpeg": "mp3",
  "audio/mp4": "m4a",
  "audio/aac": "aac",
  "audio/wav": "wav",
  "audio/flac": "flac",
};

/** base64 -> bytes, portable across Node (>=16) and Hermes (both have atob). */
function base64ToBytes(b64: string) {
  const binary = atob(b64);
  const bytes = new Uint8Array(binary.length);
  for (let i = 0; i < binary.length; i++) {
    bytes[i] = binary.charCodeAt(i);
  }
  return bytes;
}

/**
 * Transcribes audio (base64) to text via the Whisper-compatible
 * /audio/transcriptions endpoint of the configured endpoint.
 *
 * Stage 0016 (temporary): when the dedicated ASR endpoint is configured
 * (ASR_API_BASE_URL / ASR_API_KEY / ASR_MODEL — polza.ai GigaAM v3,
 * non-streaming) the file goes there; otherwise the main endpoint's
 * WHISPER_MODEL.
 */
export async function transcribe(
  audioBase64: string,
  mimeType: string = "audio/webm",
): Promise<string> {
  const cfg = getAIConfig();
  const base = cfg.asrBaseURL ?? cfg.baseURL;
  const key = cfg.asrApiKey ?? cfg.apiKey;
  const model = cfg.asrModel ?? cfg.whisperModel;
  const bytes = base64ToBytes(audioBase64);
  const ext = MIME_EXT[mimeType] ?? "webm";
  const form = new FormData();
  form.append("model", model);
  form.append("file", new Blob([bytes], { type: mimeType }), `audio.${ext}`);

  const res = await fetch(`${base}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${key}` },
    body: form,
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Transcription failed: ${res.status} ${body.slice(0, 300)}`);
  }
  const data = (await res.json()) as { text?: string };
  return (data.text ?? "").trim();
}
