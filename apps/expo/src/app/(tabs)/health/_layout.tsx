import { Stack } from "expo-router";

/**
 * Stage 0017 revision (user feedback): the Health tab is now a nested
 * Stack instead of a single screen. The "Health charts" page
 * (charts.tsx) pushes INSIDE the tab, so the attached bottom tab bar
 * stays visible while it is open — and tapping the «Здоровье» tab item
 * returns to the tab's main page (the index screen), as the user
 * requires. Android back pops the charts screen back to the index too.
 */
export default function HealthStackLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
