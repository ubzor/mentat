/**
 * "Health analytics" — the Health charts page (stage 0017), opened from the
 * ChartLine button in the Health tab header.
 *
 * A faithful native reconstruction of the gluestack "Analytics dashboard"
 * Pro pattern (a store-analytics dashboard: headline area chart + KPI
 * cards + top-products bars). The pattern is Pro — our API plan has no
 * source access — so the reconstruction uses (in fidelity order):
 *   1. the preview's Metro app bundle, fetched through Chrome DevTools
 *      Protocol: the FULL component logic — data tables, chart geometry,
 *      every animation constant (see the stage log);
 *   2. the live preview DOM at mobile (393×852) + desktop width in both
 *      themes (`?theme=light`).
 * Same approach as stages 0004/0005/0007/0009/0010.
 *
 * THE CHART ENGINE — there is NO chart library in the original. The chart
 * is hand-drawn SVG via react-native-svg (Svg/Path/Defs/LinearGradient/
 * Stop): smooth cubic lines (each segment's two control points share the
 * mid-x), a vertical-gradient area fill under each line, three grid
 * lines, and pulsing end-point markers. Reference geometry reused:
 * height 168; plot y = 26 … 158; x = 8 … width−8; the y-range is padded
 * by 12% of (max−min) on both sides.
 *
 * User-feedback rounds (2026-12-16, after the first device pass) changed
 * the reference layout on purpose:
 *  - the headline number / delta badge / "vs previous N days" sub-line
 *    are GONE — the numbers live ON the chart instead: a value label in
 *    the series' colour at every point when the point count is small
 *    (≤ 12 total), else at each series' last point; drag-to-inspect
 *    shows a multi-line tooltip (date + every selected metric's value);
 *  - the dashed previous-period line is gone with it (the user never
 *    saw it — the demo user's previous windows are empty — and its only
 *    consumer, the delta badge, was removed). `prev` series data is
 *    still mapped by `rowsToCharts` but not rendered, so the feature is
 *    one render pass away from coming back;
 *  - the 2×2 KPI cards are a single row of four legend chips
 *    (coloured square + short name: Вес / Сист. / Диаст. / Пульс);
 *    the square's colour IS the colour the metric's line is drawn in;
 *    chips MULTI-select (0…4 metrics) and every selected metric is
 *    drawn on the shared chart at the same time;
 *  - the X axis is DATE-based (the first/last dates pinned to the plot
 *    edges like the reference; a day with two measurements gets two
 *    close positions around its date's centre) so series with
 *    different point densities (weight 1/day vs BP/pulse up to 2/day)
 *    stay aligned.
 *
 * Adapted to the app's health data (stage decisions):
 *  - metrics = Weight / Systolic / Diastolic / Pulse (the reference's
 *    Revenue / Orders / Visitors / Conversion);
 *  - weight = 1 point/day (the day's weight row), BP/pulse = up to 2
 *    points/day (morning + bedtime — the "evening" slot carries no
 *    vitals, see VITALS_BY_SLOT in medication-reminders.tsx).
 *
 * Stage 0026 (revision): the bottom "Топ товаров" demo section is
 * REPLACED by a real period summary (the user's request — "сделай
 * настоящую сводку за тот период, который выбран сверху"):
 *  - weight row: the period's FIRST → LAST measurement + the Δ badge
 *    (loss = emerald, gain = rose — the app's down/up semantics), plus
 *    the goal line ("Цель: N кг · до цели M кг" / "Цель достигнута" /
 *    "Цель не задана");
 *  - BP row: the period MEAN + the peak vs the user's norm
 *    ("ср. 125/81 · пик 133/87" + "Норма: ≤130 / ≤85") with a
 *    «в норме» / «выше нормы» chip (mean strictly above either limit
 *    → rose); pulse row: the same shape;
 *  - the goal / norm values are EDITABLE in place: tapping a metric's
 *    line expands the row into a small numeric form (comma-tolerant
 *    parsing, the «Мои продукты» idiom) — saving writes the
 *    per-user `user_goals` row locally-first (DB + outbox → server,
 *    LWW-by-updatedAt) through `Actions.onSaveGoals`.
 *
 * Data contract: the screen receives `ChartsData` (points +
 * previous-window points per period × metric) mapped from local
 * `health_entries` rows by the exported `rowsToCharts(rows, now)`, and
 * the user's goals row (`GoalsRow | null` — null = never saved, the
 * card shows the schema defaults). Without `data` it runs on
 * SAMPLE_CHARTS (standalone preview).
 *
 * react-native-svg for the chart; Reanimated for every animation
 * (segmented-thumb spring, reveal clip, marker halos, press-scale,
 * staggered FadeInDown entrances, demo-bar springs); GPressable for the
 * pressable surfaces.
 */
import {
  GButton,
  GButtonText,
  GInput,
  GInputField,
  GPressable,
  GToast,
  GToastTitle,
  useGToast,
} from "@/components/ui/gluestack";
import { localIso } from "@/lib/use-today";
import { useLocale } from "@/i18n";
import { useAppScheme } from "@/store/theme";
import type { HealthEntry } from "@mentat/db";
import { useEffect, useMemo, useState } from "react";
import {
  ScrollView,
  Text as RNText,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ArrowLeft,
  Gauge,
  HeartPulse,
  Pencil,
  Weight,
  type LucideIcon,
} from "lucide-react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
} from "react-native-reanimated";
import { Defs, LinearGradient, Path, Stop, Svg, Text } from "react-native-svg";

// ─── Palette ────────────────────────────────────────────────────────────────
// The reference screen ships its own identity (stage decision, same as the
// stage-0009 pattern) — the ORIGINAL analytics-dashboard's hardcoded
// light/dark tokens, restored from the preview bundle's palette function.

function usePalette() {
  const dark = useAppScheme() === "dark";
  return {
    dark,
    pageBg: dark ? "#000000" : "#F4F4F6",
    card: dark ? "#111113" : "#FFFFFF",
    fg: dark ? "#FAFAFA" : "#0A0A0A",
    muted: dark ? "#8E8E93" : "#6E6E76",
    /** scrub cursor + misc hairlines */
    faint: dark ? "#4A4A50" : "#C4C4CC",
    /** the three grid lines */
    gridLine: dark ? "#232327" : "#ECECEF",
    /** segmented-control track + demo bar track */
    track: dark ? "#1A1A1D" : "#E9E9ED",
    accent: dark ? "#3B82F6" : "#1064FF",
    /** stage 0026 — status semantics (emerald = OK / loss, rose = bad / gain) */
    emerald: "#10B981",
    rose: "#F43F5E",
    emeraldTint: dark ? "rgba(16,185,129,0.16)" : "rgba(16,185,129,0.1)",
    roseTint: dark ? "rgba(244,63,94,0.16)" : "rgba(244,63,94,0.1)",
  };
}
type Palette = ReturnType<typeof usePalette>;

// Per-metric chart colours (user-feedback round: the legend chip's square
// is exactly the colour its line is drawn in). Rose/emerald double as the
// app's "down"/"up" semantics from the removed delta badges; amber is from
// the demo section's tint vocabulary. Per-theme variants only where the
// reference accent shifts.
const METRIC_COLORS: Record<MetricKey, { dark: string; light: string }> = {
  weight: { dark: "#3B82F6", light: "#1064FF" },
  systolic: { dark: "#F43F5E", light: "#F43F5E" },
  diastolic: { dark: "#10B981", light: "#10B981" },
  pulse: { dark: "#F59E0B", light: "#D97706" },
};
const metricColor = (key: MetricKey, pal: Palette): string =>
  pal.dark ? METRIC_COLORS[key].dark : METRIC_COLORS[key].light;

// ─── Types & contract ───────────────────────────────────────────────────────

