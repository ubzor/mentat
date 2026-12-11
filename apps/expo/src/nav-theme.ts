import { DarkTheme, DefaultTheme } from "expo-router";
import type { Theme } from "expo-router";

/**
 * Navigation (router) themes: bottom tab bar, headers and back buttons
 * read their colors from here — they do NOT follow `useColorScheme()`
 * on their own, so an explicit theme must be provided (see the
 * `ThemeProvider` in `src/app/_layout.tsx`).
 *
 * Keep these values in sync with the design tokens in `src/global.css`
 * and the accent constants in the settings pattern.
 */
export const navLightTheme: Theme = {
  ...DefaultTheme,
  colors: {
    ...DefaultTheme.colors,
    primary: "#2563EB", // accent (light)
    background: "#FFFFFF",
    card: "#FFFFFF",
    text: "#0A0A0A",
    border: "#E5E5E5",
    notification: "#E7000B",
  },
};

export const navDarkTheme: Theme = {
  ...DarkTheme,
  colors: {
    ...DarkTheme.colors,
    primary: "#5182EF", // accent (dark)
    background: "#0A0A0A",
    card: "#171717",
    text: "#FAFAFA",
    border: "#2E2E2E",
    notification: "#FF6467",
  },
};
