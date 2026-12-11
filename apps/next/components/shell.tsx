"use client";

import { useCallback, useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { useLocale } from "./locale-provider";
import { apiFetch, ApiError } from "@/lib/api";
import type { SafeUser } from "@/lib/types";
import { AiInput } from "./ai-input";
import { TasksSection } from "./tasks-section";
import { MoneySection } from "./money-section";
import { FoodSection } from "./food-section";
import { ThemeToggle } from "./theme-toggle";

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
