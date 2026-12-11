import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { Stack } from "expo-router";
import * as SplashScreen from "expo-splash-screen";
import { StatusBar } from "expo-status-bar";
import { useEffect } from "react";
import "@/global.css";
import { startSyncWatcher } from "@/data/sync";
import { GluestackUIProvider } from "@/components/ui/gluestack-ui-provider";
import { LocaleProvider } from "@/i18n";
import { loadAuth, useAuth } from "@/store/auth";

const queryClient = new QueryClient({
  defaultOptions: { queries: { retry: 0, staleTime: 0 } },
});

SplashScreen.preventAutoHideAsync().catch(() => {});

export default function RootLayout() {
  const { user, ready } = useAuth();

  useEffect(() => {
    loadAuth();
  }, []);

  useEffect(() => {
    if (!ready) return;
    SplashScreen.hideAsync().catch(() => {});
    return startSyncWatcher();
  }, [ready]);

  if (!ready) return null;

  return (
    <GluestackUIProvider>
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
  );
}
