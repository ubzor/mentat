import { useRouter } from "expo-router";
import { api, ApiError } from "@/api/client";
import { AuthControls } from "@/components/auth-header";
import SignUpScreen from "@/components/patterns/sign-up";
import { useLocale } from "@/i18n";
import { saveAuth } from "@/store/auth";

export default function RegisterScreen() {
  const { t } = useLocale();
  const router = useRouter();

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
      }}
      header={<AuthControls />}
    />
  );
}
