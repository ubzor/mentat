import { Platform } from "react-native";
import { GOOGLE_WEB_CLIENT_ID } from "@/config";

/**
 * Stage 0022 — "Continue with Google" (the native Google sign-in flow).
 *
 * @react-native-google-signin/google-signin imports native modules at its
 * module top level, so it is loaded dynamically AND only on Android —
 * the Web bundle (react-native-web has no such native module) never pulls
 * it in, and a non-Android platform fails fast with a clear error.
 *
 * The returned ID token is sent to `POST /api/auth/google`, which
 * verifies it (audience = GOOGLE_WEB_CLIENT_ID) and issues a Mentat
 * session.
 */

/**
 * Runs the native Google sign-in.
 * @returns the Google ID token, or `null` when the user cancelled the
 *          account picker (not an error — the UI stays put).
 * @throws  Error with a short machine-readable message when the flow
 *          fails (the caller maps it to a translated user-facing text).
 */
export async function signInWithGoogle(): Promise<string | null> {
  if (Platform.OS !== "android") {
    throw new Error("google_unsupported_platform");
  }
  if (!GOOGLE_WEB_CLIENT_ID) {
    throw new Error("google_not_configured");
  }

  const { GoogleSignin, statusCodes, isErrorWithCode } = await import(
    "@react-native-google-signin/google-signin"
  );

  GoogleSignin.configure({ webClientId: GOOGLE_WEB_CLIENT_ID });

  try {
    await GoogleSignin.hasPlayServices({ showPlayServicesUpdateDialog: true });
  } catch (e) {
    // hasPlayServices rejects when Play Services is missing/outdated.
    if (isErrorWithCode(e) && e.code === statusCodes.PLAY_SERVICES_NOT_AVAILABLE) {
      throw new Error("google_no_play_services");
    }
    throw e;
  }

  const response = await GoogleSignin.signIn();
  if (response.type === "cancelled") return null;
  const idToken = response.data?.idToken;
  if (!idToken) {
    // Can happen when the webClientId was not accepted by Play Services.
    throw new Error("google_no_id_token");
  }
  return idToken;
}
