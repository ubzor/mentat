import { useQueryClient } from "@tanstack/react-query";
import { Tabs } from "expo-router";
import { useEffect } from "react";
import { type ColorValue } from "react-native";
import {
  HeartPulse,
  Home,
  ListChecks,
  Settings,
  Utensils,
  Wallet,
  type LucideIcon,
} from "lucide-react-native";
import { onDataChanged, syncNow } from "@/data/sync";
import { useLocale } from "@/i18n";

/**
 * Stage 0006: expo-router 58's bottom tab bar renders a `MissingIcon`
 * placeholder for screens without `tabBarIcon` — a "⏷" text glyph that the
 * device font draws as a crossed rectangle — so every tab needs an
 * explicit icon (lucide, already used across the app).
 */
function tabIcon(Icon: LucideIcon) {
  function TabIcon({ color, size }: { color: ColorValue; size: number }) {
    return <Icon size={size} color={typeof color === "string" ? color : "#808080"} />;
  }
  return TabIcon;
}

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
      <Tabs.Screen
        name="index"
        options={{ title: t("home"), tabBarIcon: tabIcon(Home) }}
      />
      <Tabs.Screen
        name="tasks"
        options={{ title: t("tasks"), tabBarIcon: tabIcon(ListChecks) }}
      />
      <Tabs.Screen
        name="money"
        options={{ title: t("money"), tabBarIcon: tabIcon(Wallet) }}
      />
      <Tabs.Screen
        name="health"
        options={{ title: t("health"), tabBarIcon: tabIcon(HeartPulse) }}
      />
      <Tabs.Screen
        name="food"
        options={{ title: t("food"), tabBarIcon: tabIcon(Utensils) }}
      />
      <Tabs.Screen
        name="settings"
        options={{ title: t("settings"), tabBarIcon: tabIcon(Settings) }}
      />
    </Tabs>
  );
}
