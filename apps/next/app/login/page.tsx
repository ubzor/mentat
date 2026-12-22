"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { AuthHeader } from "@/components/auth-header";
import { GoogleSignInButton } from "@/components/google-button";
import { useLocale } from "@/components/locale-provider";
import { apiFetch, ApiError } from "@/lib/api";
import { consumeGoogleNonce, extractNonceFromIdToken } from "@/lib/google-oauth";
import type { SafeUser } from "@/lib/types";

export default function LoginPage() {
  const { t } = useLocale();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  // Stage 0023 — Google sign-in: GIS hands us the ID token (JWT); the
  // server verifies it, resolves the user and sets the session cookie.
  const googleSignIn = async (idToken: string) => {
    setError(null);
    // TEMP DIAGNOSTICS (2026-12-22): browser-console trace of the Google
    // sign-in POST. Remove once the prod issue is fixed.
    console.log(
      "[google-login][DEBUG] sending POST /api/auth/google, id_token length:",
      idToken.length,
    );
    try {
      await apiFetch("/api/auth/google", {
        method: "POST",
        body: JSON.stringify({ idToken }),
      });
      console.log("[google-login][DEBUG] POST ok, redirecting to /");
      router.replace("/");
    } catch (err) {
      console.log(
        "[google-login][DEBUG] POST failed:",
        err instanceof ApiError
          ? `HTTP ${err.status} ${JSON.stringify(err.body)}`
          : String(err),
      );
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

  // Google implicit-flow return (revised stage 0023, 2026-12-22): after the
  // account pick Google redirects back to /login#id_token=<JWT> (or
  // /login#error=access_denied …). The fragment never reaches the server
  // over HTTP; strip it from the URL IMMEDIATELY so the token does not
  // survive back-button / refresh, verify the nonce and finish the
  // sign-in through the same endpoint as the mobile client.
  useEffect(() => {
    const hash = window.location.hash;
    // TEMP DIAGNOSTICS (2026-12-22): log what Google put in the fragment
    // (truncated — the token itself is not printed in full).
    console.log(
      "[google-login][DEBUG] mount: URL fragment length",
      hash.length,
      "| head:",
      hash.slice(0, 60),
    );
    window.history.replaceState({}, "", window.location.pathname);
    // Google returns the fragment as `#iss=<issuer>&id_token=<JWT>` — the
    // `iss` parameter comes FIRST (observed in prod 2026-12-22), so we must
    // NOT rely on the "#id_token=" prefix; parse the whole fragment.
    // On failure Google sends `#error=<code>[&error_description=...]`.
    const params = new URLSearchParams(hash.slice(1));
    const idToken = params.get("id_token");
    const googleError = params.get("error");
    console.log(
      "[google-login][DEBUG] fragment params: id_token?",
      !!idToken,
      "| error:",
      googleError ?? "(none)",
    );
    if (idToken) {
      console.log(
        "[google-login][DEBUG] id_token parsed: length",
        idToken.length,
      );
      // Google returns the nonce we sent in the ID token's `nonce` claim
      // (nonce is REQUIRED for response_type=id_token). Verify it before
      // POSTing — this also rejects a replayed/captured token.
      const expected = consumeGoogleNonce();
      const actual = extractNonceFromIdToken(idToken);
      console.log(
        "[google-login][DEBUG] nonce check: stored?",
        !!expected,
        "| in token?",
        !!actual,
        "| match:",
        !!(expected && actual && expected === actual),
      );
      if (expected && actual && expected === actual) {
        void googleSignIn(idToken);
      } else {
        console.log("[google-login][DEBUG] nonce MISMATCH -> error toast");
        setError(t("google_signin_failed"));
      }
    } else if (googleError) {
      console.log(
        "[google-login][DEBUG] Google returned error:",
        googleError,
        params.get("error_description") ?? "",
      );
      setError(t("google_signin_failed"));
    }
    // Mount-only: the fragment is consumed once, then gone from the URL.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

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
          {/* Stage 0023 (revised) — Google sign-in via implicit redirect. */}
          <GoogleSignInButton />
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
