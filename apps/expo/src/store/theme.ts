import * as SecureStore from "expo-secure-store";
import { create } from "zustand";

export type ThemeMode = "light" | "dark" | "system";

const THEME_KEY = "mentat_theme";

interface ThemeState {
  mode: ThemeMode;
  /** true once the persisted mode has been read. */
  ready: boolean;
  setMode: (mode: ThemeMode) => void;
}

export const useTheme = create<ThemeState>((set) => ({
  mode: "system",
  ready: false,
  setMode: (mode) => {
    set({ mode });
    SecureStore.setItemAsync(THEME_KEY, mode).catch(() => {});
  },
}));

/** Reads the persisted theme mode at app startup (default: system). */
export async function loadTheme(): Promise<void> {
  let saved: string | null = null;
  try {
    saved = await SecureStore.getItemAsync(THEME_KEY);
  } catch {
    saved = null;
  }
  if (saved === "light" || saved === "dark" || saved === "system") {
    useTheme.setState({ mode: saved, ready: true });
  } else {
    useTheme.setState({ ready: true });
  }
}
