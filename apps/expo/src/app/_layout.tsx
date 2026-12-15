import { QueryClientProvider } from "@tanstack/react-query";
import { Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import "@/global.css";
import { queryClient } from "@/data/query-client";
import { startSyncWatcher } from "@/data/sync";
import { ToastBridge } from "@/components/toast-bridge";
import { GluestackUIProvider } from "@/components/ui/gluestack-ui-provider";
import { navDarkTheme, navLightTheme } from "@/nav-theme";
import { LocaleProvider } from "@/i18n";
import { loadAuth, useAuth } from "@/store/auth";
import { loadSettings, useSettings } from "@/store/settings";
import { loadCurrency, useCurrency } from "@/store/currency";
import { loadTheme, useAppScheme, useTheme } from "@/store/theme";

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const { user, ready } = useAuth();
  const { mode, ready: themeReady } = useTheme();
  const settingsReady = useSettings((s) => s.ready);
  const currencyReady = useCurrency((s) => s.ready);
  // Router UI (tab bar, headers) colors: resolved scheme, live-switchable.
  const navTheme = useAppScheme() === "dark" ? navDarkTheme : navLightTheme;

  useEffect(() => {
    loadAuth();
    loadTheme();
    loadSettings();
    loadCurrency();
  }, []);

  useEffect(() => {
    if (!ready || !themeReady) return;
    SplashScreen.hideAsync().catch(() => {});
    return startSyncWatcher();
  }, [ready, themeReady]);

  if (!ready || !themeReady || !settingsReady || !currencyReady) return null;

  return (
    <GestureHandlerRootView>
      <ThemeProvider value={navTheme}>
        <GluestackUIProvider mode={mode}>
          <QueryClientProvider client={queryClient}>
            <LocaleProvider>
              <StatusBar style="auto" />
              {/* Top-of-screen toasts (food ops + voice-input errors) */}
              <ToastBridge />
              <Stack screenOptions={{ headerShown: false }}>
                <Stack.Protected guard={!!user}>
                  <Stack.Screen name="(tabs)" />
                </Stack.Protected>
                <Stack.Protected guard={!user}>
                  <Stack.Screen name="(auth)" />
                </Stack.Protected>
              </Stack>
            </LocaleProvider>
          </QueryClientProvider>
        </GluestackUIProvider>
      </ThemeProvider>
    </GestureHandlerRootView>
  );
}
