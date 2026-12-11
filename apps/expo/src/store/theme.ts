import * as SecureStore from "expo-secure-store";
import { Appearance, useColorScheme } from "react-native";
import { colorScheme as cssColorScheme } from "react-native-css";
import { create } from "zustand";

export type ThemeMode = "light" | "dark" | "system";

const THEME_KEY = "mentat_theme";

/**
 * Applies the mode to both scheme sources the app styles from:
 * 1. RN's app-level override — native widgets (Alerts, keyboard) and
 *    `Appearance.getColorScheme()` readers.
 * 2. The react-native-css (NativeWind v5) scheme observable — CSS
 *    `@media (prefers-color-scheme: dark)` tokens re-evaluate live only
 *    through it: it listens to native appearance-change events, which a
 *    programmatic `Appearance.setColorScheme()` does not emit.
 *
 * System mode must NOT set the observable to `null`: the media query is
 * evaluated with strict equality (`"dark" === value`), so `null` matches
 * nothing and the CSS layer silently pins to light tokens until the next
 * real OS appearance event. Instead, seed it with the current system
 * scheme — `Appearance.getColorScheme()` reads it live from native in
 * "auto" mode — and let native events keep it updated afterwards.
 */
function applyScheme(mode: ThemeMode): void {
  Appearance.setColorScheme(mode === "system" ? "auto" : mode);
  if (mode === "system") {
    const system = Appearance.getColorScheme();
    if (system) cssColorScheme.set(system);
  } else {
    cssColorScheme.set(mode);
  }
}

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
    // Take effect immediately, not on a later render pass.
    applyScheme(mode);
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
  const mode: ThemeMode =
    saved === "light" || saved === "dark" || saved === "system" ? saved : "system";
  // Apply before `ready` flips: the root layout gates content on `ready`,
  // so the first render must already resolve with the correct scheme.
  applyScheme(mode);
  useTheme.setState({ mode, ready: true });
}

/**
 * The effective color scheme for custom (non-CSS-token) styling.
 * RN's `useColorScheme()` keeps a stale value after a programmatic
 * `setColorScheme()` (no JS change event is emitted on Android), so an
 * explicit mode is returned directly; in system mode it follows the OS.
 * Always calls `useColorScheme()` unconditionally (hook order is stable).
 */
export function useAppScheme(): "light" | "dark" {
  const { mode } = useTheme();
  const system = useColorScheme();
  return mode === "system" ? (system ?? "light") : mode;
}
