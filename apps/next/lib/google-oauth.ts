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
 *       (response_type=id_token, redirect_uri=<origin>/login)
 *     → user picks an account on Google's page
 *     → Google redirects back to /login#id_token=<JWT>
 *       (errors come back as /login#error=access_denied etc.)
 *     → the login page reads the token from the URL FRAGMENT — fragments
 *       are never sent to the server over HTTP — strips it from the URL
 *       (history.replaceState) and POSTs it to /api/auth/google, the same
 *       endpoint the mobile client uses.
 *
 * Requirement: the site origin must be listed in the WEB OAuth client's
 * "Authorized JavaScript origins" in Google Console
 * (https://mentat-kl34.vercel.app — added 2026-12-22). If Google answers
 * with `redirect_uri_mismatch`, also register the full redirect URL
 * (https://mentat-kl34.vercel.app/login) under "Authorized redirect URIs".
 */

/** Landing path that reads `#id_token=…` from the URL fragment. */
const REDIRECT_PATH = "/login";

/** Build the Google authorization URL for the implicit (ID token) flow. */
export function googleAuthRedirectUrl(): string {
  const clientId = process.env.NEXT_PUBLIC_GOOGLE_CLIENT_ID_WEB ?? "";
  if (!clientId || typeof window === "undefined") return "#";
  const params = new URLSearchParams({
    client_id: clientId,
    redirect_uri: `${window.location.origin}${REDIRECT_PATH}`,
    response_type: "id_token",
    scope: "openid email profile",
    prompt: "select_account",
  });
  return `https://accounts.google.com/o/oauth2/v2/auth?${params.toString()}`;
}
