import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack, ThemeProvider } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { GestureHandlerRootView } from "react-native-gesture-handler";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import "@/global.css";
import { startSyncWatcher } from "@/data/sync";
import { GluestackUIProvider } from "@/components/ui/gluestack-ui-provider";
import { navDarkTheme, navLightTheme } from "@/nav-theme";
import { LocaleProvider } from "@/i18n";
import { loadAuth, useAuth } from "@/store/auth";
import { loadTheme, useAppScheme, useTheme } from "@/store/theme";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 0, staleTime: 0 } },
});

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const { user, ready } = useAuth();
  const { mode, ready: themeReady } = useTheme();
  // Router UI (tab bar, headers) colors: resolved scheme, live-switchable.
  const navTheme = useAppScheme() === "dark" ? navDarkTheme : navLightTheme;

  useEffect(() => {
    loadAuth();
    loadTheme();
  }, []);

  useEffect(() => {
    if (!ready || !themeReady) return;
    SplashScreen.hideAsync().catch(() => {});
    return startSyncWatcher();
  }, [ready, themeReady]);

  if (!ready || !themeReady) return null;

  return (
    <GestureHandlerRootView>
      <ThemeProvider value={navTheme}>
        <GluestackUIProvider mode={mode}>
          <QueryClientProvider client={queryClient}>
            <LocaleProvider>
              <StatusBar style="auto" />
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
