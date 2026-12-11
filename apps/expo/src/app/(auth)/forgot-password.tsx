import { View } from "react-native";
import { useRouter } from "expo-router";
import { api, ApiError } from "@/api/client";
import { AuthHeader } from "@/components/auth-header";
import ForgotPasswordScreen from "@/components/patterns/forgot-password";
import { useLocale } from "@/i18n";

export default function ForgotPassword() {
  const { t } = useLocale();
  const router = useRouter();

  const sendLink = async ({ email }: { email: string }) => {
    try {
      await api.forgotPassword(email);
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
      <ForgotPasswordScreen
        on={{
          sendLink,
          back: () => router.back(),
          openSignIn: () => router.back(),
        }}
      />
      <AuthHeader />
    </View>
  );
}
