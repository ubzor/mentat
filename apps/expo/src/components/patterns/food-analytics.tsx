/**
 * Stage 0024 — "Food charts" pattern: the Food tab's analytics page,
 * opened from the ChartLine button in the Food page header (left of the
 * book button).
 *
 * "Аналогично здоровью" (the stage-0017 Health charts page) in structure
 * and interaction language:
 *  - header: back arrow chip + title (the Health charts idiom);
 *  - the same spring 7D/30D/90D segmented control (`PeriodTabs` —
 *    duplicated here per the self-contained-patterns repo convention);
 *  - hand-drawn react-native-svg charts (NO chart library, like
 *    stage 0017): smooth cubic line + vertical-gradient area fill,
 *    adaptive value labels, drag-to-inspect tooltip, reveal-clip
 *    animation (850 ms), pulsing end-point markers (1600 ms loop);
 *  - olive palette = the Food tab's identity (the same values
 *    nutrition-log.tsx / food-library.tsx ship).
 *
 * Two charts, both ONE POINT PER DAY (the day's totals from
 * `food_entries`; days without entries are OMITTED from the axis entirely —
 * the stage-0017 Health-charts convention):
 *  1. kcal/day line + a DASHED horizontal target line at GOAL_KCAL
 *     (2100 kcal for now — a fixed constant; the user's plan is a
 *     dynamically settable target later, stage+);
 *  2. protein/fat/carbs lines/day in the Food page's macro
 *     bar colours (protein pink / fat blue / carbs amber) + 3 DASHED
 *     goal lines at GOALS (120 / 70 / 230 g), each dashed in its line's
 *     colour.
 *
 * The chart cards carry NO title/sub-line (stage-0025 user revision —
 * "repeat the Health charts"): below EACH chart sits a row of legend
 * chips (the stage-0017 LegendChip design, duplicated here): a coloured
 * square that IS the line's colour + the series' name, MULTI-select —
 * tapping a chip toggles that series (or, for the "targets" chip, all
 * dashed goal lines) on/off. The kcal chart's chips: "Съеденные калории"
 * (the olive line) + "Целевой показатель" (the dashed red target line);
 * the macros chart's chips: "Белки" / "Жиры" / "Углеводы" +
 * "Целевые показатели". Point value labels + the dashed lines' value
 * labels ("2100" / "120" / "70" / "230") stay on the chart — the numbers
 * live in place, same as the Health chart.
 *
 * GOAL_KCAL / GOALS are imported from nutrition-log.tsx — the single
 * source of truth for the app's nutrition goals (the same constants
 * the Food page's calorie ring + macro bars render against).
 *
 * Data contract: the screen passes `FoodChartsData` mapped from local
 * `food_entries` rows by the exported `rowsToFoodCharts(rows, now)`.
 * Read-only — no write actions.
 */
import { GPressable } from "@/components/ui/gluestack";
import { useLocale } from "@/i18n";
import { localIso } from "@/lib/use-today";
import { useAppScheme } from "@/store/theme";
import type { FoodEntry } from "@mentat/db";
import { GOALS, GOAL_KCAL } from "./nutrition-log";
import { useEffect, useMemo, useState } from "react";
import {
  ScrollView,
  Text as RNText,
  View,
  useWindowDimensions,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowLeft } from "lucide-react-native";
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

// ─── Palette (the Food tab's olive identity — nutrition-log's values) ──────

function usePalette() {
  const dark = useAppScheme() === "dark";
  return {
    dark,
    pageBg: dark ? "#090A08" : "#F3F4F1",
    card: dark ? "#141511" : "#FFFFFF",
    nested: dark ? "#23261F" : "#E6E9E2",
    hairline: dark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.06)",
    track: dark ? "#2A2D25" : "#E6E9E2",
    strong: dark ? "#F2F4EE" : "#141710",
    muted: dark ? "#969A8E" : "#6B6F65",
    faint: dark ? "#55555B" : "#B4B4BC",
    /** the three grid lines */
    gridLine: dark ? "rgba(255,255,255,0.06)" : "rgba(0,0,0,0.05)",
    /** the kcal line (the tab's brand olive) */
    brand: dark ? "#9CC25A" : "#6A8D2F",
    protein: dark ? "#F07C96" : "#DD5C7A",
    carbs: dark ? "#F0BE45" : "#DDA41E",
    fat: dark ? "#6CA6F6" : "#4A8BE6",
    danger: dark ? "#FF6369" : "#E5484D",
  };
}
type Palette = ReturnType<typeof usePalette>;

