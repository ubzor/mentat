import { useRouter } from "expo-router";
import { useState } from "react";
import {
  Pressable,
  Text as RNText,
  TextInput,
  View,
} from "react-native";
import { api, ApiError } from "@/api/client";
import { Card, Field } from "@/components/ui-kit";
import { useLocale } from "@/i18n";
import { saveAuth } from "@/store/auth";

const inputStyle =
  "rounded-xl border border-gray-300 bg-white px-3 py-3 text-gray-900";

export default function LoginScreen() {
  const { t } = useLocale();
  const router = useRouter();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async () => {
    setBusy(true);
    setError(null);
    try {
      const { user, token } = await api.login(email.trim(), password);
      await saveAuth(user, token);
      router.replace("/");
    } catch (e) {
      const key =
        e instanceof ApiError ? String((e.body as { error?: string })?.error) : "";
      setError(key ? t(key) : t("server_unreachable"));
      setBusy(false);
    }
  };

  return (
    <View className="flex-1 justify-center bg-white p-6">
      <Card>
        <RNText className="mb-4 text-xl font-bold text-gray-900">
          {t("login_title")}
        </RNText>
        <Field label={t("email")}>
          <TextInput
            className={inputStyle}
            autoCapitalize="none"
            autoCorrect={false}
            keyboardType="email-address"
            placeholder={t("email")}
            placeholderTextColor="#9ca3af"
            value={email}
            onChangeText={setEmail}
          />
        </Field>
        <Field label={t("password")}>
          <TextInput
            className={inputStyle}
            placeholder={t("password")}
            placeholderTextColor="#9ca3af"
            secureTextEntry
            value={password}
            onChangeText={setPassword}
          />
        </Field>
        {error ? (
          <RNText className="mb-2 text-sm text-red-600">{error}</RNText>
        ) : null}
        <Pressable
          onPress={submit}
          disabled={busy || !email.trim() || !password}
          className={`mb-2 flex-row items-center justify-center rounded-xl bg-blue-600 px-4 py-3 ${
            busy || !email.trim() || !password ? "opacity-50" : ""
          }`}
        >
          <RNText className="font-semibold text-white">
            {busy ? t("loading") : t("login_cta")}
          </RNText>
        </Pressable>
        <RNText className="text-center text-sm text-gray-500">
          {t("no_account")}{" "}
          <RNText className="text-blue-600" onPress={() => router.push("/register")}>
            {t("register")}
          </RNText>
        </RNText>
        <RNText className="mt-3 text-center text-xs text-gray-400">
          {t("demo_hint")}
        </RNText>
      </Card>
    </View>
  );
}
