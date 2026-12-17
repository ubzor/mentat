/**
 * Base URL of the Mentat web/backend server.
 * Override at build time with EXPO_PUBLIC_SERVER_URL, e.g.:
 *   EXPO_PUBLIC_SERVER_URL=http://10.0.2.2:3000 expo start
 * 10.0.2.2 is the Android emulator alias for the host machine's localhost.
 */
export const SERVER_URL =
  process.env.EXPO_PUBLIC_SERVER_URL ?? "http://10.0.2.2:3000";

/**
 * Stage 0022 — Google OAuth WEB client ID (Google Cloud project
 * mentat-518017). Passed to GoogleSignin.configure({ webClientId }) so
 * the native sign-in returns an ID token whose `aud` is this client ID;
 * the backend (POST /api/auth/google) verifies the token against it
 * (GOOGLE_CLIENT_ID_WEB in apps/next/.env.local).
 *
 * Like EXPO_PUBLIC_SERVER_URL it is baked into the JS bundle at build
 * time (see docs/OPS.md build command). The client ID is a public
 * identifier, not a secret.
 */
export const GOOGLE_WEB_CLIENT_ID =
  process.env.EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID ?? "";