// ─── Types & contract ───────────────────────────────────────────────────────

export type PeriodKey = "7D" | "30D" | "90D";

/** Totals of a day that has logged entries. */
export interface FoodDayPoint {
  /** local calendar day "YYYY-MM-DD" */
  date: string;
  /** total kcal logged that day */
  kcal: number;
  /** total protein, grams */
  p: number;
  /** total fat, grams */
  f: number;
  /** total carbs, grams */
  c: number;
}

/** One period window: the days with entries (one x-slot each) + their totals. */
export interface FoodPeriodData {
  /** the window's days THAT HAVE entries, oldest → newest ("YYYY-MM-DD") —
   *  each is one x-slot. Days without entries are omitted entirely, so the
   *  slots span the full plot width edge-to-edge over the available dates
   *  (the stage-0017 health-charts convention — stage-0024 user revision:
   *  a 30D window with 5 logged days draws those 5 days across the whole
   *  chart, not a 5-point sliver in the right corner). */
  days: string[];
  /** totals of those days (1:1 with `days`) */
  points: FoodDayPoint[];
}

export interface FoodChartsData {
  periods: Record<PeriodKey, FoodPeriodData>;
}

/** The screen's callbacks (the app's Actions convention). */
export type Actions = {
  /** header back button — pops back to the Food page */
  onBack?: () => void;
};

type Props = { data: FoodChartsData; on?: Actions };

// ─── Constants ──────────────────────────────────────────────────────────────

const PERIODS: { key: PeriodKey; days: number; ariaKey: string }[] = [
  { key: "7D", days: 7, ariaKey: "charts_period_7d" },
  { key: "30D", days: 30, ariaKey: "charts_period_30d" },
  { key: "90D", days: 90, ariaKey: "charts_period_90d" },
];

// Chart geometry — the stage-0017 reference's exact numbers.
const CHART_H = 168;
const CHART_TOP = 26; // y of the plot area's top edge
const CHART_PLOT = 132; // plot height (26 … 158)
const CHART_SIDE = 8; // left/right x margin

/** label every point when the chart has at most this many (else: last
 *  point per series only — the reference's adaptive density) */
const LABEL_ALL_MAX = 12;

const TAB_NUM = { fontVariant: ["tabular-nums"] } as const;

// ─── Data mapping ───────────────────────────────────────────────────────────

/**
 * Maps local `food_entries` rows into the screen data. The rows are summed
 * per LOCAL calendar day (from `eatenAt`) once; each window (the last
 * `days` days ending at `now`) then keeps ONLY the days that have entries —
 * those days become the x-slots, so the axis spans them edge-to-edge
 * across the full plot width (the stage-0017 health-charts convention —
 * stage-0024 user revision: a 30D window with 5 logged days draws those 5
 * days across the whole chart, not a sliver in the right corner with 85%
 * of the axis empty).
 */
export function rowsToFoodCharts(
  rows: FoodEntry[],
  now: Date = new Date(),
): FoodChartsData {
  const sums = new Map<
    string,
    { kcal: number; p: number; f: number; c: number }
  >();
  for (const r of rows) {
    const d = new Date(r.eatenAt);
    if (Number.isNaN(d.getTime())) continue;
    const iso = localIso(d);
    const s = sums.get(iso) ?? { kcal: 0, p: 0, f: 0, c: 0 };
    s.kcal += r.kcal;
    s.p += r.protein ?? 0;
    s.f += r.fat ?? 0;
    s.c += r.carbs ?? 0;
    sums.set(iso, s);
  }

  const collect = (windowDays: number): FoodPeriodData => {
    const points: FoodDayPoint[] = [];
    for (let i = windowDays - 1; i >= 0; i--) {
      const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
      const iso = localIso(d);
      const s = sums.get(iso);
      if (s) points.push({ date: iso, kcal: s.kcal, p: s.p, f: s.f, c: s.c });
    }
    return { days: points.map((p) => p.date), points };
  };

  return {
    periods: {
      "7D": collect(7),
      "30D": collect(30),
      "90D": collect(90),
    },
  };
}

// ─── Formatting (same convention as health-analytics) ───────────────────────

