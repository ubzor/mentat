"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "./locale-provider";
import { useTheme } from "./theme-provider";
import { apiFetch, ApiError } from "@/lib/api";
import type { SafeUser } from "@/lib/types";
import { AiInput } from "./ai-input";
import { TasksSection } from "./tasks-section";
import { MoneySection } from "./money-section";
import { FoodSection } from "./food-section";

function ThemeToggle() {
  const { t } = useLocale();
  const { resolved, toggle } = useTheme();
  return (
    <button onClick={toggle} title={t("theme")} aria-label={t("theme")}>
      {resolved === "dark" ? (
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <circle cx="12" cy="12" r="5" />
          <path d="M12 1v2M12 21v2M4.22 4.22l1.42 1.42M18.36 18.36l1.42 1.42M1 12h2M21 12h2M4.22 19.78l1.42-1.42M18.36 5.64l1.42-1.42" />
        </svg>
      ) : (
        <svg
          width="15"
          height="15"
          viewBox="0 0 24 24"
          fill="none"
          stroke="currentColor"
          strokeWidth="2"
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <path d="M21 12.79A9 9 0 1 1 11.21 3 7 7 0 0 0 21 12.79z" />
        </svg>
      )}
    </button>
  );
}

export function Shell() {
  const { t, locale, setLocale } = useLocale();
  const router = useRouter();
  const [user, setUser] = useState<SafeUser | null | "loading">("loading");
  const [refreshKey, setRefreshKey] = useState(0);
  const refresh = useCallback(() => setRefreshKey((k) => k + 1), []);

  useEffect(() => {
    apiFetch<{ user: SafeUser }>("/api/me")
      .then((d) => setUser(d.user))
      .catch((err) => {
        setUser(null);
        if (err instanceof ApiError && err.status === 401) {
          router.replace("/login");
        }
      });
  }, [router]);

  if (user === "loading") return <div className="center">{t("loading")}</div>;
  if (!user) return null;

  return (
    <div className="app">
      <header className="topbar">
        <div className="brand">
          {t("app_name")}
          <small>{t("tagline")}</small>
        </div>
        <div className="topbar-actions">
          <ThemeToggle />
          <button
            onClick={() => setLocale(locale === "ru" ? "en" : "ru")}
            title="Switch language"
          >
            {locale === "ru" ? "EN" : "RU"}
          </button>
          <button
            className="ghost"
            onClick={async () => {
              await fetch("/api/auth/logout", { method: "POST" }).catch(() => {});
              router.replace("/login");
            }}
          >
            {t("logout")}
          </button>
        </div>
      </header>
      <main>
        <div className="card ai-box">
          <AiInput onSaved={refresh} />
        </div>
        <TasksSection refreshKey={refreshKey} />
        <MoneySection refreshKey={refreshKey} />
        <FoodSection refreshKey={refreshKey} />
      </main>
    </div>
  );
}