export type PeriodKey = "7D" | "30D" | "90D";
export type MetricKey = "weight" | "systolic" | "diastolic" | "pulse";

/** One measurement on the chart. */
export interface ChartPoint {
  value: number;
  /** local calendar day "YYYY-MM-DD" */
  date: string;
}

/** A metric's two windows: the current period + the one before it. */
export interface MetricSeries {
  /** current window, chronological (oldest → newest) */
  points: ChartPoint[];
  /** previous window, chronological */
  prev: ChartPoint[];
}

export type ChartsData = {
  periods: Record<PeriodKey, Record<MetricKey, MetricSeries>>;
};

/** The screen's callbacks (the app's Actions convention). */
export type Actions = {
  /** header back button — pops back to the Health tab's main page */
  onBack?: () => void;
  /**
   * Stage 0026 — persist a goal edit from the summary card's inline
   * form. The thin screen does the local-first write (DB + outbox →
   * server) + the query invalidation.
   */
  onSaveGoals?: (input: GoalsSaveInput) => void;
};

type Props = { data?: ChartsData; goals?: GoalsRow | null; on?: Actions };

/** Stage 0026 — the user's goals row (0 or 1 rows per user). */
export interface GoalsRow {
  /** kg; null = no weight goal set yet */
  targetWeightKg: number | null;
  /** the upper "still normal" systolic bound, mmHg */
  bpSysMax: number;
  /** the upper "still normal" diastolic bound, mmHg */
  bpDiaMax: number;
  /** the upper "still normal" resting pulse, bpm */
  pulseMax: number;
}

/** A saved goal edit — only the fields the metric's form carries. */
export interface GoalsSaveInput {
  targetWeightKg?: number | null;
  bpSysMax?: number;
  bpDiaMax?: number;
  pulseMax?: number;
}

// ─── Constants ──────────────────────────────────────────────────────────────

const PERIODS: { key: PeriodKey; days: number; ariaKey: string }[] = [
  { key: "7D", days: 7, ariaKey: "charts_period_7d" },
  { key: "30D", days: 30, ariaKey: "charts_period_30d" },
  { key: "90D", days: 90, ariaKey: "charts_period_90d" },
];

interface MetricMeta {
  key: MetricKey;
  /** legend chip label (the short names, user-feedback round) */
  shortKey: string;
  /** point value label decimals */
  decimals: number;
}

const METRICS: MetricMeta[] = [
  { key: "weight", shortKey: "charts_weight_s", decimals: 1 },
  { key: "systolic", shortKey: "charts_systolic_s", decimals: 0 },
  { key: "diastolic", shortKey: "charts_diastolic_s", decimals: 0 },
  { key: "pulse", shortKey: "charts_pulse_s", decimals: 0 },
];

/**
 * Stage 0026 — the schema defaults shown while the user has never
 * saved a goals row (the row is created lazily on the first edit).
 */
const GOALS_DEFAULTS: GoalsRow = {
  targetWeightKg: null,
  bpSysMax: 130,
  bpDiaMax: 85,
  pulseMax: 80,
};

// Chart geometry — the reference's exact numbers (stage log).
const CHART_H = 168;
const CHART_TOP = 26; // y of the plot area's top edge
const CHART_PLOT = 132; // plot height (26 … 158)
const CHART_SIDE = 8; // left/right x margin

const TAB_NUM = { fontVariant: ["tabular-nums"] } as const;

// ─── Data mapping ───────────────────────────────────────────────────────────

/**
 * Maps local `health_entries` rows into the screen data.
 *
 * Windows end at `now` (local calendar day): current = the last `days`
 * days inclusive; previous = the `days` before that. Per day the points
 * are collected in slot order morning → bedtime (the only two slots that
 * carry vitals). Weight takes the day's first weight row regardless of
 * slot (the UI offers it in the morning; the AI parser may file a late
 * weighing under bedtime).
 */
export function rowsToCharts(
  rows: HealthEntry[],
  now: Date = new Date(),
): ChartsData {
  const pick = (row: HealthEntry | undefined, metric: MetricKey): number | null => {
    if (!row) return null;
    switch (metric) {
      case "weight":
        return row.weightKg ?? null;
      case "systolic":
        return row.kind === "bp" ? (row.systolic ?? null) : null;
      case "diastolic":
        return row.kind === "bp" ? (row.diastolic ?? null) : null;
      case "pulse":
        return row.kind === "pulse" ? (row.bpm ?? null) : null;
    }
  };

  const collect = (
    fromDaysAgo: number,
    toDaysAgo: number,
    metric: MetricKey,
  ): ChartPoint[] => {
    const pts: ChartPoint[] = [];
    for (let i = fromDaysAgo; i >= toDaysAgo; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const iso = localIso(d);
      const dayRows = rows.filter((r) => r.date === iso && r.kind !== "med");
      if (metric === "weight") {
        const v = pick(dayRows.find((r) => r.kind === "weight"), metric);
        if (v != null) pts.push({ value: v, date: iso });
      } else {
        // a slot can carry BOTH a bp row and a pulse row (one row per
        // (kind, date, slot)) — match the kind as well as the slot
        const kind = metric === "pulse" ? "pulse" : "bp";
        for (const slot of ["morning", "bedtime"] as const) {
          const v = pick(
            dayRows.find((r) => r.slot === slot && r.kind === kind),
            metric,
          );
          if (v != null) pts.push({ value: v, date: iso });
        }
      }
    }
    return pts;
  };

  const periods = {} as ChartsData["periods"];
  for (const { key, days } of PERIODS) {
    const rec = {} as Record<MetricKey, MetricSeries>;
    for (const m of METRICS) {
      rec[m.key] = {
        points: collect(days - 1, 0, m.key),
        prev: collect(2 * days - 1, days, m.key),
      };
    }
    periods[key] = rec;
  }
  return { periods };
}

/**
 * A small SAMPLE for standalone preview (no `data` prop) — health-shaped
 * values at plausible magnitudes (weight ~75 kg, BP ~128/82, pulse ~66).
 * Dates are relative to the wall-clock day at module load.
 */
