import { useQueryClient } from "@tanstack/react-query";
import { Tabs } from "expo-router";
import { useEffect } from "react";
import { onDataChanged, syncNow } from "@/data/sync";
import { useLocale } from "@/i18n";

export default function TabsLayout() {
  const { t } = useLocale();
  const qc = useQueryClient();

  // Refresh local lists whenever the sync engine or a local mutation
  // changes data.
  useEffect(() => onDataChanged(() => qc.invalidateQueries()), [qc]);

  // Sync as soon as the tabs become visible (and again on reconnect).
  useEffect(() => {
    syncNow();
  }, []);

  return (
    <Tabs screenOptions={{ headerShown: false }}>
      <Tabs.Screen name="index" options={{ title: t("home") }} />
      <Tabs.Screen name="tasks" options={{ title: t("tasks") }} />
      <Tabs.Screen name="money" options={{ title: t("money") }} />
      <Tabs.Screen name="food" options={{ title: t("food") }} />
      <Tabs.Screen name="settings" options={{ title: t("settings") }} />
    </Tabs>
  );
}
