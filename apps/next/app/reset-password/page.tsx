"use client";

import { Suspense, useState } from "react";
import { useSearchParams } from "next/navigation";
import { useRouter } from "next/navigation";
import { AuthHeader } from "@/components/auth-header";
import { useLocale } from "@/components/locale-provider";
import { apiFetch, ApiError } from "@/lib/api";

function ResetPasswordForm() {
  const { t } = useLocale();
  const router = useRouter();
  const params = useSearchParams();
  const token = params.get("token") ?? "";
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      await apiFetch("/api/auth/reset-password", {
        method: "POST",
        body: JSON.stringify({ token, password }),
      });
      setDone(true);
    } catch (err) {
      const key =
        err instanceof ApiError ? String((err.body as { error?: string })?.error) : "";
      setError(t(key || "reset_invalid"));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="auth-wrap">
      <div className="auth-shell">
        <AuthHeader />
        <div className="auth-card">
          <h1>{done ? t("reset_done") : t("reset_title")}</h1>
          {done ? (
            <button className="primary" type="button" onClick={() => router.replace("/login")}>
              {t("login")}
            </button>
          ) : (
            <>
              <form
                onSubmit={(e) => {
                  e.preventDefault();
                  submit();
                }}
              >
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
                <div className="auth-error">
                  {error ?? (token ? "" : t("reset_invalid"))}
                </div>
                <button className="primary" type="submit" disabled={busy || !token}>
                  {busy ? t("loading") : t("reset_cta")}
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

export default function ResetPasswordPage() {
  // useSearchParams needs a Suspense boundary for static rendering.
  return (
    <Suspense fallback={<div className="auth-wrap" />}>
      <ResetPasswordForm />
    </Suspense>
  );
}
