import { Alert } from "react-native";
import { useRouter } from "expo-router";
import { api, ApiError } from "@/api/client";
import { AuthControls } from "@/components/auth-header";
import SignUpScreen from "@/components/patterns/sign-up";
import { signInWithGoogle } from "@/lib/google-signin";
import { useLocale } from "@/i18n";
import { saveAuth } from "@/store/auth";

export default function RegisterScreen() {
  const { t } = useLocale();
  const router = useRouter();

  // Stage 0022 — "Google" button on the register screen: the same native
  // sign-in; the server either links the Google account to an existing
  // email account or creates a new one (no password needed).
  const googleSignIn = async () => {
    try {
      const idToken = await signInWithGoogle();
      if (!idToken) return; // cancelled
      const { user, token } = await api.googleSignIn(idToken);
      await saveAuth(user, token);
      router.replace("/");
    } catch (e) {
      const key = e instanceof Error ? e.message : "";
      const message =
        key === "google_no_play_services"
          ? t("google_no_play_services")
          : t("google_signin_failed");
      // Delayed alert: right after the Google flow transition the current
      // Activity can be null and Alert.alert is a no-op (library docs).
      setTimeout(() => Alert.alert(t("app_name"), message), 300);
    }
  };

  const signUp = async ({
    name,
    email,
    password,
  }: {
    name: string;
    email: string;
    password: string;
  }) => {
    try {
      const { user, token } = await api.register(name, email, password);
      await saveAuth(user, token);
      // Let the button's "done" tick play before leaving the screen.
      await new Promise((r) => setTimeout(r, 700));
      router.replace("/");
    } catch (e) {
      let key =
        e instanceof ApiError
          ? String((e.body as { error?: string })?.error)
          : "";
      if (key === "invalid_body" && password.length < 6) {
        key = "password_min";
      }
      throw new Error(key ? t(key) : t("server_unreachable"));
    }
  };

  return (
    <SignUpScreen
      data={{ name: "", email: "", password: "" }}
      on={{
        signUp,
        signIn: () => router.back(),
        back: () => router.back(),
        googleSignIn,
      }}
      header={<AuthControls />}
    />
  );
}
