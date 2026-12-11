import * as SecureStore from "expo-secure-store";
import { create } from "zustand";
import { api, type SafeUser } from "@/api/client";

const TOKEN_KEY = "mentat_token";

interface AuthState {
  user: SafeUser | null;
  token: string | null;
  /** true once the persisted token has been read (and validated). */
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

/**
 * Restores the session from secure storage at app startup.
 * Resolves with true when a valid session exists.
 */
export async function loadAuth(): Promise<boolean> {
  let token: string | null = null;
  try {
    token = await SecureStore.getItemAsync(TOKEN_KEY);
  } catch {
    token = null;
  }
  if (!token) {
    useAuth.getState().markReady();
    return false;
  }
  try {
    const { user } = await api.me(token);
    useAuth.getState().setUser(user, token);
    // Always release the splash, whatever the outcome (see the !token branch).
    useAuth.getState().markReady();
    return true;
  } catch {
    await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {});
    useAuth.getState().setUser(null, null);
    useAuth.getState().markReady();
    return false;
  }
}

/** Persists a new session (login/register). */
export async function saveAuth(user: SafeUser, token: string): Promise<void> {
  await SecureStore.setItemAsync(TOKEN_KEY, token);
  useAuth.getState().setUser(user, token);
}

/** Clears the session (logout). */
export async function clearAuth(): Promise<void> {
  const { token } = useAuth.getState();
  if (token) {
    api.logout(token).catch(() => {});
  }
  await SecureStore.deleteItemAsync(TOKEN_KEY).catch(() => {});
  useAuth.getState().setUser(null, null);
}
