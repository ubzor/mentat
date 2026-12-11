"use client";

import { useState } from "react";
import { AuthHeader } from "@/components/auth-header";
import { useLocale } from "@/components/locale-provider";
import { apiFetch, ApiError } from "@/lib/api";

/** maya.patel@example.com → m•••@example.com: recognisable, not fully exposed. */
function maskEmail(email: string) {
  const [name, domain] = email.trim().split("@");
  return `${name.slice(0, 1)}•••@${domain ?? ""}`;
}

export default function ForgotPasswordPage() {
  const { t } = useLocale();
  const [email, setEmail] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [sent, setSent] = useState(false);
  // Echoed by the server outside production (no email provider yet): it makes
  // the whole reset loop testable. Absent in production.
  const [devResetUrl, setDevResetUrl] = useState<string | null>(null);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const res = await apiFetch<{ ok: boolean; devResetUrl?: string }>(
        "/api/auth/forgot-password",
        {
          method: "POST",
          body: JSON.stringify({ email }),
        },
      );
      setSent(true);
      setDevResetUrl(res.devResetUrl ?? null);
    } catch (err) {
      const key =
        err instanceof ApiError ? String((err.body as { error?: string })?.error) : "";
      setError(t(key || "invalid_body"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <div className="auth-shell">
        <AuthHeader />
        <div className="auth-card">
          <h1>{t("forgot_title")}</h1>
          {sent ? (
            <>
              <p className="auth-sent-body">
                {t("forgot_sent_body")} <b>{maskEmail(email)}</b>
              </p>
              {devResetUrl ? (
                <a className="auth-dev-link" href={devResetUrl}>
                  {devResetUrl}
                </a>
              ) : null}
              <div className="switch">
                <a href="/login">{t("back_to_login")}</a>
              </div>
            </>
          ) : (
            <>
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
                <div className="auth-error">{error ?? ""}</div>
                <button className="primary" type="submit" disabled={busy}>
                  {busy ? t("loading") : t("forgot_cta")}
                </button>
              </form>
              <div className="switch">
                <a href="/login">{t("back_to_login")}</a>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
