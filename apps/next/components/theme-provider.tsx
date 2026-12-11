"use client";

import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useLayoutEffect,
  useMemo,
  useState,
  type ReactNode,
} from "react";

interface ThemeContextValue {
  /** What is actually on screen right now (null until the system scheme is known). */
  resolved: "light" | "dark" | null;
  /** Explicit user choice, or null = follow the browser. */
  choice: "light" | "dark" | null;
  /** Switch to the opposite of the resolved theme and persist the choice. */
  toggle: () => void;
}

const STORAGE_KEY = "mentat_theme";

const ThemeContext = createContext<ThemeContextValue | null>(null);

function readChoice(): "light" | "dark" | null {
  try {
    const saved = localStorage.getItem(STORAGE_KEY);
    return saved === "light" || saved === "dark" ? saved : null;
  } catch {
    return null;
  }
}

function systemScheme(): "light" | "dark" {
  return window.matchMedia("(prefers-color-scheme: dark)").matches
    ? "dark"
    : "light";
}

export function ThemeProvider({ children }: { children: ReactNode }) {
  // Lazy initializer reads the same source as the no-FOUC inline script in
  // app/layout.tsx, so React state and the DOM never disagree.
  const [choice, setChoice] = useState<"light" | "dark" | null>(() =>
    typeof window === "undefined" ? null : readChoice(),
  );
  const [system, setSystem] = useState<"light" | "dark" | null>(null);

  // Re-apply after React clears <html> on the dev StrictMode remount
  // (no-op in production — see docs: preventing-flash-before-hydration).
  useLayoutEffect(() => {
    if (choice) document.documentElement.setAttribute("data-theme", choice);
  }, [choice]);

  useEffect(() => {
    setSystem(systemScheme());
    const mq = window.matchMedia("(prefers-color-scheme: dark)");
    const onChange = (e: MediaQueryListEvent) =>
      setSystem(e.matches ? "dark" : "light");
    mq.addEventListener("change", onChange);
    return () => mq.removeEventListener("change", onChange);
  }, []);

  const resolved = choice ?? system;

  const toggle = useCallback(() => {
    const next = resolved === "dark" ? "light" : "dark";
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore storage errors (private mode etc.)
    }
    setChoice(next);
    document.documentElement.setAttribute("data-theme", next);
  }, [resolved]);

  const value = useMemo(
    () => ({ resolved, choice, toggle }),
    [resolved, choice, toggle],
  );

  return (
    <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>
  );
}

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) throw new Error("useTheme must be used inside <ThemeProvider>");
  return ctx;
}
