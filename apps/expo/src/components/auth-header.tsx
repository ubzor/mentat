import { Pressable, Text, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Moon, Sun } from "lucide-react-native";
import { useLocale } from "@/i18n";
import { useAppScheme, useTheme } from "@/store/theme";

/**
 * The two controls themselves: an RU/EN switch (useLocale) and a two-state
 * light/dark theme toggle (same semantics as the web ThemeToggle; "system"
 * stays reachable on the settings screen). No positioning — the caller
 * places the row.
 */
export function AuthControls() {
  const { locale, setLocale } = useLocale();
  const { setMode } = useTheme();
  const dark = useAppScheme() === "dark";

  const pill =
    "h-[32px] min-w-[44px] px-3 rounded-full items-center justify-center bg-gray-100 dark:bg-gray-900";

  return (
    <View className="flex-row gap-2">
      <Pressable
        role="button"
        aria-label="Switch language"
        testID="switchLocale"
        onPress={() => setLocale(locale === "ru" ? "en" : "ru")}
        className={pill}
      >
        <Text className="text-[13px] font-semibold text-gray-700 dark:text-gray-200">
          {locale === "ru" ? "EN" : "RU"}
        </Text>
      </Pressable>
      <Pressable
        role="button"
        aria-label="Toggle theme"
        testID="toggleTheme"
        onPress={() => setMode(dark ? "light" : "dark")}
        className={pill}
      >
        {dark ? <Sun size={16} color="#FAFAFA" /> : <Moon size={16} color="#0A0A0A" />}
      </Pressable>
    </View>
  );
}

/**
 * AuthControls pinned to the top-right corner under the status bar. For
 * screens that reserve top padding (sign-in, forgot-password) this overlay
 * never covers pattern content; for sign-up the controls go through its
 * `header` prop instead (its top bar has no free corner). Stage 0026
 * (user request): a bit of breathing room below the status bar (+12).
 */
export function AuthHeader() {
  const insets = useSafeAreaInsets();
  return (
    <View
      pointerEvents="box-none"
      className="absolute top-0 left-0 right-0"
      style={{ paddingTop: insets.top + 12 }}
    >
      <View className="flex-row justify-end px-4">
        <AuthControls />
      </View>
    </View>
  );
}
