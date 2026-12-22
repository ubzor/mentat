/**
 * Google sign-in via the IMPLICIT flow (page redirect, no popups).
 *
 * Background (2026-12-22): the original stage-0023 implementation used the
 * Google Identity Services official button — an iframe whose click opens
 * Google's account picker in a POPUP. In the user's browsers (both Firefox
 * and Chrome) the popup is blocked ("[GSI_LOGGER]: Failed to open popup
 * window"), even with the origin registered in Google Console. The implicit
 * redirect flow has no popup at all:
 *
 *   button click
 *     → window.location = accounts.google.com/o/oauth2/v2/auth?...
 *       (response_type=id_token, nonce=<random>, redirect_uri=<origin>/login)
 *     → user picks an account on Google's page
 *     → Google redirects back to /login#id_token=<JWT>
 *       (errors come back as /login#error=access_denied etc.)
 *     → the login page reads the token from the URL FRAGMENT — fragments
 *       are never sent to the server over HTTP — verifies the token's
 *       `nonce` claim against the value we sent, strips the fragment from
 *       the URL (history.replaceState) and POSTs the token to
 *       /api/auth/google, the same endpoint the mobile client uses.
 *
 * NONCE (required since Google's 2026-12-22 hardening): requests with
 * response_type=id_token MUST include a `nonce` parameter — without it
 * Google answers 400 invalid_request "Nonce required for response_type
 * id_token". We generate a cryptographically random value when the button
 * is rendered, store it in localStorage (origin-wide, so it also covers
 * the middle-click-opens-new-tab variant) and send it in the authorization
 * URL. Google returns it in the `nonce` claim of the ID token; the login
 * page verifies the claim before POSTing the token — this is also what
 * protects against replaying a captured ID token.
 *
 * Requirement: the site origin must be listed in the WEB OAuth client's
 * "Authorized JavaScript origins" in Google Console
 * (https://mentat-kl34.vercel.app — added 2026-12-22). If Google answers
 * with `redirect_uri_mismatch`, also register the full redirect URL
 * (https://mentat-kl34.vercel.app/login) under "Authorized redirect URIs".
 */

/** Landing path that reads `#id_token=…` from the URL fragment. */
const REDIRECT_PATH = "/login";

/** localStorage key for the pending nonce (single-use, consumed on return). */
const NONCE_STORAGE_KEY = "mentat_google_nonce";

/** Generate a cryptographically random nonce: 32 bytes → 64 hex chars. */
export function generateGoogleNonce(): string {
  const bytes = new Uint8Array(32);
  crypto.getRandomValues(bytes);
  let out = "";
  for (const b of bytes) out += b.toString(16).padStart(2, "0");
  return out;
}

/** Store the nonce we send in the authorization URL (overwrites older). */
export function storeGoogleNonce(nonce: string): void {
  try {
    window.localStorage.setItem(NONCE_STORAGE_KEY, nonce);
  } catch {
    /* storage unavailable (private mode) — verification fails closed */
  }
}

/** Read-and-delete the pending nonce (it is single-use). */
export function consumeGoogleNonce(): string | null {
  try {
    const value = window.localStorage.getItem(NONCE_STORAGE_KEY);
    if (value) window.localStorage.removeItem(NONCE_STORAGE_KEY);
    return value;
  } catch {
    return null;
  }
}

/**
 * Extract the `nonce` claim from an ID token JWT. Client-side we can only
 * DECODE the payload (the server verifies the signature) — which is exactly
 * what the nonce check needs: prove the token was minted for OUR request.
 */
export function extractNonceFromIdToken(idToken: string): string | null {
  const parts = idToken.split(".");
  if (parts.length !== 3) return null;
  try {
    const b64 = parts[1].replace(/-/g, "+").replace(/_/g, "/");
    const padded = b64 + "=".repeat((4 - (b64.length % 4)) % 4);
    const payload = JSON.parse(atob(padded));
    return typeof payload?.nonce === "string" ? payload.nonce : null;
  } catch {
    return null;
  }
}

/** Build the Google authorization URL for the implicit (ID token) flow. */
export function googleAuthRedirectUrl(): string {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID_WEB ?? "";
  if (!clientId || typeof window === "undefined") return "#";
  // Google requires nonce for response_type=id_token (2026-12-22).
  // IMPORTANT: reuse a pending nonce if one is already stored. When
  // Google redirects back to /login#id_token=..., the button re-renders
  // BEFORE the login page's return handler consumes the token —
  // regenerating the nonce here would orphan the token's nonce and the
  // verification would fail. (After a successful sign-in the nonce has
  // been consumed, so the next visit generates a fresh one.)
  let nonce: string | null = null;
  try {
    nonce = window.localStorage.getItem(NONCE_STORAGE_KEY);
  } catch {
    /* storage unavailable (private mode) — fall through to generate */
  }
  if (!nonce) nonce = generateGoogleNonce();
  storeGoogleNonce(nonce);
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${window.location.origin}${REDIRECT_PATH}`,
    response_type: "id_token",
    scope: "openid email profile",
    nonce,
    prompt: "select_account",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}
