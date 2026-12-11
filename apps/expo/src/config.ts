/**
 * Base URL of the Mentat web/backend server.
 * Override at build time with EXPO_PUBLIC_SERVER_URL, e.g.:
 *   EXPO_PUBLIC_SERVER_URL=http://10.0.2.2:3000 expo start
 * 10.0.2.2 is the Android emulator alias for the host machine's localhost.
 */
export const SERVER_URL =
  process.env.EXPO_PUBLIC_SERVER_URL ?? "http://10.0.2.2:3000";
