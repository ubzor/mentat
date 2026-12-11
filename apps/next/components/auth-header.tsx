"use client";

import { useLocale } from "./locale-provider";
import { ThemeToggle } from "./theme-toggle";

/**
 * Language + theme controls for the auth pages (login, register,
 * forgot-password, reset-password) — the signed-out half of the topbar,
 * without the logout button.
 */
export function AuthHeader() {
  const { t, locale, setLocale } = useLocale();
  return (
    <div className="auth-topbar">
      <ThemeToggle />
      <button
        onClick={() => setLocale(locale === "ru" ? "en" : "ru")}
        title={t("language")}
      >
        {locale === "ru" ? "EN" : "RU"}
      </button>
    </div>
  );
}