export const SAMPLE_CHARTS: ChartsData = (() => {
  const now = new Date();
  const iso = (daysAgo: number) =>
    localIso(
      new Date(now.getFullYear(), now.getMonth(), now.getDate() - daysAgo),
    );
  /** values ↔ daysAgo arrays, oldest → newest. */
  const mk = (daysAgo: number[], values: number[]): ChartPoint[] =>
    values.map((value, i) => ({ value, date: iso(daysAgo[i]) }));

  // 7D windows: weight = 1 point/day; BP/pulse = 2 points/day
  // (morning + bedtime), like the real rows.
  const w7 = [6, 5, 4, 3, 2, 1, 0];
  const w7prev = [13, 12, 11, 10, 9, 8, 7];
  const v7 = [6, 6, 5, 5, 4, 4, 3, 3, 2, 2, 1, 1, 0, 0];
  const v7prev = [13, 13, 12, 12, 11, 11, 10, 10, 9, 9, 8, 8, 7, 7];
  // 30D / 90D sample series: 10 / 12 points (the reference's sampling);
  // the previous window is the same shape shifted by the period length.
  const w10 = [29, 26, 23, 20, 17, 14, 11, 8, 5, 2];
  const w10prev = w10.map((x) => x + 30);
  const w12 = [87, 80, 73, 66, 59, 52, 45, 38, 31, 24, 17, 10];
  const w12prev = w12.map((x) => x + 90);

  return {
    periods: {
      "7D": {
        weight: {
          points: mk(w7, [75.2, 75.0, 75.1, 74.8, 74.9, 74.6, 74.5]),
          prev: mk(w7prev, [75.9, 75.7, 75.8, 75.5, 75.6, 75.3, 75.4]),
        },
        systolic: {
          points: mk(v7, [126, 131, 128, 133, 124, 129, 130, 135, 127, 132, 125, 130, 129, 134]),
          prev: mk(v7prev, [124, 129, 126, 131, 122, 127, 128, 133, 125, 130, 123, 128, 127, 132]),
        },
        diastolic: {
          points: mk(v7, [80, 84, 82, 86, 79, 82, 84, 88, 81, 85, 80, 83, 83, 86]),
          prev: mk(v7prev, [78, 82, 80, 84, 77, 80, 82, 86, 79, 83, 78, 81, 81, 84]),
        },
        pulse: {
          points: mk(v7, [66, 62, 68, 64, 65, 61, 70, 66, 67, 63, 64, 60, 69, 65]),
          prev: mk(v7prev, [68, 64, 70, 66, 67, 63, 72, 68, 69, 65, 66, 62, 71, 67]),
        },
      },
      "30D": {
        weight: {
          points: mk(w10, [75.8, 75.6, 75.5, 75.3, 75.4, 75.1, 75.2, 74.9, 75.0, 74.7]),
          prev: mk(w10prev, [76.3, 76.1, 76.0, 76.2, 75.9, 76.0, 75.7, 75.8, 75.6, 75.7]),
        },
        systolic: {
          points: mk(w10, [127, 125, 128, 124, 126, 123, 127, 125, 124, 122]),
          prev: mk(w10prev, [129, 131, 128, 132, 130, 127, 131, 129, 128, 130]),
        },
        diastolic: {
          points: mk(w10, [81, 79, 82, 78, 80, 77, 81, 79, 78, 77]),
          prev: mk(w10prev, [83, 85, 82, 86, 84, 81, 85, 83, 82, 84]),
        },
        pulse: {
          points: mk(w10, [67, 65, 68, 64, 66, 63, 67, 65, 64, 62]),
          prev: mk(w10prev, [69, 71, 68, 72, 70, 67, 71, 69, 68, 70]),
        },
      },
      "90D": {
        weight: {
          points: mk(w12, [77.4, 77.1, 76.8, 76.9, 76.5, 76.2, 76.4, 75.9, 76.1, 75.6, 75.3, 74.9]),
          prev: mk(w12prev, [78.9, 78.7, 78.4, 78.6, 78.2, 78.0, 78.3, 77.8, 78.0, 77.5, 77.2, 77.6]),
        },
        systolic: {
          points: mk(w12, [131, 130, 129, 128, 129, 127, 126, 127, 125, 126, 124, 123]),
          prev: mk(w12prev, [133, 132, 134, 131, 132, 130, 129, 131, 128, 130, 127, 129]),
        },
        diastolic: {
          points: mk(w12, [84, 83, 84, 82, 83, 81, 80, 81, 79, 80, 78, 78]),
          prev: mk(w12prev, [86, 85, 87, 84, 85, 83, 82, 84, 81, 83, 80, 82]),
        },
        pulse: {
          points: mk(w12, [70, 69, 68, 69, 67, 66, 65, 66, 64, 65, 63, 62]),
          prev: mk(w12prev, [72, 71, 73, 70, 71, 69, 68, 70, 67, 69, 66, 68]),
        },
      },
    },
  };
})();

// ─── Formatting ─────────────────────────────────────────────────────────────

function useFmt() {
  const { locale } = useLocale();
  const tag = locale === "ru" ? "ru-RU" : "en-US";
  return useMemo(
    () => ({
      /** "5 дек" / "Dec 5" — axis ticks, the tooltip, the sub-line. */
      shortDate: (iso: string) => {
        const [y, m, dd] = iso.split("-").map(Number);
        return new Date(y, m - 1, dd).toLocaleDateString(tag, {
          month: "short",
          day: "numeric",
        });
      },
      num: (n: number, decimals: number) =>
        n.toLocaleString(tag, { maximumFractionDigits: decimals }),
      /** "−1,0" / "-1.0" — always one decimal (the weight Δ badge). */
      signed1: (n: number) =>
        n.toLocaleString(tag, {
          minimumFractionDigits: 1,
          maximumFractionDigits: 1,
        }),
    }),
    [tag],
  );
}
type Fmt = ReturnType<typeof useFmt>;

// ─── Chart geometry (the reference's algorithm) ─────────────────────────────

interface Pt {
  x: number;
  y: number;
}

/** The reference's smooth path: `M x0,y0`, then per segment
 *  `C midX,y0 midX,y1 x1,y1` — both control points on the mid-x. */
function smoothPath(pts: Pt[]): string {
  if (pts.length === 0) return "";
  let s = `M${pts[0].x},${pts[0].y}`;
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const mid = +((a.x + b.x) / 2).toFixed(1);
    s += ` C${mid},${a.y} ${mid},${b.y} ${b.x},${b.y}`;
  }
  return s;
}

// ─── Sub-components ─────────────────────────────────────────────────────────

/** One selected metric's series for the chart. */
type SeriesDef = {
  meta: MetricMeta;
  color: string;
  /** chronological */
  points: ChartPoint[];
};

/**
 * The interactive multi-series chart (user-feedback round: N metrics on
 * a shared DATE axis, each drawn in its own colour — the legend chip's
 * square colour IS the line colour).
 *
 * X axis = dates edge-to-edge: the FIRST date sits at x = 8 and the
 * LAST at x = width−8 (the reference's full-span geometry — a
 * per-slot-centred layout would squeeze the data into the chart's
 * middle, which the user saw as a half-width chart); intermediate
 * dates are evenly spaced between them. A date carrying two
 * measurements of a metric (morning + bedtime) takes two positions
 * ±inset around its centre (inset = min(14 dp, 22% of the date gap));
 * a single measurement sits at the date's centre.
 *
 * Y axis = min/max over ALL selected series' points, padded 12% of
 * (max−min) both sides (the reference's algorithm).
 *
 * Value labels ("цифры по месту" — the user removed the headline
 * number, so the numbers live on the chart): when the total point count
 * over the selected series is ≤ LABEL_ALL_MAX every point carries a
 * label in the series' colour above it; otherwise only each series'
 * LAST point does (90D × 2 measurements/day × 4 metrics would be
 * unreadable). A simple collision pass pushes down labels that would
 * overlap at the same x.
 *
 * Scrubbing: a plain View with RN responder events over the plot area —
 * grant/move map `locationX` to the nearest date slot, release clears.
 * While scrubbing: a 1 px cursor line at the slot centre, small dots on
 * each series' latest point of that date, the slot's tick highlighted,
 * and an inverted multi-line tooltip (date + one row per selected
 * metric: coloured square + the day's latest value).
 *
 * Idle: the reference's pulsing end marker (halo + card-bordered dot)
 * on EVERY selected series' last point, in the series' colour.
 *
 * Reveal clip: width 0 → full over 850 ms whenever `id` changes
 * (period switch or the selected set changing).
 */
const LABEL_ALL_MAX = 12;

