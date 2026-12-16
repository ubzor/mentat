import { useQuery } from "@tanstack/react-query";
import { router } from "expo-router";
import { useMemo } from "react";
import { listHealth } from "@/data/local";
import HealthAnalytics, {
  rowsToCharts,
  type ChartsData,
} from "@/components/patterns/health-analytics";
import { useToday } from "@/lib/use-today";
import { useAuth } from "@/store/auth";

/**
 * Stage 0017 (revision): the "Health charts" page — a THIN screen
 * (the screen-thin + pattern-component convention of stages
 * 0006/0011), now nested INSIDE the Health tab (the `health/` group's
 * Stack, see `_layout.tsx`) instead of a root-level route.
 *
 * Opened from the ChartLine button in the Health tab header
 * (`Actions.onOpenCharts` → `router.push("/health/charts")`). Being a
 * screen of the Health tab's nested Stack, the attached bottom tab bar
 * stays visible; tapping the «Здоровье» tab item or pressing Android
 * back returns to the Health tab's main page. The header's back arrow
 * (user-feedback round) calls `Actions.onBack` → `router.back()`.
 *
 * Read-only: local `health_entries` via react-query (the same cache key
 * the Health tab reads) → `rowsToCharts` maps the rows to 4 metrics ×
 * (current + previous window) for each 7D/30D/90D period.
 */
export default function HealthChartsScreen() {
  const { user } = useAuth();
  // Stage 0012: the local day, flipping at midnight — the window anchor,
  // so the periods slide to the new day when the calendar rolls over.
  const today = useToday();

  const { data: health = [] } = useQuery({
    queryKey: ["health", user?.id],
    queryFn: () => (user ? listHealth(user.id) : []),
    enabled: !!user,
  });

  const data = useMemo<ChartsData | null>(
    () => (user ? rowsToCharts(health, today) : null),
    [health, user, today],
  );

  if (!user || !data) return null;

  return <HealthAnalytics data={data} on={{ onBack: () => router.back() }} />;
}
