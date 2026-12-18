import { SERVER_URL } from "@/config";
import type { ParsedAction } from "@mentat/ai";
import type {
  Food,
  FoodEntry,
  HealthEntry,
  Med,
  MoneyEntry,
  Task,
  UserGoals,
  User,
} from "@mentat/db";

export interface SafeUser {
  id: string;
  email: string;
  name: string;
  locale: "ru" | "en";
}

export interface AuthResponse {
  user: SafeUser;
  token: string;
}

export interface SyncData {
  tasks: Task[];
  money: MoneyEntry[];
  food: FoodEntry[];
  /** Stage 0021 — the user's foods library (per-100 g reference values). */
  foods: Food[];
  meds: Med[];
  health: HealthEntry[];
  /** Stage 0026 — the user's goals row (0 or 1 rows). */
  goals: UserGoals[];
}

export interface SyncPayload {
  upserts: {
    tasks: Task[];
    money: MoneyEntry[];
    food: FoodEntry[];
    foods: Food[];
    meds: Med[];
    health: HealthEntry[];
    goals: UserGoals[];
  };
  deletes: {
    tasks: string[];
    money: string[];
    food: string[];
    foods: string[];
    meds: string[];
    health: string[];
    goals: string[];
  };
}

export class ApiError extends Error {
  constructor(
    public status: number,
    public body: unknown,
  ) {
    super(`API ${status}`);
    this.name = "ApiError";
  }
}

async function request<T>(
  path: string,
  init: { method?: string; body?: unknown; token?: string | null } = {},
): Promise<T> {
  const res = await fetch(SERVER_URL + path, {
    method: init.method ?? "GET",
    headers: {
      "Content-Type": "application/json",
      ...(init.token ? { Authorization: `Bearer ${init.token}` } : {}),
    },
    body: init.body !== undefined ? JSON.stringify(init.body) : undefined,
  });
  const data: unknown = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(res.status, data);
  return data as T;
}

export const api = {
  login: (email: string, password: string) =>
    request<AuthResponse>("/api/auth/login", {
      method: "POST",
      body: { email, password },
    }),

  register: (name: string, email: string, password: string) =>
    request<AuthResponse>("/api/auth/register", {
      method: "POST",
      body: { name, email, password },
    }),

  /**
   * Stage 0022 — Google sign-in. The ID token comes from the native
   * Google sign-in flow (src/lib/google-signin.ts); the server verifies
   * it and returns the usual `{ user, token }` session.
   */
  googleSignIn: (idToken: string) =>
    request<AuthResponse>("/api/auth/google", {
      method: "POST",
      body: { idToken },
    }),

  logout: (token: string) =>
    request<{ ok: boolean }>("/api/auth/logout", { method: "POST", token }),

  forgotPassword: (email: string) =>
    request<{ ok: boolean; devResetUrl?: string }>(
      "/api/auth/forgot-password",
      {
        method: "POST",
        body: { email },
      },
    ),

  resetPassword: (token: string, password: string) =>
    request<{ ok: boolean }>("/api/auth/reset-password", {
      method: "POST",
      body: { token, password },
    }),

  me: (token: string) => request<{ user: SafeUser }>("/api/me", { token }),

  setLocale: (locale: "ru" | "en", token: string) =>
    request<{ user: SafeUser }>("/api/me", {
      method: "PATCH",
      body: { locale },
      token,
    }),

  syncAll: (token: string) => request<SyncData>("/api/sync/all", { token }),

  sync: (payload: SyncPayload, token: string) =>
    request<{ ok: boolean; applied: Record<string, number> }>("/api/sync", {
      method: "PUT",
      body: payload,
      token,
    }),

  aiParse: (text: string, token: string) =>
    request<{ actions: ParsedAction[] }>("/api/ai/parse", {
      method: "POST",
      body: { text },
      token,
    }),

  /** Manual food add: name + grams → the server AI estimates the values. */
  aiFoodEstimate: (title: string, grams: number, token: string) =>
    request<{ kcal: number; protein: number; fat: number; carbs: number }>(
      "/api/ai/food-estimate",
      {
        method: "POST",
        body: { title, grams },
        token,
      },
    ),

  /**
   * Stage 0016 (temporary): transcribes a whole recording (base64 WAV)
   * through the backend, which sends it to the configured cloud ASR
   * endpoint (polza.ai GigaAM v3, non-streaming). Returns the final
   * text — there are no live partials anymore.
   */
  aiTranscribe: (audioBase64: string, mimeType: string, token: string) =>
    request<{ text: string }>("/api/ai/transcribe", {
      method: "POST",
      body: { audio: audioBase64, mimeType },
      token,
    }),
};

/** Re-exported so app code does not depend on @mentat/ai directly. */
export type { ParsedAction } from "@mentat/ai";
export type { User };