function HealthChart({
  id,
  seriesList,
  width,
  active,
  onScrub,
  pal,
  fmt,
}: {
  /** identity change replays the reveal */
  id: string;
  seriesList: SeriesDef[];
  width: number;
  /** the scrubbed date-slot index, or null when idle */
  active: number | null;
  onScrub: (slotIndex: number | null) => void;
  pal: Palette;
  fmt: Fmt;
}) {
  const geo = useMemo(() => {
    // unique dates across the selected series (ISO dates sort lexically)
    const dates = [
      ...new Set(seriesList.flatMap((s) => s.points.map((p) => p.date))),
    ].sort();
    const nSlots = dates.length;

    // Date centers span the FULL plot width edge-to-edge (the reference's
    // geometry for the first/last points): first date at x = 8, last date
    // at x = width−8 — with 2 dates that is exactly the old 2-point
    // layout. (A per-slot-centred layout insets each date into its slot's
    // middle and squeezes the data into the chart's centre — the user saw
    // it as a half-width chart.)
    const spanW = width - 2 * CHART_SIDE;
    const centers = dates.map(
      (_, di) =>
        nSlots <= 1 ? width / 2 : CHART_SIDE + spanW * (di / (nSlots - 1)),
    );

    // the morning/bedtime split inside a date: two positions around the
    // date's centre, clamped into the plot. Dense data (90D) → the inset
    // shrinks to a fraction of the date gap.
    const gap = nSlots > 1 ? spanW / (nSlots - 1) : spanW;
    const inset = Math.min(14, gap * 0.22);

    // a point's x: its date's center + the intra-date sub-position
    const xOf = (s: SeriesDef, p: ChartPoint): number => {
      const di = dates.indexOf(p.date);
      const sameDay = s.points.filter((q) => q.date === p.date);
      if (sameDay.length === 1) return +centers[di].toFixed(1);
      const pos = sameDay.indexOf(p);
      const x = centers[di] + (pos === 0 ? -inset : inset);
      return +Math.max(CHART_SIDE, Math.min(width - CHART_SIDE, x)).toFixed(1);
    };

    // Y range over all selected series, padded 12% (the reference)
    const all = seriesList.flatMap((s) => s.points.map((p) => p.value));
    let min = all.length ? Math.min(...all) : 0;
    let max = all.length ? Math.max(...all) : 1;
    const pad = 0.12 * (max - min);
    min -= pad;
    max += pad;
    const normY = (v: number) =>
      CHART_TOP + CHART_PLOT * (1 - (v - min) / (max - min || 1));

    const series = seriesList.map((s) => ({
      ...s,
      pts: s.points.map((p) => ({
        x: xOf(s, p),
        y: +normY(p.value).toFixed(1),
        value: p.value,
        date: p.date,
      })),
    }));

    // value labels — adaptive density + a simple vertical collision pass
    const totalPoints = series.reduce((n, s) => n + s.pts.length, 0);
    const labelEvery = totalPoints <= LABEL_ALL_MAX;
    const labels: { x: number; y: number; text: string; color: string }[] = [];
    for (const s of series) {
      const idxs =
        labelEvery || s.pts.length === 0
          ? s.pts.map((_, i) => i)
          : [s.pts.length - 1];
      for (const i of idxs) {
        const p = s.pts[i];
        labels.push({
          x: p.x,
          y: p.y - 10,
          text: fmt.num(p.value, s.meta.decimals),
          color: s.color,
        });
      }
    }
    labels.sort((a, b) => a.x - b.x || a.y - b.y);
    for (let i = 1; i < labels.length; i++) {
      if (
        Math.abs(labels[i].x - labels[i - 1].x) < 28 &&
        Math.abs(labels[i].y - labels[i - 1].y) < 15
      ) {
        labels[i] = { ...labels[i], y: labels[i - 1].y + 15 };
      }
    }

    return { dates, nSlots, centers, series, labels };
  }, [seriesList, width, fmt]);

  const { dates, nSlots, centers, series, labels } = geo;

  // Reveal clip: width 0 → full over 850 ms whenever the series identity
  // (period + selected set) changes.
  const reveal = useSharedValue(0);
  useEffect(() => {
    reveal.value = 0;
    reveal.value = withTiming(1, {
      duration: 850,
      easing: Easing.out(Easing.cubic),
    });
  }, [id, reveal]);
  const clipStyle = useAnimatedStyle(() => ({ width: reveal.value * width }));

  // The end-point halo pulse (the reference's loop: 1600 ms out-quad),
  // shared by every series' marker.
  const halo = useSharedValue(0);
  useEffect(() => {
    halo.value = withRepeat(
      withTiming(1, { duration: 1600, easing: Easing.out(Easing.quad) }),
      -1,
    );
  }, [halo]);
  const haloStyle = useAnimatedStyle(() => ({
    opacity: 0.45 * (1 - halo.value),
    transform: [{ scale: 1 + 1.8 * halo.value }],
  }));

  const slotCenterX = (i: number) => +centers[i].toFixed(1);

  const scrubTo = (x: number) => {
    if (nSlots === 0) return;
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < nSlots; i++) {
      const d = Math.abs(x - slotCenterX(i));
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    onScrub(best);
  };

  // the tooltip's rows for the scrubbed slot: every selected metric that
  // has a point on that date, the day's LATEST measurement
  const activeDate = active != null ? dates[active] : null;
  const tooltipRows =
    activeDate != null
      ? series
          .filter((s) => s.pts.some((p) => p.date === activeDate))
          .map((s) => {
            const onDate = s.pts.filter((p) => p.date === activeDate);
            const last = onDate[onDate.length - 1];
            return {
              key: s.meta.key,
              color: s.color,
              text: fmt.num(last.value, s.meta.decimals),
            };
          })
      : [];

  // Axis ticks: every date slot when ≤ 7, else the reference's 4
  // positions.
  const tickSlots =
    nSlots <= 7
      ? dates.map((_, i) => i)
      : [0, Math.round((nSlots - 1) / 3), Math.round((2 * (nSlots - 1)) / 3), nSlots - 1];

  return (
    <View>
      <View style={{ height: CHART_H, width }}>
        {[0.25, 0.5, 0.75].map((f) => (
          <View
            key={f}
            style={{
              position: "absolute",
              left: 0,
              right: 0,
              height: 1,
              top: CHART_TOP + CHART_PLOT * f,
              backgroundColor: pal.gridLine,
            }}
          />
        ))}
        <Animated.View style={[{ height: CHART_H, overflow: "hidden" }, clipStyle]}>
          <Svg width={width} height={CHART_H}>
            <Defs>
              {series.map((s) => (
                <LinearGradient
                  key={s.meta.key}
                  id={`hl-area-${s.meta.key}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <Stop offset="0" stopColor={s.color} stopOpacity={0.3} />
                  <Stop offset="1" stopColor={s.color} stopOpacity={0} />
                </LinearGradient>
              ))}
            </Defs>
            {series.map((s) => {
              if (s.pts.length === 0) return null;
              const dPath = smoothPath(s.pts);
              const first = s.pts[0];
              const last = s.pts[s.pts.length - 1];
              return [
                <Path
                  key={`${s.meta.key}-fill`}
                  d={`${dPath} L${last.x},${CHART_H} L${first.x},${CHART_H} Z`}
                  fill={`url(#hl-area-${s.meta.key})`}
                />,
                <Path
                  key={`${s.meta.key}-line`}
                  d={dPath}
                  stroke={s.color}
                  strokeWidth={2.5}
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />,
              ];
            })}
            {labels.map((l, i) => (
              <Text
                key={i}
                x={Math.max(20, Math.min(width - 20, l.x))}
                y={Math.max(CHART_TOP - 6, l.y)}
                fill={l.color}
                fontSize={12}
                fontWeight="600"
                textAnchor="middle"
              >
                {l.text}
              </Text>
            ))}
          </Svg>
        </Animated.View>

        {/* marker / cursor layer — keyed by the series identity so the
            FadeIn replays on period/selection switches (delayed 700 ms
            when idle so it lands after the reveal) */}
        <Animated.View
          key={id}
          entering={FadeIn.delay(active === null ? 700 : 0).duration(200)}
          pointerEvents="none"
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
        >
          {active === null &&
            series.map((s) => {
              const last = s.pts[s.pts.length - 1];
              if (!last) return null;
              return (
                <View key={s.meta.key} style={{ position: "absolute" }}>
                  <Animated.View
                    style={[
                      {
                        position: "absolute",
                        width: 12,
                        height: 12,
                        borderRadius: 6,
                        left: last.x - 6,
                        top: last.y - 6,
                        backgroundColor: s.color,
                      },
                      haloStyle,
                    ]}
                  />
                  <View
                    style={{
                      position: "absolute",
                      width: 13,
                      height: 13,
                      borderRadius: 7,
                      borderWidth: 2.5,
                      borderColor: pal.card,
                      backgroundColor: s.color,
                      left: last.x - 6.5,
                      top: last.y - 6.5,
                    }}
                  />
                </View>
              );
            })}
          {active != null && (
            <>
              <View
                style={{
                  position: "absolute",
                  top: 20,
                  bottom: 0,
                  width: 1,
                  left: slotCenterX(active) - 0.5,
                  backgroundColor: pal.faint,
                }}
              />
              {series.map((s) => {
                const onDate = s.pts.filter((p) => p.date === dates[active]);
                const last = onDate[onDate.length - 1];
                if (!last) return null;
                return (
                  <View
                    key={s.meta.key}
                    style={{
                      position: "absolute",
                      width: 11,
                      height: 11,
                      borderRadius: 6,
                      borderWidth: 2,
                      borderColor: pal.card,
                      backgroundColor: s.color,
                      left: last.x - 5.5,
                      top: last.y - 5.5,
                    }}
                  />
                );
              })}
              <View
                style={{
                  position: "absolute",
                  top: 0,
                  left: 0,
                  right: 0,
                  alignItems: "center",
                }}
              >
                <View
                  style={{
                    borderRadius: 8,
                    backgroundColor: pal.fg,
                    paddingHorizontal: 10,
                    paddingVertical: 6,
                  }}
                >
                  <RNText
                    style={{
                      fontSize: 11,
                      fontWeight: "700",
                      color: pal.card,
                      textAlign: "center",
                    }}
                  >
                    {fmt.shortDate(dates[active])}
                  </RNText>
                  {tooltipRows.map((row) => (
                    <View
                      key={row.key}
                      style={{
                        flexDirection: "row",
                        alignItems: "center",
                        gap: 5,
                        marginTop: 3,
                      }}
                    >
                      <View
                        style={{
                          width: 8,
                          height: 8,
                          borderRadius: 2,
                          backgroundColor: row.color,
                        }}
                      />
                      <RNText
                        style={{
                          fontSize: 12,
                          fontWeight: "600",
                          color: pal.card,
                          ...TAB_NUM,
                        }}
                      >
                        {row.text}
                      </RNText>
                    </View>
                  ))}
                </View>
              </View>
            </>
          )}
        </Animated.View>

        {nSlots > 0 && (
          <View
            style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
            onStartShouldSetResponder={() => true}
            onMoveShouldSetResponder={() => true}
            onResponderTerminationRequest={() => false}
            onResponderGrant={(e) => scrubTo(e.nativeEvent.locationX)}
            onResponderMove={(e) => scrubTo(e.nativeEvent.locationX)}
            onResponderRelease={() => onScrub(null)}
            onResponderTerminate={() => onScrub(null)}
          />
        )}
      </View>

      <View style={{ height: 18, marginTop: 6 }}>
        {tickSlots.map((si, tIdx) => (
          <RNText
            key={si}
            style={{
              position: "absolute",
              width: 60,
              fontSize: 11,
              color: active === si ? pal.fg : pal.muted,
              fontWeight: active === si ? "700" : "400",
              ...(tIdx === 0
                ? { left: 0, textAlign: "left" as const }
                : tIdx === tickSlots.length - 1
                  ? { right: 0, textAlign: "right" as const }
                  : { left: slotCenterX(si) - 30, textAlign: "center" as const }),
            }}
          >
            {fmt.shortDate(dates[si])}
          </RNText>
        ))}
      </View>
    </View>
  );
}

/** The 7D/30D/90D segmented control: a track (radius 14, padding 4) with
 *  an absolutely-positioned thumb (radius 10, width = innerWidth/3)
 *  spring-animated between slots (damping 20, stiffness 240, mass 0.7 —
 *  the reference's constants). */
function PeriodTabs({
  value,
  onChange,
  pal,
}: {
  value: PeriodKey;
  onChange: (k: PeriodKey) => void;
  pal: Palette;
}) {
  const { t } = useLocale();
  const [innerW, setInnerW] = useState(0);
  const idx = PERIODS.findIndex((p) => p.key === value);
  const thumbX = useSharedValue(0);
  useEffect(() => {
    if (innerW > 0) {
      thumbX.value = withSpring(idx * (innerW / 3), {
        damping: 20,
        stiffness: 240,
        mass: 0.7,
      });
    }
  }, [idx, innerW, thumbX]);
  const thumbStyle = useAnimatedStyle(() => ({
    transform: [{ translateX: thumbX.value }],
  }));

  return (
    <View
      onLayout={(e) => setInnerW(e.nativeEvent.layout.width - 8)}
      style={{
        flexDirection: "row",
        padding: 4,
        borderRadius: 14,
        backgroundColor: pal.track,
      }}
    >
      {innerW > 0 && (
        <Animated.View
          style={[
            {
              position: "absolute",
              top: 4,
              left: 4,
              bottom: 4,
              borderRadius: 10,
              width: innerW / 3,
              backgroundColor: pal.card,
            },
            !pal.dark && {
              shadowColor: "#000",
              shadowOpacity: 0.08,
              shadowRadius: 6,
              shadowOffset: { width: 0, height: 2 },
            },
            thumbStyle,
          ]}
        />
      )}
      {PERIODS.map((p) => (
        <GPressable
          key={p.key}
          accessibilityLabel={t(p.ariaKey)}
          accessibilityState={{ selected: p.key === value }}
          onPress={() => onChange(p.key)}
          style={{
            flex: 1,
            height: 34,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <RNText
            style={{
              fontSize: 14,
              fontWeight: "600",
              color: p.key === value ? pal.fg : pal.muted,
            }}
          >
            {/* the full names ("7 дней"…) instead of the reference's
                "7D" abbreviations (user-feedback round) */}
            {t(p.ariaKey)}
          </RNText>
        </GPressable>
      ))}
    </View>
  );
}

/** One legend chip (user-feedback round, replacing the 2×2 KPI cards):
 *  a 12×12 coloured square + the metric's short name. The square's
 *  colour IS the colour the metric's line is drawn in (the chip is the
 *  legend). MULTI-select: the chip toggles its metric on/off — the
 *  selected state is the metric-coloured border + the brighter label.
 *  Press-scale 0.97 spring (the reference's KPI-card constant). */
function LegendChip({
  meta,
  color,
  selected,
  onToggle,
  pal,
}: {
  meta: MetricMeta;
  color: string;
  selected: boolean;
  onToggle: () => void;
  pal: Palette;
}) {
  const { t } = useLocale();
  const scale = useSharedValue(1);
  const scaleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <GPressable
      accessibilityLabel={t(meta.shortKey)}
      accessibilityState={{ selected }}
      onPress={onToggle}
      onPressIn={() => {
        scale.value = withSpring(0.97, { damping: 15, stiffness: 300 });
      }}
      onPressOut={() => {
        scale.value = withSpring(1, { damping: 15, stiffness: 300 });
      }}
      style={{ flex: 1 }}
    >
      <Animated.View
        style={[
          {
            height: 44,
            borderRadius: 14,
            paddingHorizontal: 8,
            borderWidth: 1.5,
            flexDirection: "row",
            alignItems: "center",
            justifyContent: "center",
            gap: 6,
            backgroundColor: pal.card,
            borderColor: selected ? color : "transparent",
          },
          !pal.dark &&
            selected && {
              shadowColor: color,
              shadowOpacity: 0.2,
              shadowRadius: 6,
              shadowOffset: { width: 0, height: 2 },
              elevation: 2,
            },
          scaleStyle,
        ]}
      >
        <View
          style={{
            width: 12,
            height: 12,
            borderRadius: 3,
            backgroundColor: color,
          }}
        />
        <RNText
          numberOfLines={1}
          style={{
            fontSize: 13,
            fontWeight: selected ? "700" : "600",
            color: selected ? pal.fg : pal.muted,
          }}
        >
          {t(meta.shortKey)}
        </RNText>
      </Animated.View>
    </GPressable>
  );
}

// ─── Stage 0026 — the real period summary (replaces the demo section) ─────

/** The "numeric" keyboard shows "," as the decimal key on RU-locale
 *  devices (the «Мои продукты» idiom). */
function parseNum(s: string): number | null {
  const v = Number.parseFloat(s.trim().replace(",", "."));
  return Number.isFinite(v) && v >= 0 ? v : null;
}

/** The «в норме» / «выше нормы» pill of a BP / pulse row. */
function StatusChip({ ok, pal }: { ok: boolean; pal: Palette }) {
  const { t } = useLocale();
  return (
    <View
      style={{
        paddingHorizontal: 8,
        paddingVertical: 3,
        borderRadius: 999,
        backgroundColor: ok ? pal.emeraldTint : pal.roseTint,
      }}
    >
      <RNText
        style={{
          fontSize: 11,
          fontWeight: "700",
          color: ok ? pal.emerald : pal.rose,
        }}
      >
        {t(ok ? "charts_sum_in_norm" : "charts_sum_above_norm")}
      </RNText>
    </View>
  );
}

type GoalEditKind = "weight" | "bp" | "pulse";

/**
 * The inline goal-edit form (the row expands into it, the «Мои
 * продукты» row-expand idiom, compressed to one/two numeric fields +
 * «Сохранить»/«Отмена»). An EMPTY weight field means "clear the goal"
 * (saves NULL); the limit fields must always carry a valid number.
 */
function GoalEditForm({
  kind,
  initialWeight,
  initialSys,
  initialDia,
  initialPulse,
  onSave,
  onCancel,
  pal,
}: {
  kind: GoalEditKind;
  initialWeight: number | null;
  initialSys: number;
  initialDia: number;
  initialPulse: number;
  onSave: (input: GoalsSaveInput) => void;
  onCancel: () => void;
  pal: Palette;
}) {
  const { t } = useLocale();
  const [wStr, setWStr] = useState(
    initialWeight != null ? String(initialWeight).replace(".", ",") : "",
  );
  const [sysStr, setSysStr] = useState(String(initialSys));
  const [diaStr, setDiaStr] = useState(String(initialDia));
  const [pulseStr, setPulseStr] = useState(String(initialPulse));

  const inputStyle = {
    backgroundColor: pal.track,
    borderWidth: 1,
    borderColor: pal.faint,
  } as const;

  const labelStyle = {
    color: pal.muted,
    fontSize: 11,
    fontWeight: "700" as const,
    textTransform: "uppercase" as const,
    letterSpacing: 0.6,
  };

  const save = () => {
    if (kind === "weight") {
      const raw = wStr.trim();
      if (raw !== "" && parseNum(raw) == null) return;
      onSave({ targetWeightKg: raw === "" ? null : (parseNum(raw) ?? null) });
    } else if (kind === "bp") {
      const sys = parseNum(sysStr);
      const dia = parseNum(diaStr);
      if (sys == null || dia == null) return;
      onSave({ bpSysMax: Math.round(sys), bpDiaMax: Math.round(dia) });
    } else {
      const p = parseNum(pulseStr);
      if (p == null) return;
      onSave({ pulseMax: Math.round(p) });
    }
  };

  return (
    <View style={{ paddingTop: 4, paddingBottom: 4 }}>
      {kind === "weight" && (
        <>
          <RNText style={labelStyle}>{t("charts_sum_edit_weight")}</RNText>
          <View style={{ marginTop: 6 }}>
            <GInput style={inputStyle}>
              <GInputField
                placeholder={t("charts_sum_edit_weight")}
                placeholderTextColor={pal.faint}
                keyboardType="numeric"
                style={{ color: pal.fg }}
                value={wStr}
                onChangeText={setWStr}
              />
            </GInput>
          </View>
        </>
      )}
      {kind === "bp" && (
        <View style={{ flexDirection: "row", gap: 8 }}>
          <View style={{ flex: 1 }}>
            <RNText style={labelStyle}>{t("charts_sum_edit_sys")}</RNText>
            <View style={{ marginTop: 6 }}>
              <GInput style={inputStyle}>
                <GInputField
                  keyboardType="numeric"
                  style={{ color: pal.fg }}
                  value={sysStr}
                  onChangeText={setSysStr}
                />
              </GInput>
            </View>
          </View>
          <View style={{ flex: 1 }}>
            <RNText style={labelStyle}>{t("charts_sum_edit_dia")}</RNText>
            <View style={{ marginTop: 6 }}>
              <GInput style={inputStyle}>
                <GInputField
                  keyboardType="numeric"
                  style={{ color: pal.fg }}
                  value={diaStr}
                  onChangeText={setDiaStr}
                />
              </GInput>
            </View>
          </View>
        </View>
      )}
      {kind === "pulse" && (
        <>
          <RNText style={labelStyle}>{t("charts_sum_edit_pulse")}</RNText>
          <View style={{ marginTop: 6 }}>
            <GInput style={inputStyle}>
              <GInputField
                placeholder={t("charts_sum_edit_pulse")}
                placeholderTextColor={pal.faint}
                keyboardType="numeric"
                style={{ color: pal.fg }}
                value={pulseStr}
                onChangeText={setPulseStr}
              />
            </GInput>
          </View>
        </>
      )}
      <View
        style={{
          flexDirection: "row",
          gap: 10,
          marginTop: 14,
        }}
      >
        <GButton
          size="md"
          onPress={onCancel}
          accessibilityLabel={t("cancel")}
          className="flex-1"
          style={{ backgroundColor: pal.track }}
        >
          <GButtonText style={{ color: pal.fg, fontWeight: "700" }}>
            {t("cancel")}
          </GButtonText>
        </GButton>
        <GButton
          size="md"
          onPress={save}
          accessibilityLabel={t("save")}
          className="flex-1"
          style={{ backgroundColor: pal.accent }}
        >
          <GButtonText style={{ color: "#FFFFFF", fontWeight: "700" }}>
            {t("save")}
          </GButtonText>
        </GButton>
      </View>
    </View>
  );
}

/**
 * One metric's icon chip (the demo section's 42 dp tinted square —
 * same geometry, now tinted with the metric's own line colour).
 */
function MetricIconChip({
  icon: Icon,
  tint,
  pal,
}: {
  icon: LucideIcon;
  tint: string;
  pal: Palette;
}) {
  return (
    <View
      style={{
        width: 42,
        height: 42,
        borderRadius: 13,
        alignItems: "center",
        justifyContent: "center",
        backgroundColor: `${tint}22`,
      }}
    >
      <Icon size={20} color={tint} />
    </View>
  );
}

/**
 * The "Сводка за период" card (stage 0026): three metric rows —
 * weight (first → last + Δ + goal line), BP (mean + peak + norm +
 * status), pulse (mean + peak + norm + status). The goal / norm line
 * of every row is tappable → the row expands into GoalEditForm.
 *
 * All numbers come from the SAME `ChartsData` the chart draws (the
 * period's points) — no extra queries.
 */
function SummaryCard({
  data,
  period,
  goals,
  editing,
  onEdit,
  onCancelEdit,
  onSaveGoals,
  pal,
  fmt,
}: {
  data: ChartsData;
  period: PeriodKey;
  goals: GoalsRow;
  editing: GoalEditKind | null;
  onEdit: (kind: GoalEditKind) => void;
  onCancelEdit: () => void;
  onSaveGoals: (input: GoalsSaveInput) => void;
  pal: Palette;
  fmt: Fmt;
}) {
  const { t } = useLocale();
  const series = data.periods[period];

  const wPts = series.weight.points;
  const wFirst = wPts.length ? wPts[0].value : null;
  const wLast = wPts.length ? wPts[wPts.length - 1].value : null;
  const wDelta =
    wFirst != null && wLast != null && wPts.length > 1 ? wLast - wFirst : null;

  const mean = (pts: { value: number }[]) =>
    pts.length ? pts.reduce((s, p) => s + p.value, 0) / pts.length : null;
  const peak = (pts: { value: number }[]) =>
    pts.length ? Math.max(...pts.map((p) => p.value)) : null;

  const avgSys = mean(series.systolic.points);
  const avgDia = mean(series.diastolic.points);
  const peakSys = peak(series.systolic.points);
  const peakDia = peak(series.diastolic.points);
  const avgPulse = mean(series.pulse.points);
  const peakPulse = peak(series.pulse.points);

  // The status chip compares the period MEAN against the user's limits
  // (a single spike doesn't colour the whole period — the peak stays
  // visible in the numbers).
  const bpHasData = avgSys != null && avgDia != null;
  const bpAbove =
    bpHasData && (avgSys > goals.bpSysMax || avgDia > goals.bpDiaMax);
  const pulseHasData = avgPulse != null;
  const pulseAbove = pulseHasData && avgPulse > goals.pulseMax;

  const weightColor = metricColor("weight", pal);
  const sysColor = metricColor("systolic", pal);
  const pulseColor = metricColor("pulse", pal);

  const rowStyle = {
    paddingTop: 13,
    paddingBottom: 13,
    borderBottomWidth: 1,
    borderBottomColor: pal.gridLine,
  } as const;

  return (
    <Animated.View
      entering={FadeInDown.delay(350).duration(420)}
      style={{
        marginTop: 12,
        borderRadius: 24,
        paddingHorizontal: 18,
        paddingTop: 16,
        paddingBottom: 2,
        backgroundColor: pal.card,
      }}
    >
      <RNText
        style={{
          fontSize: 17,
          fontWeight: "700",
          letterSpacing: -0.3,
          color: pal.fg,
        }}
      >
        {t("charts_summary_title")}
      </RNText>

      {/* ── Weight ─────────────────────────────────────────────────── */}
      <View style={rowStyle}>
        {editing === "weight" ? (
          <GoalEditForm
            kind="weight"
            initialWeight={goals.targetWeightKg}
            initialSys={goals.bpSysMax}
            initialDia={goals.bpDiaMax}
            initialPulse={goals.pulseMax}
            onSave={onSaveGoals}
            onCancel={onCancelEdit}
            pal={pal}
          />
        ) : (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <MetricIconChip icon={Weight} tint={weightColor} pal={pal} />
            <View style={{ flex: 1 }}>
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <RNText style={{ fontSize: 15, fontWeight: "600", color: pal.fg }}>
                  {t("charts_weight_s")}
                </RNText>
                <View
                  style={{
                    flexDirection: "row",
                    alignItems: "center",
                    gap: 6,
                  }}
                >
                  <RNText
                    style={{
                      fontSize: 15,
                      fontWeight: "700",
                      color: wLast != null ? pal.fg : pal.muted,
                      ...TAB_NUM,
                    }}
                  >
                    {wFirst != null && wLast != null && wPts.length > 1
                      ? `${fmt.num(wFirst, 1)} → ${fmt.num(wLast, 1)}`
                      : wLast != null
                        ? fmt.num(wLast, 1)
                        : "—"}
                  </RNText>
                  {wDelta != null && (
                    <View
                      style={{
                        paddingHorizontal: 7,
                        paddingVertical: 2.5,
                        borderRadius: 999,
                        backgroundColor:
                          wDelta < 0 ? pal.emeraldTint : pal.roseTint,
                      }}
                    >
                      <RNText
                        style={{
                          fontSize: 11.5,
                          fontWeight: "700",
                          color: wDelta < 0 ? pal.emerald : pal.rose,
                          ...TAB_NUM,
                        }}
                      >
                        {fmt.signed1(wDelta)} {t("health_kg")}
                      </RNText>
                    </View>
                  )}
                </View>
              </View>
              <GPressable
                onPress={() => onEdit("weight")}
                accessibilityLabel={t("charts_sum_edit_weight_a11y")}
                hitSlop={8}
                style={{
                  marginTop: 3,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 5,
                }}
              >
                <RNText
                  numberOfLines={2}
                  style={{ fontSize: 12.5, color: pal.muted, ...TAB_NUM }}
                >
                  {goals.targetWeightKg == null
                    ? t("charts_sum_goal_unset")
                    : wLast != null && wLast <= goals.targetWeightKg
                      ? t("charts_sum_goal_reached")
                      : `${t("charts_sum_goal")}: ${fmt.num(goals.targetWeightKg, 1)} ${t("health_kg")}` +
                        (wLast != null
                          ? ` · ${t("charts_sum_to_goal")} ${fmt.num(wLast - goals.targetWeightKg, 1)} ${t("health_kg")}`
                          : "")}
                </RNText>
                {/* the edit affordance: the line is tappable */}
                <Pencil size={13} color={pal.muted} strokeWidth={2.2} />
              </GPressable>
            </View>
          </View>
        )}
      </View>

      {/* ── Blood pressure ─────────────────────────────────────────── */}
      <View style={rowStyle}>
        {editing === "bp" ? (
          <GoalEditForm
            kind="bp"
            initialWeight={goals.targetWeightKg}
            initialSys={goals.bpSysMax}
            initialDia={goals.bpDiaMax}
            initialPulse={goals.pulseMax}
            onSave={onSaveGoals}
            onCancel={onCancelEdit}
            pal={pal}
          />
        ) : (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <MetricIconChip icon={HeartPulse} tint={sysColor} pal={pal} />
            <View style={{ flex: 1 }}>
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <RNText style={{ fontSize: 15, fontWeight: "600", color: pal.fg }}>
                  {t("charts_sum_bp")}
                </RNText>
                {bpHasData && <StatusChip ok={!bpAbove} pal={pal} />}
              </View>
              <GPressable
                onPress={() => onEdit("bp")}
                accessibilityLabel={t("charts_sum_edit_bp_a11y")}
                hitSlop={8}
                style={{
                  marginTop: 3,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 4,
                }}
              >
                {bpHasData ? (
                  <RNText
                    style={{ fontSize: 12.5, color: pal.muted, ...TAB_NUM }}
                  >
                    {t("charts_sum_avg")} {Math.round(avgSys)}/{Math.round(avgDia)}
                    {peakSys != null && peakDia != null
                      ? ` · ${t("charts_sum_peak")} ${peakSys}/${peakDia}`
                      : ""}
                    {" · "}
                  </RNText>
                ) : null}
                <RNText
                  style={{ fontSize: 12.5, color: pal.muted, ...TAB_NUM }}
                >
                  {t("charts_sum_norm")}: ≤{goals.bpSysMax} / ≤{goals.bpDiaMax}
                </RNText>
                {/* the edit affordance: the line is tappable */}
                <Pencil size={13} color={pal.muted} strokeWidth={2.2} />
              </GPressable>
            </View>
          </View>
        )}
      </View>

      {/* ── Pulse ──────────────────────────────────────────────────── */}
      <View style={{ ...rowStyle, borderBottomWidth: 0 }}>
        {editing === "pulse" ? (
          <GoalEditForm
            kind="pulse"
            initialWeight={goals.targetWeightKg}
            initialSys={goals.bpSysMax}
            initialDia={goals.bpDiaMax}
            initialPulse={goals.pulseMax}
            onSave={onSaveGoals}
            onCancel={onCancelEdit}
            pal={pal}
          />
        ) : (
          <View style={{ flexDirection: "row", alignItems: "center", gap: 12 }}>
            <MetricIconChip icon={Gauge} tint={pulseColor} pal={pal} />
            <View style={{ flex: 1 }}>
              <View
                style={{
                  flexDirection: "row",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 8,
                }}
              >
                <RNText style={{ fontSize: 15, fontWeight: "600", color: pal.fg }}>
                  {t("charts_pulse_s")}
                </RNText>
                {pulseHasData && <StatusChip ok={!pulseAbove} pal={pal} />}
              </View>
              <GPressable
                onPress={() => onEdit("pulse")}
                accessibilityLabel={t("charts_sum_edit_pulse_a11y")}
                hitSlop={8}
                style={{
                  marginTop: 3,
                  flexDirection: "row",
                  alignItems: "center",
                  gap: 4,
                }}
              >
                {pulseHasData ? (
                  <RNText
                    style={{ fontSize: 12.5, color: pal.muted, ...TAB_NUM }}
                  >
                    {t("charts_sum_avg")} {Math.round(avgPulse)}
                    {peakPulse != null
                      ? ` · ${t("charts_sum_peak")} ${peakPulse}`
                      : ""}
                    {" · "}
                  </RNText>
                ) : null}
                <RNText
                  style={{ fontSize: 12.5, color: pal.muted, ...TAB_NUM }}
                >
                  {t("charts_sum_norm")}: ≤{goals.pulseMax}
                </RNText>
                {/* the edit affordance: the line is tappable */}
                <Pencil size={13} color={pal.muted} strokeWidth={2.2} />
              </GPressable>
            </View>
          </View>
        )}
      </View>
    </Animated.View>
  );
}

// ─── Screen ─────────────────────────────────────────────────────────────────

export default function HealthAnalytics({ data, goals, on }: Props) {
  const { t } = useLocale();
  const pal = usePalette();
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();
  const fmt = useFmt();
  const toast = useGToast();

  const d = data ?? SAMPLE_CHARTS;
  const [period, setPeriod] = useState<PeriodKey>("7D");
  // user-feedback round: MULTI-select (0…4 metrics), not one metric
  const [selected, setSelected] = useState<MetricKey[]>(["weight"]);
  const [scrub, setScrub] = useState<number | null>(null);
  // Stage 0026: which goal's inline edit form is expanded (null = none).
  const [editingGoal, setEditingGoal] = useState<GoalEditKind | null>(null);

  // The user's goals row — null = never saved → the schema defaults.
  const g = goals ?? GOALS_DEFAULTS;

  const handleSaveGoals = (input: GoalsSaveInput) => {
    on?.onSaveGoals?.(input);
    setEditingGoal(null);
    toast.show({
      placement: "top",
      duration: 2600,
      render: () => (
        <GToast
          style={{
            backgroundColor: pal.card,
            borderWidth: 1,
            borderColor: pal.faint,
            marginTop: insets.top + 4,
          }}
        >
          <GToastTitle style={{ color: pal.fg }}>{t("health_toast_saved")}</GToastTitle>
        </GToast>
      ),
    });
  };

  // The series drawn on the shared DATE axis — METRICS order (weight,
  // systolic, diastolic, pulse) filtered by the selected set.
  const seriesList = useMemo(
    () =>
      METRICS.filter((m) => selected.includes(m.key)).map((m) => ({
        meta: m,
        color: metricColor(m.key, pal),
        points: d.periods[period][m.key].points,
      })),
    [selected, period, d, pal],
  );

  // The reference's chart width: screen − content padding (20×2) − card
  // padding (18×2).
  const chartW = Math.max(200, Math.round(winW - 40 - 36));

  const onPeriodChange = (k: PeriodKey) => {
    setScrub(null);
    setPeriod(k);
  };
  const onToggleMetric = (k: MetricKey) => {
    setScrub(null);
    setSelected((cur) =>
      cur.includes(k) ? cur.filter((x) => x !== k) : [...cur, k],
    );
  };

  const hasData = seriesList.some((s) => s.points.length > 0);

  return (
    <View style={{ flex: 1, backgroundColor: pal.pageBg }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        // the reference disables page scrolling while a chart point is
        // being inspected (the drag is the chart's)
        scrollEnabled={scrub === null}
        contentContainerStyle={{
          paddingHorizontal: 20,
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 28,
        }}
      >
        {/* header row (user-feedback round): back arrow + title. The
            reference's store row simplified per the user: no eyebrow,
            the logo chip became the back button, the "N сегодня" badge
            and the bell are gone. */}
        <Animated.View
          entering={FadeInDown.duration(420)}
          style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
        >
          <GPressable
            accessibilityLabel={t("charts_back")}
            onPress={() => on?.onBack?.()}
            style={{
              width: 44,
              height: 44,
              borderRadius: 14,
              alignItems: "center",
              justifyContent: "center",
              backgroundColor: pal.card,
            }}
          >
            <ArrowLeft size={20} color={pal.fg} strokeWidth={2.2} />
          </GPressable>
          <RNText
            style={{
              fontSize: 19,
              fontWeight: "700",
              letterSpacing: -0.4,
              color: pal.fg,
            }}
          >
            {t("charts_title")}
          </RNText>
        </Animated.View>

        {/* period switcher */}
        <Animated.View
          entering={FadeInDown.delay(70).duration(420)}
          style={{ marginTop: 20 }}
        >
          <PeriodTabs value={period} onChange={onPeriodChange} pal={pal} />
        </Animated.View>

        {/* chart card — user-feedback round: the headline number, the
            delta badge and the sub-line are GONE; the card is the chart
            itself and the numbers live on the chart (value labels at
            the points + the multi-line tooltip while dragging). */}
        <Animated.View
          entering={FadeInDown.delay(140).duration(420)}
          style={{
            marginTop: 14,
            borderRadius: 24,
            padding: 18,
            backgroundColor: pal.card,
          }}
        >
          {hasData ? (
            <HealthChart
              id={`${period}-${selected.join(".")}`}
              seriesList={seriesList}
              width={chartW}
              active={scrub}
              onScrub={setScrub}
              pal={pal}
              fmt={fmt}
            />
          ) : (
            <View
              style={{
                height: CHART_H,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <RNText style={{ fontSize: 13, color: pal.muted }}>
                {seriesList.length === 0
                  ? t("charts_select_metric")
                  : t("charts_no_data")}
              </RNText>
            </View>
          )}
        </Animated.View>

        {/* legend chips — a single row of four (user-feedback round,
            replacing the 2×2 KPI cards): the square is exactly the
            colour the metric's line is drawn in; MULTI-select. */}
        <Animated.View
          entering={FadeInDown.delay(210).duration(420)}
          style={{ marginTop: 12, flexDirection: "row", gap: 10 }}
        >
          {METRICS.map((m) => (
            <LegendChip
              key={m.key}
              meta={m}
              color={metricColor(m.key, pal)}
              selected={selected.includes(m.key)}
              onToggle={() => onToggleMetric(m.key)}
              pal={pal}
            />
          ))}
        </Animated.View>

        {/* stage 0026: the REAL period summary (replaces the reference's
            demo "Top products" section) — weight / BP / pulse rows +
            the editable goal / norm lines. */}
        <SummaryCard
          data={d}
          period={period}
          goals={g}
          editing={editingGoal}
          onEdit={(kind) => setEditingGoal(kind)}
          onCancelEdit={() => setEditingGoal(null)}
          onSaveGoals={handleSaveGoals}
          pal={pal}
          fmt={fmt}
        />
      </ScrollView>
    </View>
  );
}
