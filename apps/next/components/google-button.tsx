"use client";

import { useEffect, useRef } from "react";

/**
 * Stage 0023 — "Continue with Google" for the web client.
 *
 * Uses Google Identity Services (GIS): Google's own JS library renders
 * its official button (account picker + consent, locale-aware). After
 * the user picks an account, GIS hands us a signed ID token (JWT) whose
 * `aud` is the WEB OAuth client ID (`NEXT_PUBLIC_GOOGLE_CLIENT_ID_WEB`)
 * — we post it to POST /api/auth/google, which verifies it and issues
 * the Mentat session (cookie + token). Same endpoint the mobile client
 * uses, so one email = one account across all login methods.
 *
 * The GIS script is loaded lazily on first mount (once per page load —
 * the promise is cached). If the script can't load (offline, blocked),
 * the button simply doesn't appear — email/password still works.
 */

declare global {
  interface Window {
    google?: {
      accounts?: {
        id?: {
          initialize: (config: {
            client_id: string;
            callback: (response: { credential?: string }) => void;
          }) => void;
          renderButton: (
            element: HTMLElement,
            options: Record<string, unknown>,
          ) => void;
        };
      };
    };
  }
}

let gsiLoadPromise: Promise<void> | null = null;

/** Loads https://accounts.google.com/gsi/client once per page load. */
function loadGsiClient(): Promise<void> {
  if (window.google?.accounts?.id) return Promise.resolve();
  if (gsiLoadPromise) return gsiLoadPromise;
  gsiLoadPromise = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "https://accounts.google.com/gsi/client";
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => {
      gsiLoadPromise = null; // allow a retry on a later mount
      reject(new Error("GIS script failed to load"));
    };
    document.head.appendChild(script);
  });
  return gsiLoadPromise;
}

interface GoogleSignInButtonProps {
  /** Called with the Google ID token (JWT) once an account is chosen. */
  onCredential: (idToken: string) => void | Promise<void>;
  /** Button caption variant: "continue_with" (login) / "signup_with" (register). */
  text?: "continue_with" | "signup_with";
  /** App locale — Google renders the caption accordingly. */
  locale?: "ru" | "en";
}

export function GoogleSignInButton({
  onCredential,
  text = "continue_with",
  locale = "en",
}: GoogleSignInButtonProps) {
  const containerRef = useRef<HTMLDivElement>(null);
  // Keep the latest callback without re-running the (async) effect.
  const onCredentialRef = useRef(onCredential);
  onCredentialRef.current = onCredential;
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID_WEB ?? "";

  useEffect(() => {
    if (!clientId) return; // not configured → no button

    let cancelled = false;

    void (async () => {
      try {
        await loadGsiClient();
      } catch {
        return; // offline / blocked → email+password remains the way in
      }
      const gsi = window.google?.accounts?.id;
      if (!gsi || cancelled || !containerRef.current) return;

      // Re-initialization is supported by GIS; the callback is replaced.
      gsi.initialize({
        client_id: clientId,
        callback: (response) => {
          if (response?.credential) {
            void onCredentialRef.current(response.credential);
          }
        },
      });
      // GIS injects its own <div>/<button> markup into our container.
      containerRef.current.innerHTML = "";
      gsi.renderButton(containerRef.current, {
        theme: "outline",
        size: "large",
        width: 332, // = auth-card inner width (380 - 2*24 padding)
        text,
        locale,
      });
    })();

    return () => {
      cancelled = true;
      // Remove GIS markup on unmount so a remount (route change, locale
      // switch) renders a fresh button instead of stacking.
      if (containerRef.current) containerRef.current.innerHTML = "";
    };
  }, [clientId, text, locale]);

  return <div ref={containerRef} className="google-btn-slot" />;
}