function useFmt() {
  const { locale } = useLocale();
  const tag = locale === "ru" ? "ru-RU" : "en-US";
  return useMemo(
    () => ({
      /** "5 дек" / "Dec 5" — axis ticks, the tooltip. */
      shortDate: (iso: string) => {
        const [y, m, dd] = iso.split("-").map(Number);
        return new Date(y, m - 1, dd).toLocaleDateString(tag, {
          month: "short",
          day: "numeric",
        });
      },
      num: (n: number, decimals: number) =>
        n.toLocaleString(tag, { maximumFractionDigits: decimals }),
    }),
    [tag],
  );
}
type Fmt = ReturnType<typeof useFmt>;

// ─── Chart geometry helpers ─────────────────────────────────────────────────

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

// ─── Series / reference-line definitions ────────────────────────────────────

interface FoodSeriesDef {
  /** unique key (gradient id, tooltip row key) */
  key: string;
  /** the line's colour */
  color: string;
  /** one value per day slot (a slot = a day WITH entries, so values are
      never null in practice; the null type is kept defensively) */
  values: (number | null)[];
  /** value-label decimals */
  decimals: number;
  /** tooltip row unit ("ккал" / "г") */
  unit: string;
  /** tooltip row prefix ("Белки"); absent = value + unit only */
  tipPrefix?: string;
}

/** A dashed horizontal reference line (the kcal limit / macro goals). */
interface RefLineDef {
  /** the line's y value */
  value: number;
  color: string;
  /** the number printed at the line's right edge */
  label: string;
  opacity?: number;
}

// ─── The chart ──────────────────────────────────────────────────────────────

