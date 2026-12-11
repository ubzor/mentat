import { useRouter } from "expo-router";
import {
  Pressable,
  ScrollView,
  Text as RNText,
  View,
} from "react-native";
import { SERVER_URL } from "@/config";
import { Card, MutedText, SectionTitle } from "@/components/ui-kit";
import { useLocale, type Locale } from "@/i18n";
import { clearAuth, useAuth } from "@/store/auth";
import { useTheme, type ThemeMode } from "@/store/theme";

export default function SettingsScreen() {
  const { t, locale, setLocale } = useLocale();
  const { user } = useAuth();
  const { mode: themeMode, setMode: setThemeMode } = useTheme();
  const router = useRouter();

  const langs: Locale[] = ["ru", "en"];
  const themes: { mode: ThemeMode; labelKey: string }[] = [
    { mode: "system", labelKey: "theme_system" },
    { mode: "light", labelKey: "theme_light" },
    { mode: "dark", labelKey: "theme_dark" },
  ];

  const logout = async () => {
    await clearAuth();
    router.replace("/");
  };

  return (
    <ScrollView className="flex-1 gap-3 bg-gray-50 p-4">
      <Card>
        <SectionTitle>{t("language")}</SectionTitle>
        <View className="flex-row gap-2">
          {langs.map((l) => (
            <Pressable
              key={l}
              onPress={() => setLocale(l)}
              className={`flex-1 items-center rounded-xl py-2 ${
                locale === l ? "bg-blue-600" : "bg-gray-100"
              }`}
            >
              <RNText
                className={`text-sm ${
                  locale === l ? "font-semibold text-white" : "text-gray-600"
                }`}
              >
                {l.toUpperCase()}
              </RNText>
            </Pressable>
          ))}
        </View>
      </Card>

      <Card>
        <SectionTitle>{t("theme")}</SectionTitle>
        <View className="flex-row gap-2">
          {themes.map(({ mode, labelKey }) => (
            <Pressable
              key={mode}
              onPress={() => setThemeMode(mode)}
              className={`flex-1 items-center rounded-xl py-2 ${
                themeMode === mode ? "bg-blue-600" : "bg-gray-100"
              }`}
            >
              <RNText
                className={`text-sm ${
                  themeMode === mode ? "font-semibold text-white" : "text-gray-600"
                }`}
              >
                {t(labelKey)}
              </RNText>
            </Pressable>
          ))}
        </View>
      </Card>

      <Card>
        <SectionTitle>{t("account")}</SectionTitle>
        <MutedText>{user?.email ?? "—"}</MutedText>
      </Card>

      <Card>
        <SectionTitle>{t("server_url")}</SectionTitle>
        <MutedText>{SERVER_URL}</MutedText>
      </Card>

      <Pressable
        onPress={logout}
        className="rounded-xl border border-red-200 bg-white px-4 py-3"
      >
        <RNText className="text-center font-semibold text-red-600">
          {t("logout")}
        </RNText>
      </Pressable>
    </ScrollView>
  );
}
