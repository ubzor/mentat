import Constants from "expo-constants";
import { useRouter } from "expo-router";
import SettingsPattern from "@/components/patterns/settings";
import { SERVER_URL } from "@/config";
import { useLocale } from "@/i18n";
import { clearAuth, useAuth } from "@/store/auth";
import { useSettings } from "@/store/settings";
import { useCurrency } from "@/store/currency";
import { useTheme } from "@/store/theme";

export default function SettingsScreen() {
  const { locale, setLocale } = useLocale();
  const { user } = useAuth();
  const { mode: themeMode, setMode: setThemeMode } = useTheme();
  const { voiceConfirm, setVoiceConfirm } = useSettings();
  const { currency, setCurrency } = useCurrency();
  const router = useRouter();

  const signOut = async () => {
    await clearAuth();
    router.replace("/");
  };

  return (
    <SettingsPattern
      data={{
        name: user?.name ?? "—",
        email: user?.email ?? "—",
        serverUrl: SERVER_URL,
        version: Constants.expoConfig?.version ?? "1.0.0",
        locale,
        themeMode,
        currency,
        voiceConfirm,
      }}
      on={{ setLocale, setCurrency, setThemeMode, setVoiceConfirm, signOut }}
    />
  );
}
