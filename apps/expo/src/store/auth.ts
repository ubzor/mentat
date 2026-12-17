import * as SecureStore from "expo-secure-store";
import { create } from "zustand";
import { api, ApiError, type SafeUser } from "@/api/client";
import { getDb } from "@/db";
import {
  foodEntries,
  foods,
  healthEntries,
  meds,
  moneyEntries,
  outbox,
  tasks,
} from "@/db/schema-client";

const TOKEN_KEY = "mentat_token";
/** Stage 0022: the SafeUser JSON cached next to the token (offline entry). */
const USER_KEY = "mentat_user";

interface AuthState {
  user: SafeUser | null;
  token: string | null;
  /** true once the persisted session has been resolved (offline counts). */
  ready: boolean;
  setUser: (user: SafeUser | null, token: string | null) => void;
  markReady: () => void;
}

export const useAuth = create<AuthState>((set) => ({
  user: null,
  token: null,
  ready: false,
  setUser: (user, token) => set({ user, token }),
  markReady: () => set({ ready: true }),
}));

function parseCachedUser(raw: string | null): SafeUser | null {
  if (!raw) return null;
  try {
    const u = JSON.parse(raw);
    if (u && typeof u.id === "string" && typeof u.email === "string") {
      return u as SafeUser;
    }
    return null;
  } catch {
    return null;
  }
}

/** True when the SERVER definitively rejected the session (invalid/expired token). */
function isSessionInvalid(e: unknown): boolean {
  return e instanceof ApiError && e.status === 401;
}

/**
 * Restores the session at app startup.
 *
 * Stage 0022 — the pre-fix version deleted the stored token on ANY
 * failure of `/api/me`, which included "the server is down / restarting"
 * (a network error): every backend restart effectively logged the user
 * out. New semantics:
 *
 * - token + cached user → enter the app IMMEDIATELY (the app is
 *   offline-first anyway; local data is usable without the server) and
 *   re-validate in the background:
 *     200 → refresh the cached user;
 *     401 → the session is really dead → local sign-out → login screen;
 *     network error → stay in the app; the 30 s sync cycle re-validates
 *     (any 200 from an authed endpoint proves the token, a 401 signs out).
 * - token without a cached user (edge case) → one synchronous
 *   `/api/me` round trip; only a definitive 401 burns the token.
 */
export async function loadAuth(): Promise<void> {
  const [token, cachedUserRaw] = await Promise.all([
    SecureStore.getItemAsync(TOKEN_KEY).catch(() => null),
    SecureStore.getItemAsync(USER_KEY).catch(() => null),
  ]);
  const cachedUser = parseCachedUser(cachedUserRaw);

  if (token && cachedUser) {
    useAuth.getState().setUser(cachedUser, token);
    useAuth.getState().markReady();
    validateSession(); // fire-and-forget
    return;
  }

  if (token) {
    try {
      const { user } = await api.me(token);
      await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user)).catch(() => {});
      useAuth.getState().setUser(user, token);
      useAuth.getState().markReady();
      return;
    } catch (e) {
      if (isSessionInvalid(e)) {
        await Promise.all([
          SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {}),
          SecureStore.deleteItemAsync(USER_KEY).catch(() => {}),
        ]);
      }
      // Network failure: keep the token (it may be perfectly valid),
      // the user simply lands on the login screen.
      useAuth.getState().markReady();
      return;
    }
  }

  useAuth.getState().markReady();
}

/**
 * Background re-validation after an optimistic entry (see loadAuth).
 * A definitive 401 signs the user out locally; a network error keeps
 * the session (the sync cycle retries later).
 */
async function validateSession(): Promise<void> {
  const { token } = useAuth.getState();
  if (!token) return;
  try {
    const { user } = await api.me(token);
    await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user)).catch(() => {});
    useAuth.getState().setUser(user, token);
  } catch (e) {
    if (isSessionInvalid(e)) {
      await signOutLocal();
    }
  }
}

/** Persists a new session (login / register / Google). */
export async function saveAuth(user: SafeUser, token: string): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
  await SecureStore.setItemAsync(USER_KEY, JSON.stringify(user));
  useAuth.getState().setUser(user, token);
}

/**
 * Stage 0022 — wipe ALL local user data (the 6 record tables + outbox)
 * so rows of a previous account never linger in the device database.
 * Runs on every sign-out / account switch.
 */
function wipeLocalData(): void {
  try {
    const d = getDb();
    d.delete(tasks).run();
    d.delete(moneyEntries).run();
    d.delete(foodEntries).run();
    d.delete(foods).run();
    d.delete(meds).run();
    d.delete(healthEntries).run();
    d.delete(outbox).run();
  } catch (e) {
    console.warn("[auth] failed to wipe local data:", e);
  }
}

/**
 * Local sign-out: clear the stored session, wipe local user data, reset
 * the state (the root layout's Stack.Protected guard then redirects to
 * the login screen). Does NOT call the server — this is also the path
 * for "the server told us the session is dead", where a logout call
 * would be pointless. `clearAuth()` adds the best-effort server call
 * for the explicit user-initiated logout.
 */
export async function signOutLocal(): Promise<void> {
  await Promise.all([
    SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {}),
    SecureStore.deleteItemAsync(USER_KEY).catch(() => {}),
  ]);
  wipeLocalData();
  useAuth.getState().setUser(null, null);
}

/** Clears the session (explicit logout from the settings screen). */
export async function clearAuth(): Promise<void> {
  const { token } = useAuth.getState();
  if (token) {
    api.logout(token).catch(() => {});
  }
  await signOutLocal();
}
