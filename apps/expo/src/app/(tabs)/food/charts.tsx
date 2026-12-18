import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useMemo } from "react";
import { listFood } from "@/data/local";
import FoodAnalyticsPattern, {
  rowsToFoodCharts,
  type FoodChartsData,
} from "@/components/patterns/food-analytics";
import { useToday } from "@/lib/use-today";
import { useAuth } from "@/store/auth";

/**
 * Stage 0024: the "Food charts" page — a THIN screen (the
 * screen-thin + pattern-component convention of stages 0006/0011/0017),
 * nested INSIDE the Food tab (the `food/` group's Stack, see
 * _layout.tsx).
 *
 * Opened from the ChartLine button in the Food page header
 * (`Actions.onOpenCharts` → `router.push("/food/charts")`). Being a
 * screen of the Food tab's nested Stack, the attached bottom tab bar
 * stays visible; tapping the «Еда» tab item (stage-0024 tab-bar re-tap
 * handling in (tabs)/_layout.tsx) or pressing Android back returns to
 * the Food page. The header's back arrow calls `Actions.onBack` →
 * `router.back()`.
 *
 * Read-only: local `food_entries` via react-query (the same cache key
 * the Food page reads) → `rowsToFoodCharts` maps the rows to daily kcal
 * + macro totals for each 7D/30D/90D window.
 */
export default function FoodChartsScreen() {
  const { user } = useAuth();
  // Stage 0012: the local day, flipping at midnight — the window anchor,
  // so the windows slide to the new day when the calendar rolls over.
  const today = useToday();

  const { data: food = [] } = useQuery({
    queryKey: ["food", user?.id],
    queryFn: () => (user ? listFood(user.id) : []),
    enabled: !!user,
  });

  const data = useMemo<FoodChartsData | null>(
    () => (user ? rowsToFoodCharts(food, today) : null),
    [food, user, today],
  );

  if (!user || !data) return null;

  return <FoodAnalyticsPattern data={data} on={{ onBack: () => router.back() }} />;
}
