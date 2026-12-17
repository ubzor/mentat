import { Alert, View } from "react-native";
import { useRouter } from "expo-router";
import { api, ApiError } from "@/api/client";
import { AuthHeader } from "@/components/auth-header";
import SignInScreen from "@/components/patterns/sign-in";
import { signInWithGoogle } from "@/lib/google-signin";
import { useLocale } from "@/i18n";
import { saveAuth } from "@/store/auth";

export default function LoginScreen() {
  const { t } = useLocale();
  const router = useRouter();

  const signIn = async ({
    email,
    password,
  }: {
    email: string;
    password: string;
  }) => {
    try {
      const { user, token } = await api.login(email, password);
      await saveAuth(user, token);
      // Let the button's "done" tick play before leaving the screen.
      await new Promise((r) => setTimeout(r, 700));
      router.replace("/");
    } catch (e) {
      const key =
        e instanceof ApiError
          ? String((e.body as { error?: string })?.error)
          : "";
      throw new Error(key ? t(key) : t("server_unreachable"));
    }
  };

  // Stage 0022 — "Continue with Google". Cancellation (user backed out of
  // the account picker) is a no-op; failures show a translated alert.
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
      // The library warns that an Alert shown immediately after the Google
      // flow transition can be a no-op (the Activity may be null) — delay it.
      setTimeout(() => Alert.alert(t("app_name"), message), 300);
    }
  };

  return (
    <View className="flex-1">
      <SignInScreen
        on={{
          signIn,
          forgotPassword: () => router.push("/forgot-password"),
          signUp: () => router.push("/register"),
          googleSignIn,
        }}
      />
      <AuthHeader />
    </View>
  );
}