function FoodChart({
  id,
  days,
  series,
  refLines,
  areaOpacity,
  width,
  active,
  onScrub,
  pal,
  fmt,
}: {
  /** identity change replays the reveal */
  id: string;
  /** the window's days THAT HAVE entries, oldest → newest — one x-slot
      each; the slots span the full plot width edge-to-edge over them
      (the stage-0017 health-charts convention) */
  days: string[];
  series: FoodSeriesDef[];
  refLines: RefLineDef[];
  /** gradient area opacity under the lines (0.3 single / ~0.14 multi) */
  areaOpacity: number;
  width: number;
  /** the scrubbed day-slot index, or null when idle */
  active: number | null;
  onScrub: (slotIndex: number | null) => void;
  pal: Palette;
  fmt: Fmt;
}) {
  const geo = useMemo(() => {
    const n = days.length;
    const spanW = width - 2 * CHART_SIDE;
    // day slots span the FULL plot width edge-to-edge (the reference's
    // geometry): first day at x = 8, last day at x = width−8
    const xOf = (i: number): number =>
      n <= 1 ? width / 2 : +(CHART_SIDE + spanW * (i / (n - 1))).toFixed(1);

    // 0-based axis (food totals never go negative); the range ALWAYS
    // includes the dashed limit/goal lines; 12% headroom (reference).
    const dataVals = series.flatMap((s) =>
      s.values.filter((v): v is number => v != null),
    );
    const dataMax = dataVals.length ? Math.max(...dataVals) : 0;
    const refMax = refLines.length
      ? Math.max(...refLines.map((r) => r.value))
      : 0;
    const yMax = Math.max(dataMax, refMax, 1) * 1.12;
    const yOf = (v: number): number =>
      +(CHART_TOP + CHART_PLOT * (1 - v / yMax)).toFixed(1);

    const plotted = series.map((s) => ({
      ...s,
      pts: s.values.flatMap((v, i) =>
        v == null ? [] : [{ x: xOf(i), y: yOf(v), value: v, day: i }],
      ),
    }));

    // value labels — adaptive density + the reference's collision pass
    const totalPoints = plotted.reduce((acc, s) => acc + s.pts.length, 0);
    const labelEvery = totalPoints <= LABEL_ALL_MAX;
    const labels: { x: number; y: number; text: string; color: string }[] = [];
    for (const s of plotted) {
      const idxs =
        labelEvery || s.pts.length === 0
          ? s.pts.map((_, i) => i)
          : [s.pts.length - 1];
      for (const i of idxs) {
        const p = s.pts[i];
        labels.push({
          x: p.x,
          y: p.y - 10,
          text: fmt.num(p.value, s.decimals),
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

    return { xOf, yOf, plotted, labels };
  }, [days, series, refLines, width, fmt]);

  const { xOf, yOf, plotted, labels } = geo;

  // Reveal clip: width 0 → full over 850 ms whenever the series identity
  // (period) changes.
  const reveal = useSharedValue(0);
  useEffect(() => {
    reveal.value = 0;
    reveal.value = withTiming(1, {
      duration: 850,
      easing: Easing.out(Easing.cubic),
    });
  }, [id, reveal]);
  const clipStyle = useAnimatedStyle(() => ({ width: reveal.value * width }));

  // The end-point halo pulse (the reference's loop: 1600 ms out-quad).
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

  const scrubTo = (x: number) => {
    if (days.length === 0) return;
    let best = 0;
    let bestD = Infinity;
    for (let i = 0; i < days.length; i++) {
      const d = Math.abs(x - xOf(i));
      if (d < bestD) {
        bestD = d;
        best = i;
      }
    }
    onScrub(best);
  };

  // the tooltip's rows for the scrubbed slot: every series with a value
  // on that day (a day without entries → no tooltip card, cursor only)
  const tooltipRows: { key: string; color: string; text: string }[] = [];
  if (active != null) {
    for (const s of series) {
      const v = s.values[active];
      if (v == null) continue;
      const num = fmt.num(v, s.decimals);
      tooltipRows.push({
        key: s.key,
        color: s.color,
        text: s.tipPrefix
          ? `${s.tipPrefix}: ${num} ${s.unit}`
          : `${num} ${s.unit}`,
      });
    }
  }

  // Axis ticks: every day slot when ≤ 7 days, else the reference's 4
  // positions.
  const tickSlots =
    days.length <= 7
      ? days.map((_, i) => i)
      : [
          0,
          Math.round((days.length - 1) / 3),
          Math.round((2 * (days.length - 1)) / 3),
          days.length - 1,
        ];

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
        <Animated.View
          style={[{ height: CHART_H, overflow: "hidden" }, clipStyle]}
        >
          <Svg width={width} height={CHART_H}>
            <Defs>
              {plotted.map((s) => (
                <LinearGradient
                  key={s.key}
                  id={`fa-area-${s.key}`}
                  x1="0"
                  y1="0"
                  x2="0"
                  y2="1"
                >
                  <Stop offset="0" stopColor={s.color} stopOpacity={areaOpacity} />
                  <Stop offset="1" stopColor={s.color} stopOpacity={0} />
                </LinearGradient>
              ))}
            </Defs>

            {/* dashed reference lines (the kcal limit / macro goals) —
                drawn inside the reveal clip so they wipe in with the
                data */}
            {refLines.map((r) => {
              const y = yOf(r.value);
              const op = r.opacity ?? 0.8;
              return [
                <Path
                  key={`${r.label}-line`}
                  d={`M${CHART_SIDE},${y} L${width - CHART_SIDE},${y}`}
                  stroke={r.color}
                  strokeWidth={1.5}
                  strokeDasharray="6 5"
                  fill="none"
                  opacity={op}
                />,
                <Text
                  key={`${r.label}-txt`}
                  x={width - CHART_SIDE}
                  y={y - 5}
                  fill={r.color}
                  fontSize={10}
                  fontWeight="600"
                  textAnchor="end"
                  opacity={op}
                >
                  {r.label}
                </Text>,
              ];
            })}

            {plotted.map((s) => {
              if (s.pts.length === 0) return null;
              const dPath = smoothPath(s.pts);
              const first = s.pts[0];
              const last = s.pts[s.pts.length - 1];
              return [
                <Path
                  key={`${s.key}-fill`}
                  // 0-based axis: value 0 sits at the plot's bottom edge
                  d={`${dPath} L${last.x},${CHART_TOP + CHART_PLOT} L${first.x},${CHART_TOP + CHART_PLOT} Z`}
                  fill={`url(#fa-area-${s.key})`}
                />,
                <Path
                  key={`${s.key}-line`}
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
            FadeIn replays on period switches (delayed 700 ms when idle
            so it lands after the reveal) */}
        <Animated.View
          key={id}
          entering={FadeIn.delay(active === null ? 700 : 0).duration(200)}
          pointerEvents="none"
          style={{ position: "absolute", top: 0, left: 0, right: 0, bottom: 0 }}
        >
          {active === null &&
            plotted.map((s) => {
              const last = s.pts[s.pts.length - 1];
              if (!last) return null;
              return (
                <View key={s.key} style={{ position: "absolute" }}>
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
                  left: xOf(active) - 0.5,
                  backgroundColor: pal.faint,
                }}
              />
              {plotted.map((s) => {
                const p = s.pts.find((q) => q.day === active);
                if (!p) return null;
                return (
                  <View
                    key={s.key}
                    style={{
                      position: "absolute",
                      width: 11,
                      height: 11,
                      borderRadius: 6,
                      borderWidth: 2,
                      borderColor: pal.card,
                      backgroundColor: s.color,
                      left: p.x - 5.5,
                      top: p.y - 5.5,
                    }}
                  />
                );
              })}
              {tooltipRows.length > 0 && (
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
                      backgroundColor: pal.strong,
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
                      {fmt.shortDate(days[active])}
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
              )}
            </>
          )}
        </Animated.View>

        {days.length > 0 && (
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
              color: active === si ? pal.strong : pal.muted,
              fontWeight: active === si ? "700" : "400",
              ...(tIdx === 0
                ? { left: 0, textAlign: "left" as const }
                : tIdx === tickSlots.length - 1
                  ? { right: 0, textAlign: "right" as const }
                  : { left: xOf(si) - 30, textAlign: "center" as const }),
            }}
          >
            {fmt.shortDate(days[si])}
          </RNText>
        ))}
      </View>
    </View>
  );
}

// ─── The 7D/30D/90D segmented control (the Health charts' design) ───────────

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
              color: p.key === value ? pal.strong : pal.muted,
            }}
          >
            {t(p.ariaKey)}
          </RNText>
        </GPressable>
      ))}
    </View>
  );
}

