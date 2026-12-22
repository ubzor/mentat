"use client";

import { useEffect, useState } from "react";
import { useLocale } from "@/components/locale-provider";
import { googleAuthRedirectUrl } from "@/lib/google-oauth";

/**
 * Stage 0023 (revised 2026-12-22) — "Continue with Google" for the web.
 *
 * Originally the Google Identity Services official button (iframe + popup).
 * The popup is blocked by the user's browsers (Firefox and Chrome), so the
 * button now performs the classic implicit-flow REDIRECT: clicking it sends
 * the whole page to accounts.google.com; after the account pick Google
 * returns to /login#id_token=<JWT>, which the login page turns into a
 * session (see lib/google-oauth.ts). No popup, no GIS script, no iframe —
 * nothing for the browser to block.
 *
 * HYDRATION TRAP (why the href comes from state, not an inline call):
 * the SSR pass has no window.location, so it can only render href="#".
 * React's hydration compares the DOM href with the client value but
 * NEVER re-patches a mismatched href/src attribute (browsers normalize
 * those URLs, so the diff is recorded and silently ignored — verified in
 * react-dom 19.3.1: hydrateSanitizedAttribute → warnForPropDifference,
 * no setAttribute, no console output). An inline
 * `href={googleAuthRedirectUrl()}` therefore survives hydration as "#"
 * and the button is dead — silently (this is what commit 17f4b50 shipped).
 * Fix: SSR renders the slot WITHOUT the anchor; after hydration the
 * effect sets the real URL and React creates the anchor through the
 * normal update path, which DOES set attributes.
 *
 * If NEXT_PUBLIC_GOOGLE_CLIENT_ID_WEB is unset the button is hidden and
 * email/password remains the way in (same degradation rule as before).
 */

function GoogleLogo() {
  return (
    <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
      <path
        fill="#EA4335"
        d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"
      />
      <path
        fill="#4285F4"
        d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"
      />
      <path
        fill="#FBBC05"
        d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z"
      />
      <path
        fill="#34A853"
        d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"
      />
    </svg>
  );
}

interface GoogleSignInButtonProps {
  /** Caption variant: "continue" (login) / "signup" (register). */
  text?: "continue" | "signup";
}

export function GoogleSignInButton({ text = "continue" }: GoogleSignInButtonProps) {
  const { t } = useLocale();
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID_WEB ?? "";
  const [href, setHref] = useState<string | null>(null);

  // Post-hydration only — see the HYDRATION TRAP note above. By the time
  // this effect runs, the DOM is fully hydrated and the anchor below is
  // created by the normal update path (attributes are set correctly).
  useEffect(() => {
    setHref(googleAuthRedirectUrl());
  }, []);

  if (!clientId) return null; // not configured → email/password only

  return (
    <div className="google-btn-slot">
      {href ? (
        <a className="google-btn" href={href}>
          <GoogleLogo />
          <span>
            {text === "signup" ? t("signup_with_google") : t("continue_with_google")}
          </span>
        </a>
      ) : null}
    </div>
  );
}
