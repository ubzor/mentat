import { createOpenAI } from "@ai-sdk/openai";
import { Output, generateText } from "ai";
import { z } from "zod";

export type Locale = "ru" | "en";

export interface MentatAIConfig {
  baseURL: string;
  apiKey: string;
  model: string;
  whisperModel: string;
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
- food: приём пищи. Поля: title (название продукта без указания количества, например "гречка"), kcal (калории в ккал — если не указаны, реалистично оцени ВСЮ съеденную порцию: если в фразе есть граммы, пересчитай на них, а не на 100 г), protein/fat/carbs (граммы — для ВСЕЙ съеденной порции в готовом виде, а не на 100 г), grams (общие граммы — только если количество в граммах прямо указано в фразе; это вес готовой еды). ВАЖНО: оценивай еду в ГОТОВОМ виде, готовую к употреблению (варёная каша, а не сухая крупа). Ориентиры для готовой еды (ккал на 100 г): гречка варёная — 110 (не 340, как у сухой крупы!), рис варёный — 130, макароны варёные — 130, куриная грудка готовая — 165.
Если в фразе нет ни одного понятного действия — верни пустой массив actions.
Возвращай только то, что прямо сказано в фразе, не выдумывай детали.`;

const RULES_EN = `Parse the user phrase into separate actions of the Mentat app. Phrase titles (the title field) in the user's language.
Possible action types:
- task: a task or reminder. Fields: title, note (if any), date (YYYY-MM-DD, only if mentioned).
- money: an expense, purchase or income. Fields: title, amountCents (smallest currency unit: the number the user said multiplied by 100, e.g. "250" -> 25000), entryType ("expense" | "purchase" | "income"), category (the category: "food" — food, drinks, cafes, restaurants; "transport" — transit, fuel, taxi; "shopping" — clothing, goods, electronics; "bills" — utilities, internet, subscriptions, services; "other" — transfers, salary, cashback, everything else), date (YYYY-MM-DD, if mentioned).
- food: a meal. Fields: title (the food name WITHOUT the amount, e.g. "buckwheat"), kcal (kilocalories — if not stated, estimate the WHOLE eaten portion realistically: if the phrase states grams, scale to them, not to 100 g), protein/fat/carbs (grams — for the WHOLE eaten portion in its ready state, not per 100 g), grams (total grams — only if a gram amount is explicitly stated in the phrase; that is the weight of the ready food). IMPORTANT: estimate food in its COOKED, ready-to-eat state (cooked porridge, not dry groats). Reference values for ready food (kcal per 100 g): cooked buckwheat — 110 (not 340 like dry groats!), cooked rice — 130, cooked pasta — 130, cooked chicken breast — 165.
If there is no recognizable action in the phrase, return an empty actions array.
Return only what is explicitly stated in the phrase; do not invent details.`;

/**
 * Parses a natural-language phrase (ru/en) into structured actions
 * using the Vercel AI SDK with structured outputs.
 */
export async function parsePhrase(
  text: string,
  locale: Locale = "ru",
): Promise<ParsedAction[]> {
  const cfg = getAIConfig();
  const provider = createOpenAI({ baseURL: cfg.baseURL, apiKey: cfg.apiKey });

  const prompt = `${
    locale === "ru" ? RULES_RU : RULES_EN
  }

Фраза (phrase): "${text.replace(/"/g, "'")}"`;

  const { output: result } = await generateText({
    model: provider(cfg.model),
    output: Output.object({ schema: ParsedResult }),
    prompt,
  });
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
Шаг 2. Для каждого ингредиента возьми калорийность и белки/жиры/углеводы на 100 г готового продукта из стандартных таблиц химического состава. Примеры ориентиров (ккал на 100 г; белки/жиры/углеводы в г на 100 г): готовая варёная гречка — 110; 3.4/0.6/21 (сухая крупа — 343). Варёный рис — 130; 2.7/0.3/28 (сухой — 350). Куриная грудка готовая (варёная/запечённая) — 165; 31/3.6/0. Хлеб пшеничный — 265; 9/3/50. Хлеб ржаной — 215; 7/1/41. Батон — 290; 9/3/56. Паштет печёночный — 220; 10/20/1. Куриная печень — 150; 17/8/0.
Шаг 3. Пересчитай значения каждого ингредиента на его фактический вес в порции и просуммируй.
Шаг 4. Проверка: kcal = 4*белки + 9*жиры + 4*углеводы.
Верни только итог для ВСЕЙ порции: kcal — килокалории (целое число), protein/fat/carbs — белки/жиры/углеводы в граммах (округлить до 0.1).`;

const ESTIMATE_EN = `Estimate the nutritional value of a portion step by step.
IMPORTANT: the given amount is the weight of the food in its COOKED, ready-to-eat state (prepared: boiled, cooked, reheated), NOT the weight of dry or raw ingredients. Take the kcal and macros per 100 g of the ready product (cooked buckwheat, not dry groats; prepared meat, not raw).
Step 1. Break the dish into ingredients and assign each an approximate weight in grams so the weights sum to the given amount of the ready portion.
Step 2. For each ingredient take the kcal and protein/fat/carbs per 100 g of the ready product from standard food composition tables. Reference points (kcal per 100 g; protein/fat/carbs in g per 100 g): cooked buckwheat (groats) — 110; 3.4/0.6/21 (dry groats — 343). Cooked white rice — 130; 2.7/0.3/28 (dry — 350). Cooked chicken breast (boiled/baked) — 165; 31/3.6/0. White bread — 265; 9/3/50. Rye bread — 215; 7/1/41. Baguette — 290; 9/3/56. Liver pâté — 220; 10/20/1. Chicken liver — 150; 17/8/0.
Step 3. Scale each ingredient's values to its actual weight in the portion and sum them up.
Step 4. Check: kcal = 4*protein + 9*fat + 4*carbs.
Return only the total for the WHOLE portion: kcal — kilocalories (whole number), protein/fat/carbs — grams (round to 0.1).`;

/** Atwater equation: kcal from macro grams. */
function atwaterKcal(p: number, f: number, c: number): number {
  return 4 * p + 9 * f + 4 * c;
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
 */
export async function transcribe(
  audioBase64: string,
  mimeType: string = "audio/webm",
): Promise<string> {
  const cfg = getAIConfig();
  const bytes = base64ToBytes(audioBase64);
  const ext = MIME_EXT[mimeType] ?? "webm";
  const form = new FormData();
  form.append("model", cfg.whisperModel);
  form.append("file", new Blob([bytes], { type: mimeType }), `audio.${ext}`);

  const res = await fetch(`${cfg.baseURL}/audio/transcriptions`, {
    method: "POST",
    headers: { Authorization: `Bearer ${cfg.apiKey}` },
    body: form,
  });
  if (!res.ok) {
    const body = await res.text();
    throw new Error(`Transcription failed: ${res.status} ${body.slice(0, 300)}`);
  }
  const data = (await res.json()) as { text?: string };
  return (data.text ?? "").trim();
}
