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
    /** ISO date YYYY-MM-DD, only if mentioned */
    date: z.string().optional(),
  }),
  z.object({
    type: z.literal("food"),
    title: z.string().min(1),
    /** kilocalories */
    kcal: z.number().int(),
    /** grams, only if mentioned */
    protein: z.number().optional(),
    fat: z.number().optional(),
    carbs: z.number().optional(),
  }),
]);

export type ParsedAction = z.infer<typeof ParsedAction>;

const ParsedResult = z.object({
  actions: z.array(ParsedAction),
});

const RULES_RU = `Разбери фразу пользователя на отдельные действия приложения Mentat.
Возможные типы действий:
- task: задача или напоминание. Поля: title (название), note (заметка, если есть), date (дата YYYY-MM-DD, только если указана).
- money: трата, покупка или доход. Поля: title (что), amountCents (сумма в копейках: число, указанное пользователем, умножить на 100, например "250" -> 25000), entryType ("expense" — расход, "purchase" — покупка, "income" — доход), date (YYYY-MM-DD, если указана).
- food: приём пищи. Поля: title (что съел), kcal (калории в ккал), protein/fat/carbs (граммы, только если указаны).
Если в фразе нет ни одного понятного действия — верни пустой массив actions.
Возвращай только то, что прямо сказано в фразе, не выдумывай детали.`;

const RULES_EN = `Parse the user phrase into separate actions of the Mentat app.
Possible action types:
- task: a task or reminder. Fields: title, note (if any), date (YYYY-MM-DD, only if mentioned).
- money: an expense, purchase or income. Fields: title, amountCents (smallest currency unit: the number the user said multiplied by 100, e.g. "250" -> 25000), entryType ("expense" | "purchase" | "income"), date (YYYY-MM-DD, if mentioned).
- food: a meal. Fields: title (what was eaten), kcal (kilocalories), protein/fat/carbs (grams, only if mentioned).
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
