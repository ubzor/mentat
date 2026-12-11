import { View } from "react-native";
import { useRouter } from "expo-router";
import { api, ApiError } from "@/api/client";
import { AuthHeader } from "@/components/auth-header";
import SignInScreen from "@/components/patterns/sign-in";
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

  return (
    <View className="flex-1">
      <SignInScreen
        on={{
          signIn,
          forgotPassword: () => router.push("/forgot-password"),
          signUp: () => router.push("/register"),
        }}
      />
      <AuthHeader />
    </View>
  );
}
