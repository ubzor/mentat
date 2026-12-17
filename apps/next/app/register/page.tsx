"use client";

import { useState } from "react";
import { useRouter } from "next/navigation";
import { AuthHeader } from "@/components/auth-header";
import { GoogleSignInButton } from "@/components/google-button";
import { useLocale } from "@/components/locale-provider";
import { apiFetch, ApiError } from "@/lib/api";

export default function RegisterPage() {
  const { t, locale } = useLocale();
  const router = useRouter();
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Stage 0023 — Google sign-in on the register screen: the server either
  // links the Google account to an existing email account or creates a
  // new one (no password needed) — then sets the session cookie.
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

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch("/api/auth/register", {
        method: "POST",
        body: JSON.stringify({ name, email, password }),
      });
      router.replace("/");
    } catch (err) {
      const key =
        err instanceof ApiError ? String((err.body as { error?: string })?.error) : "";
      if (key === "invalid_body") {
        setError(password.length < 6 ? t("password_min") : t("invalid_body"));
      } else {
        setError(t(key || "invalid_body"));
      }
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <div className="auth-shell">
        <AuthHeader />
        <div className="auth-card">
          <h1>{t("register_title")}</h1>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              submit();
            }}
          >
            <div className="field">
              <label>{t("name")}</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                autoComplete="name"
              />
            </div>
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
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                autoComplete="new-password"
              />
            </div>
            <div className="auth-error">{error ?? ""}</div>
            <button className="primary" type="submit" disabled={busy}>
              {busy ? t("loading") : t("register_cta")}
            </button>
          </form>
          <div className="auth-divider">
            <span>{t("or_continue")}</span>
          </div>
          {/* Stage 0023 — Google sign-in (Google Identity Services). */}
          <GoogleSignInButton onCredential={googleSignIn} text="signup_with" locale={locale} />
          <div className="switch">
            {t("have_account")}{" "}
            <a href="/login">{t("login")}</a>
          </div>
        </div>
      </div>
    </div>
  );
}