// ─── Legend chip (the Health charts' design, stage-0025) ────────────────────

/** One legend chip below a chart (the stage-0017 LegendChip design): a
 *  12×12 coloured square + the series' name. The square's colour IS the
 *  colour the line is drawn in (the chip is the legend). MULTI-select:
 *  the chip toggles its series on/off — the selected state is the
 *  series-coloured border + the brighter label. Press-scale 0.97 spring
 *  (the reference's KPI-card constant). */
function LegendChip({
  label,
  color,
  selected,
  onToggle,
  pal,
}: {
  label: string;
  color: string;
  selected: boolean;
  onToggle: () => void;
  pal: Palette;
}) {
  const scale = useSharedValue(1);
  const scaleStyle = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));

  return (
    <GPressable
      accessibilityLabel={label}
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
            color: selected ? pal.strong : pal.muted,
          }}
        >
          {label}
        </RNText>
      </Animated.View>
    </GPressable>
  );
}

// ─── Chart card ─────────────────────────────────────────────────────────────

/** A chart card WITHOUT title/sub-line (stage-0025 user revision — the
 *  Health-charts card is the chart itself; what the lines mean is carried
 *  by the legend chip row the screen renders below the card). */
function ChartCard({
  pal,
  delay,
  children,
}: {
  pal: Palette;
  /** staggered entrance delay, ms (the reference's idiom) */
  delay: number;
  children: React.ReactNode;
}) {
  return (
    <Animated.View
      entering={FadeInDown.delay(delay).duration(420)}
      style={{
        marginTop: 14,
        borderRadius: 24,
        padding: 18,
        backgroundColor: pal.card,
      }}
    >
      {children}
    </Animated.View>
  );
}

