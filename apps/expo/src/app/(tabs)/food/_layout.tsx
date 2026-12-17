import { Stack } from "expo-router";

/**
 * Stage 0021: the Food tab is a nested Stack (the Health tab's
 * convention, stage 0017): the "Мои продукты" (foods library) page
 * (foods.tsx) pushes INSIDE the tab from the top-right button of the
 * main page, so the attached bottom tab bar stays visible while it is
 * open. Tapping the «Еда» tab item or pressing Android back returns to
 * the tab's main page (index.tsx).
 */
export default function FoodStackLayout() {
  return <Stack screenOptions={{ headerShown: false }} />;
}
