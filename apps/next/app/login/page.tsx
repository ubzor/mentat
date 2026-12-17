"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthHeader } from "@/components/auth-header";
import { GoogleSignInButton } from "@/components/google-button";
import { useLocale } from "@/components/locale-provider";
import { apiFetch, ApiError } from "@/lib/api";
import type { SafeUser } from "@/lib/types";

export default function LoginPage() {
  const { t, locale } = useLocale();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Stage 0023 — Google sign-in: GIS hands us the ID token (JWT); the
  // server verifies it, resolves the user and sets the session cookie.
  const googleSignIn = async (idToken: string) => {
    setError(null);
    try {
      await apiFetch("/api/auth/google", {
        method: "POST",
        body: JSON.stringify({ idToken }),
      });
      router.replace("/");
    } catch (err) {
      const key =
        err instanceof ApiError ? String((err.body as { error?: string })?.error) : "";
      setError(t(key === "google_not_configured" ? "google_signin_unavailable" : "google_signin_failed"));
    }
  };

  // Already signed in? Go to the dashboard.
  useEffect(() => {
    apiFetch<{ user: SafeUser }>("/api/me")
      .then(() => router.replace("/"))
      .catch(() => {});
  }, [router]);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch("/api/auth/login", {
        method: "POST",
        body: JSON.stringify({ email, password }),
      });
      router.replace("/");
    } catch (err) {
      const key =
        err instanceof ApiError ? String((err.body as { error?: string })?.error) : "";
      setError(t(key || "login_failed"));
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <div className="auth-shell">
        <AuthHeader />
        <div className="auth-card">
          <h1>{t("login_title")}</h1>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <div className="field">
              <label>{t("email")}</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                autoComplete="email"
              />
            </div>
            <div className="field">
              <label>{t("password")}</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="current-password"
              />
            </div>
            <div className="auth-forgot">
              <a href="/forgot-password">{t("forgot_password")}</a>
            </div>
            <div className="auth-error">{error ?? ""}</div>
            <button className="primary" type="submit" disabled={busy}>
              {busy ? t("loading") : t("login_cta")}
            </button>
          </form>
          <div className="auth-divider">
            <span>{t("or_continue")}</span>
          </div>
          {/* Stage 0023 — Google sign-in (Google Identity Services). */}
          <GoogleSignInButton onCredential={googleSignIn} locale={locale} />
          <div className="switch">
            {t("no_account")}{" "}
            <a href="/register">{t("register")}</a>
          </div>
          <div className="auth-hint">{t("demo_hint")}</div>
        </div>
      </div>
    </div>
  );
}