function EmptyChartPlaceholder({ pal, text }: { pal: Palette; text: string }) {
  return (
    <View
      style={{
        height: CHART_H,
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <RNText style={{ fontSize: 13, color: pal.muted }}>{text}</RNText>
    </View>
  );
}

// ─── Screen pattern ─────────────────────────────────────────────────────────

export default function FoodAnalyticsPattern({ data, on }: Props) {
  const { t } = useLocale();
  const pal = usePalette();
  const insets = useSafeAreaInsets();
  const { width: winW } = useWindowDimensions();
  const fmt = useFmt();

  const [period, setPeriod] = useState<PeriodKey>("7D");
  const [scrubKcal, setScrubKcal] = useState<number | null>(null);
  const [scrubMacros, setScrubMacros] = useState<number | null>(null);

  // Legend selection (stage-0025 user revision): which series of each
  // chart are visible — the MULTI-select chip rows below the charts
  // (the Health-charts behaviour). The selections persist across period
  // switches (same as the Health page's metric selection).
  const [showKcalLine, setShowKcalLine] = useState(true);
  const [showKcalGoal, setShowKcalGoal] = useState(true);
  const [showMacro, setShowMacro] = useState<Record<string, boolean>>({
    protein: true,
    fat: true,
    carbs: true,
    goals: true,
  });

  const pd = data.periods[period];

  // Day-slot → value alignment (null = a day without entries → a gap).
  const kcalSeries = useMemo<FoodSeriesDef[]>(() => {
    const byIso = new Map(pd.points.map((p) => [p.date, p]));
    return [
      {
        key: "kcal",
        color: pal.brand,
        values: pd.days.map((iso) => byIso.get(iso)?.kcal ?? null),
        decimals: 0,
        unit: t("kcal"),
      },
    ];
  }, [pd, pal, t]);

  const macroSeries = useMemo<FoodSeriesDef[]>(() => {
    const byIso = new Map(pd.points.map((p) => [p.date, p]));
    const vals = (pick: (p: FoodDayPoint) => number): (number | null)[] =>
      pd.days.map((iso) => {
        const p = byIso.get(iso);
        return p ? pick(p) : null;
      });
    return [
      {
        key: "protein",
        color: pal.protein,
        values: vals((p) => p.p),
        decimals: 0,
        unit: t("grams"),
        tipPrefix: t("protein"),
      },
      {
        key: "fat",
        color: pal.fat,
        values: vals((p) => p.f),
        decimals: 0,
        unit: t("grams"),
        tipPrefix: t("fat"),
      },
      {
        key: "carbs",
        color: pal.carbs,
        values: vals((p) => p.c),
        decimals: 0,
        unit: t("grams"),
        tipPrefix: t("carbs"),
      },
    ];
  }, [pd, pal, t]);

  // Chart width: screen − content padding (16×2) − card padding (18×2).
  const chartW = Math.max(200, Math.round(winW - 2 * 16 - 2 * 18));

  const onPeriodChange = (k: PeriodKey) => {
    setScrubKcal(null);
    setScrubMacros(null);
    setPeriod(k);
  };

  const kcalRefLines = useMemo<RefLineDef[]>(
    () => [
      {
        // "наш максимум за день" — the Food page's calorie ring uses the
        // same constant
        value: GOAL_KCAL,
        color: pal.danger,
        label: String(GOAL_KCAL),
        opacity: 0.65,
      },
    ],
    [pal],
  );

  const macroRefLines = useMemo<RefLineDef[]>(
    () => [
      { value: GOALS.p, color: pal.protein, label: String(GOALS.p), opacity: 0.5 },
      { value: GOALS.f, color: pal.fat, label: String(GOALS.f), opacity: 0.5 },
      { value: GOALS.c, color: pal.carbs, label: String(GOALS.c), opacity: 0.5 },
    ],
    [pal],
  );

  // The legend chips' multi-select: each chart receives ONLY the series
  // the user selected, so the tooltip rows, end markers and the y-range
  // all follow the selection automatically (the Health-charts behaviour).
  const kcalSeriesVisible = showKcalLine ? kcalSeries : [];
  const kcalRefVisible = showKcalGoal ? kcalRefLines : [];
  const kcalSelected = kcalSeriesVisible.length > 0 || kcalRefVisible.length > 0;

  const macroSeriesVisible = macroSeries.filter((s) => showMacro[s.key]);
  const macroRefVisible = showMacro.goals ? macroRefLines : [];
  const macrosSelected =
    macroSeriesVisible.length > 0 || macroRefVisible.length > 0;

  const toggleMacro = (key: string) => {
    setScrubMacros(null);
    setShowMacro((cur) => ({ ...cur, [key]: !cur[key] }));
  };

  return (
    <View style={{ flex: 1, backgroundColor: pal.pageBg }}>
      <ScrollView
        showsVerticalScrollIndicator={false}
        // the reference disables page scrolling while a chart point is
        // being inspected (the drag is the chart's)
        scrollEnabled={scrubKcal === null && scrubMacros === null}
        contentContainerStyle={{
          paddingHorizontal: 16,
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 28,
        }}
      >
        {/* header row: back arrow + title (the Health charts idiom) */}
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
              borderWidth: 1,
              borderColor: pal.hairline,
            }}
          >
            <ArrowLeft size={20} color={pal.strong} strokeWidth={2.2} />
          </GPressable>
          <RNText
            style={{
              fontSize: 19,
              fontWeight: "700",
              letterSpacing: -0.4,
              color: pal.strong,
            }}
          >
            {t("food_charts_title")}
          </RNText>
        </Animated.View>

        {/* period switcher */}
        <Animated.View
          entering={FadeInDown.delay(70).duration(420)}
          style={{ marginTop: 16 }}
        >
          <PeriodTabs value={period} onChange={onPeriodChange} pal={pal} />
        </Animated.View>

        {/* chart 1 — kcal/day + the dashed target line */}
        <ChartCard pal={pal} delay={140}>
          {pd.points.length > 0 && kcalSelected ? (
            <FoodChart
              id={`kcal-${period}-${showKcalLine}${showKcalGoal}`}
              days={pd.days}
              series={kcalSeriesVisible}
              refLines={kcalRefVisible}
              areaOpacity={0.3}
              width={chartW}
              active={scrubKcal}
              onScrub={setScrubKcal}
              pal={pal}
              fmt={fmt}
            />
          ) : (
            <EmptyChartPlaceholder
              pal={pal}
              text={
                pd.points.length === 0
                  ? t("charts_no_data")
                  : t("food_charts_select_series")
              }
            />
          )}
        </ChartCard>

        {/* legend chips below chart 1 (stage-0025, the Health-charts
            design): the square's colour IS the line's colour; MULTI-select */}
        {pd.points.length > 0 && (
          <Animated.View
            entering={FadeInDown.delay(180).duration(420)}
            style={{ marginTop: 12, flexDirection: "row", gap: 10 }}
          >
            <LegendChip
              label={t("food_charts_legend_eaten")}
              color={pal.brand}
              selected={showKcalLine}
              onToggle={() => {
                setScrubKcal(null);
                setShowKcalLine((v) => !v);
              }}
              pal={pal}
            />
            <LegendChip
              label={t("food_charts_legend_goal")}
              color={pal.danger}
              selected={showKcalGoal}
              onToggle={() => {
                setScrubKcal(null);
                setShowKcalGoal((v) => !v);
              }}
              pal={pal}
            />
          </Animated.View>
        )}

        {/* chart 2 — protein/fat/carbs per day + the dashed goals */}
        <ChartCard pal={pal} delay={210}>
          {pd.points.length > 0 && macrosSelected ? (
            <FoodChart
              id={`macros-${period}-${showMacro.protein}${showMacro.fat}${showMacro.carbs}${showMacro.goals}`}
              days={pd.days}
              series={macroSeriesVisible}
              refLines={macroRefVisible}
              areaOpacity={0.14}
              width={chartW}
              active={scrubMacros}
              onScrub={setScrubMacros}
              pal={pal}
              fmt={fmt}
            />
          ) : (
            <EmptyChartPlaceholder
              pal={pal}
              text={
                pd.points.length === 0
                  ? t("charts_no_data")
                  : t("food_charts_select_series")
              }
            />
          )}
        </ChartCard>

        {/* legend chips below chart 2 (the "targets" chip toggles all
            three dashed goal lines at once; its square is neutral —
            it stands for the dashed lines as a group) */}
        {pd.points.length > 0 && (
          <Animated.View
            entering={FadeInDown.delay(250).duration(420)}
            style={{ marginTop: 12, flexDirection: "row", gap: 10 }}
          >
            <LegendChip
              label={t("protein")}
              color={pal.protein}
              selected={showMacro.protein}
              onToggle={() => toggleMacro("protein")}
              pal={pal}
            />
            <LegendChip
              label={t("fat")}
              color={pal.fat}
              selected={showMacro.fat}
              onToggle={() => toggleMacro("fat")}
              pal={pal}
            />
            <LegendChip
              label={t("carbs")}
              color={pal.carbs}
              selected={showMacro.carbs}
              onToggle={() => toggleMacro("carbs")}
              pal={pal}
            />
            <LegendChip
              label={t("food_charts_legend_goals")}
              color={pal.muted}
              selected={showMacro.goals}
              onToggle={() => toggleMacro("goals")}
              pal={pal}
            />
          </Animated.View>
        )}
      </ScrollView>
    </View>
  );
}
