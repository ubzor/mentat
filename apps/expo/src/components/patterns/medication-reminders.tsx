/**
 * "Medication reminders" — the gluestack pattern screen
 * (https://gluestack.io/preview/medication-reminders) rebuilt for the
 * Health tab.
 *
 * The original is a Pro pattern (code unavailable on this gluestack
 * plan), so the screen is reconstructed from the live preview: the
 * recorded structure, both-theme palettes, geometry, sample data and
 * interaction states live in
 * `docs/stages/0009-health-medication-reminders/task.md` (appendix) and
 * `log.md`.
 *
 * react-native-svg for the progress ring and the four custom med-shape
 * glyphs (capsule / tablet / inhaler / dropper bottle);
 * expo-linear-gradient for the hero's dark-emerald panel (stays dark in
 * BOTH themes — verified against the rendered preview pixels);
 * Reanimated for the pulsing beacons.
 *
 * Self-contained sample data (Tue Nov 17, 2026, Bellmore Pharmacy) with
 * local state so the screen is interactive like the reference: tapping
 * the plus circle marks a dose as taken (ring %, "N of 6 taken",
 * "N doses left", section counter, next-dose card and This-week stats
 * all update), tapping the taken check reverts it (undo). Unwired
 * actions answer with "coming soon", same convention as stages
 * 0004/0005/0007.
 */
import { GPressable } from "@/components/ui/gluestack";
import { useLocale } from "@/i18n";
import { useAppScheme } from "@/store/theme";
import { LinearGradient } from "expo-linear-gradient";
import React, { useEffect, useMemo, useState } from "react";
import {
  Alert,
  type ViewStyle,
  ScrollView,
  Text as RNText,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Bell,
  Check,
  ChevronRight,
  Clock,
  Droplet,
  EllipsisVertical,
  Moon,
  PillBottle,
  Plus,
  RefreshCw,
  SkipForward,
  Sun,
  Sunrise,
  TrendingUp,
  Utensils,
} from "lucide-react-native";
import Animated, {
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withTiming,
} from "react-native-reanimated";
import { Circle, Path, Rect, Svg } from "react-native-svg";

// ─── Palette ────────────────────────────────────────────────────────────────
// The reference screen ships its own identity (stage decision) —
// hardcoded light/dark values of the reference's own palette (appendix
// in the stage docs); the screen themes itself and works in both app
// themes. The hero card's green zone stays dark emerald in BOTH themes.

/** hex → rgba() string with the given alpha. */
function tint(hex: string, alpha: number): string {
  const r = parseInt(hex.slice(1, 3), 16);
  const g = parseInt(hex.slice(3, 5), 16);
  const b = parseInt(hex.slice(5, 7), 16);
  return `rgba(${r}, ${g}, ${b}, ${alpha})`;
}

type Shadow = {
  shadowColor: string;
  shadowOpacity: number;
  shadowRadius: number;
  shadowOffset: { width: number; height: number };
};

function sh(
  hex: string,
  opacity: number,
  radius: number,
  height: number,
  width = 0,
): Shadow {
  return {
    shadowColor: hex,
    shadowOpacity: opacity,
    shadowRadius: radius,
    shadowOffset: { width, height },
  };
}

type Palette = ReturnType<typeof usePalette>;

function usePalette() {
  const dark = useAppScheme() === "dark";
  return {
    dark,
    pageBg: dark ? "#0A0B0E" : "#F4F6F8",
    row: dark ? "#191C23" : "#FFFFFF",
    rowBorder: dark ? "#2A2E37" : "#E0E4E9",
    rowShadow: sh(dark ? "#FFFFFF" : "#0D0F14", dark ? 0.07 : 0.04, dark ? 0 : 14, dark ? 0 : 8) as Shadow,
    elevated: dark ? "#22262F" : "#FFFFFF",
    chip: dark ? "#15171D" : "#F0F2F5",
    chipBorder: dark ? "#2A2E37" : "#E0E4E9",
    strong: dark ? "#F5F6F8" : "#0D0F14",
    muted: dark ? "#8A8F99" : "#6B717C",
    faint: dark ? "#565B65" : "#A4A9B3",
    emerald: "#10B981",
    emeraldBright: dark ? "#34D399" : "#0D9467",
    emeraldTint: dark ? "rgba(16,185,129,0.16)" : "rgba(16,185,129,0.1)",
    track: dark ? "#262A32" : "#E4E8EC",
    divider: dark ? "#24272F" : "#E6E9ED",
    statBorder: dark ? "rgba(128,128,128,0.16)" : "#E6E9ED",
    skippedText: "#94A3B8",
    pink: dark ? "#FCA5A5" : "#DC2626",
    pinkBg: dark ? "rgba(252,165,165,0.14)" : "rgba(220,38,38,0.08)",
    pinkBorder: dark ? "rgba(252,165,165,0.26)" : "rgba(220,38,38,0.26)",
    pinkBtnText: dark ? "#7A1418" : "#FFFFFF",
    amber: dark ? "#FBBF24" : "#B45309",
    amberBg: dark ? "rgba(251,191,36,0.15)" : "rgba(180,83,9,0.09)",
    weekFill: dark ? "#434957" : "#BDC4CE",
    // hero (dark emerald in both themes)
    heroGrad: (dark
      ? ["#064631", "#042A21"]
      : ["#053B29", "#031E15"]) as [string, string],
    heroGlow1: dark ? "rgba(16,185,129,0.2)" : "rgba(16,185,129,0.24)",
    heroGlow2: dark ? "rgba(16,185,129,0.12)" : "rgba(16,185,129,0.16)",
    heroRingTrack: dark ? "rgba(255,255,255,0.14)" : "rgba(255,255,255,0.18)",
    heroCardShadow: dark
      ? ({} as Shadow)
      : sh("#0A1714", 0.24, 22, 14),
    heroBarZoneBg: dark ? "transparent" : "#FFFFFF",
    heroBarTrack: dark ? "rgba(255,255,255,0.14)" : "#E4E8EC",
    heroBarFull: dark ? "rgba(255,255,255,0.78)" : "rgba(13,15,20,0.78)",
    heroBarPart: dark ? "rgba(255,255,255,0.5)" : "rgba(13,15,20,0.5)",
    heroBarToday: dark ? "#34D399" : "#10B981",
    heroBarLabel: dark ? "rgba(255,255,255,0.55)" : "rgba(13,15,20,0.55)",
    // next-dose card
    nextCardBorder: "rgba(16,185,129,0.24)",
    nextCardShadow: dark
      ? sh("#10B981", 0.14, 26, 10)
      : sh("#0D0F14", 0.08, 22, 12),
    takenBtnShadow: sh("#10B981", 0.4, 14, 8),
    takenChipBorder: dark ? "rgba(16,185,129,0.45)" : "transparent",
    // refills card
    refillsBorder: dark ? "rgba(16,185,129,0.18)" : "#E0E4E9",
    refillsShadow: dark
      ? sh("#10B981", 0.14, 26, 10)
      : sh("#0D0F14", 0.07, 22, 12),
    // this-week card
    weekShadow: dark
      ? sh("#FFFFFF", 0.07, 0, 0)
      : sh("#0D0F14", 0.05, 16, 8),
    // time-chip / icon text colours (full med colour in dark, dark
    // variants in light — recorded from the preview)
    medText: {
      red: dark ? "#EF4444" : "#AC3131",
      violet: dark ? "#8B5CF6" : "#6442B1",
      amber: dark ? "#F59E0B" : "#B07208",
      sky: dark ? "#0EA5E9" : "#0A77A8",
      teal: dark ? "#14B8A6" : "#0E8478",
      orange: dark ? "#F97316" : "#B35310",
    } as Record<MedColorKey, string>,
    dotsIcon: dark ? "#8A8F99" : "#6B717C",
    plusCircleBorder: dark ? "#565B65" : "#A4A9B3",
  };
}

// ─── Types & sample data ────────────────────────────────────────────────────

type MedColorKey = "red" | "violet" | "amber" | "sky" | "teal" | "orange";
type MedShapeKind = "capsule" | "tablet" | "inhaler" | "bottle";
type DoseState = "taken" | "skipped" | "pending";
type QtyUnit = "tablet" | "capsule" | "puff" | "drop";

const MED_COLORS: Record<MedColorKey, string> = {
  red: "#EF4444",
  violet: "#8B5CF6",
  amber: "#F59E0B",
  sky: "#0EA5E9",
  teal: "#14B8A6",
  orange: "#F97316",
};

interface DoseDef {
  id: string;
  /** med names stay in the en form (stage-4/5 convention) */
  name: string;
  shape: MedShapeKind;
  colorKey: MedColorKey;
  qtyValue: number;
  qtyUnit: QtyUnit;
  /** dose units stay in the en form ("50 mcg") */
  amount: string;
  /** clock times stay in the en form ("6:30 PM") */
  time: string;
  /** minutes since midnight — orders the next-dose sequence */
  minutes: number;
  initialState: DoseState;
  takenAt?: string;
  noteKey?: string;
  outOfStock?: boolean;
}

/** Fixed sample day: Tuesday, November 17, 2026. */
const DOSES: DoseDef[] = [
  {
    id: "levothyroxine",
    name: "Levothyroxine",
    shape: "tablet",
    colorKey: "amber",
    qtyValue: 1,
    qtyUnit: "tablet",
    amount: "50 mcg",
    time: "7:00 AM",
    minutes: 7 * 60,
    initialState: "taken",
    takenAt: "7:02 AM",
  },
  {
    id: "metformin",
    name: "Metformin",
    shape: "tablet",
    colorKey: "sky",
    qtyValue: 2,
    qtyUnit: "tablet",
    amount: "500 mg",
    time: "7:30 AM",
    minutes: 7 * 60 + 30,
    initialState: "taken",
    takenAt: "7:41 AM",
  },
  {
    id: "salbutamol",
    name: "Salbutamol",
    shape: "inhaler",
    colorKey: "teal",
    qtyValue: 2,
    qtyUnit: "puff",
    amount: "100 mcg",
    time: "2:00 PM",
    minutes: 14 * 60,
    initialState: "skipped",
    outOfStock: true,
  },
  {
    id: "atorvastatin",
    name: "Atorvastatin",
    shape: "capsule",
    colorKey: "red",
    qtyValue: 1,
    qtyUnit: "capsule",
    amount: "20 mg",
    time: "6:30 PM",
    minutes: 18 * 60 + 30,
    initialState: "pending",
    noteKey: "med_with_food",
  },
  {
    id: "omega3",
    name: "Omega 3",
    shape: "capsule",
    colorKey: "violet",
    qtyValue: 1,
    qtyUnit: "capsule",
    amount: "1000 mg",
    time: "7:00 PM",
    minutes: 19 * 60,
    initialState: "pending",
    noteKey: "med_with_food",
  },
  {
    id: "vitamind3",
    name: "Vitamin D3",
    shape: "bottle",
    colorKey: "orange",
    qtyValue: 2,
    qtyUnit: "drop",
    amount: "2000 IU",
    time: "8:00 PM",
    minutes: 20 * 60,
    initialState: "pending",
    noteKey: "med_under_tongue",
  },
];

const SECTIONS: {
  key: "morning" | "afternoon" | "evening";
  icon: typeof Sunrise;
  titleKey: string;
  /** clock ranges stay in the en form (stage-4/5 convention) */
  range: string;
  doseIds: string[];
}[] = [
  {
    key: "morning",
    icon: Sunrise,
    titleKey: "med_morning",
    range: "6 to 10 AM",
    doseIds: ["levothyroxine", "metformin"],
  },
  {
    key: "afternoon",
    icon: Sun,
    titleKey: "med_afternoon",
    range: "12 to 4 PM",
    doseIds: ["salbutamol"],
  },
  {
    key: "evening",
    icon: Moon,
    titleKey: "med_evening",
    range: "6 to 9 PM",
    doseIds: ["atorvastatin", "omega3", "vitamind3"],
  },
];

interface RefillDef {
  name: string;
  amount: string;
  colorKey: MedColorKey;
  shape: MedShapeKind;
  /** dates stay in the en form */
  fillBy: string;
  left: number;
  total: number;
  status: "oos" | "tomorrow" | "days";
  days?: number;
  lastFilled: string;
}

const PHARMACY = "Bellmore Pharmacy, 4th St";

const REFILLS: RefillDef[] = [
  {
    name: "Salbutamol",
    amount: "100 mcg",
    colorKey: "teal",
    shape: "inhaler",
    fillBy: "Nov 17",
    left: 0,
    total: 1,
    status: "oos",
    lastFilled: "Aug 4",
  },
  {
    name: "Atorvastatin",
    amount: "20 mg",
    colorKey: "red",
    shape: "capsule",
    fillBy: "Nov 18",
    left: 6,
    total: 30,
    status: "tomorrow",
    lastFilled: "Oct 18",
  },
  {
    name: "Levothyroxine",
    amount: "50 mcg",
    colorKey: "amber",
    shape: "tablet",
    fillBy: "Nov 20",
    left: 9,
    total: 30,
    status: "days",
    days: 3,
    lastFilled: "Oct 22",
  },
  {
    name: "Vitamin D3",
    amount: "2000 IU",
    colorKey: "orange",
    shape: "bottle",
    fillBy: "Nov 26",
    left: 24,
    total: 60,
    status: "days",
    days: 9,
    lastFilled: "Oct 30",
  },
  {
    name: "Metformin",
    amount: "500 mg",
    colorKey: "sky",
    shape: "tablet",
    fillBy: "Dec 5",
    left: 42,
    total: 90,
    status: "days",
    days: 18,
    lastFilled: "Nov 2",
  },
];

/** Hero mini week-bars: rolling 7 days ending today (Wed → Tue). */
const HERO_WEEK: { h: number; kind: "full" | "part" | "today" }[] = [
  { h: 40, kind: "full" },
  { h: 33, kind: "part" },
  { h: 40, kind: "full" },
  { h: 40, kind: "full" },
  { h: 33, kind: "part" },
  { h: 27, kind: "part" },
  { h: 13, kind: "today" },
];

/** This-week card bars (of 58), same Wed → Tue window, today last. */
const WEEK_BARS: { h: number; kind: "fill" | "emerald50" | "today" }[] = [
  { h: 58, kind: "fill" },
  { h: 48, kind: "fill" },
  { h: 58, kind: "fill" },
  { h: 58, kind: "fill" },
  { h: 48, kind: "fill" },
  { h: 39, kind: "emerald50" },
  { h: 19, kind: "today" },
];

const WEEK_STATS = { pct: 77, taken: 2, skipped: 1, run: 24 };

/** Sample "now" for the NEXT IN xH countdown (1:30 PM). */
const NOW_MIN = 13 * 60 + 30;

// ─── Formatting helpers ─────────────────────────────────────────────────────

/** ru/en plural for counters (1 / 2-4 / 5+). */
function usePlural() {
  const { locale } = useLocale();
  return (n: number, one: string, few: string, many: string) => {
    if (locale !== "ru") return n === 1 ? one : many;
    const mod10 = n % 10,
      mod100 = n % 100;
    if (mod10 === 1 && mod100 !== 11) return one;
    if (mod10 >= 2 && mod10 <= 4 && (mod100 < 10 || mod100 >= 20)) return few;
    return many;
  };
}

function useMedFmt() {
  const { locale } = useLocale();
  const tag = locale === "ru" ? "ru-RU" : "en-US";
  return useMemo(() => {
    const d = new Date("2026-11-17T12:00:00");
    const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
    return {
      /** "Tuesday, November 17" / "Вторник, 17 ноября" (title case;
          uppercased by CSS like the reference). ru: day+month in ONE
          toLocaleDateString call so ICU emits the genitive month
          ("17 ноября"); a standalone { month: "long" } would give the
          nominative "ноябрь" ("17 ноября" → wrong). */
      eyebrowDate:
        tag === "ru-RU"
          ? `${cap(d.toLocaleDateString(tag, { weekday: "long" }))}, ${d.toLocaleDateString(tag, { day: "numeric", month: "long" })}`
          : `${cap(d.toLocaleDateString(tag, { weekday: "long" }))}, ${d.toLocaleDateString(tag, { month: "long" })} ${d.getDate()}`,
      /** chart day letter (W/T/F/S/M…) for the bar i of 7, today last */
      dayLetter: (i: number) => {
        const dt = new Date("2026-11-17T12:00:00");
        dt.setDate(dt.getDate() - (6 - i));
        return dt
          .toLocaleDateString(tag, { weekday: "short" })
          .replace(".", "")
          .charAt(0)
          .toUpperCase();
      },
    };
  }, [tag]);
}

// ─── Contract ───────────────────────────────────────────────────────────────

export type Data = {
  doses?: DoseDef[];
  refills?: RefillDef[];
};
export type Actions = {
  onBell?: () => void;
  onSnooze?: (doseId: string) => void;
  onTakenFromCard?: (doseId: string) => void;
  onOrderNow?: (medName: string) => void;
  onOrderAll?: () => void;
  onReorder?: (medName: string) => void;
  onMoreOptions?: (doseId: string) => void;
};
type Props = { data?: Data; on?: Actions };

// ─── Med shape glyphs ───────────────────────────────────────────────────────
// Custom shapes from the reference (viewBox 0 0 52 28; fill = colour @
// 0.22 dark / 0.16 light, stroke = colour @ 0.6 dark / 0.5 light,
// detail strokes in full colour).

function MedShape({
  shape,
  colorKey,
  width,
  height,
  pal,
}: {
  shape: MedShapeKind;
  colorKey: MedColorKey;
  width: number;
  height: number;
  pal: Palette;
}) {
  const color = MED_COLORS[colorKey];
  const fillOpacity = pal.dark ? 0.22 : 0.16;
  const strokeOpacity = pal.dark ? 0.6 : 0.5;
  const base = {
    fill: tint(color, fillOpacity),
    stroke: tint(color, strokeOpacity),
    strokeWidth: 1.6,
  };
  return (
    <Svg
      width={width}
      height={height}
      viewBox="0 0 52 28"
      accessibilityElementsHidden
    >
      {shape === "capsule" ? (
        <>
          <Rect
            x={1.5}
            y={1.5}
            width={49}
            height={25}
            rx={12.5}
            {...base}
          />
          <Path
            d="M26 2 V 26"
            stroke={color}
            strokeWidth={1.8}
            opacity={0.65}
            fill="none"
          />
        </>
      ) : null}
      {shape === "tablet" ? (
        <>
          <Circle cx={26} cy={14} r={12.5} {...base} />
          <Path
            d="M19 14 H 33"
            stroke={color}
            strokeWidth={1.8}
            strokeLinecap="round"
            fill="none"
          />
        </>
      ) : null}
      {shape === "inhaler" ? (
        <>
          <Rect x={17} y={3} width={18} height={22} rx={4.5} {...base} />
          <Rect
            x={20.5}
            y={18}
            width={11}
            height={4.5}
            rx={1.8}
            fill={color}
            opacity={0.7}
          />
        </>
      ) : null}
      {shape === "bottle" ? (
        <>
          <Path
            d="M17 4 H 35 L 37 21 Q 26 27 15 21 Z"
            {...base}
            strokeLinejoin="round"
          />
          <Path
            d="M18 9 H 34"
            stroke={color}
            strokeWidth={1.6}
            strokeLinecap="round"
            opacity={0.6}
            fill="none"
          />
        </>
      ) : null}
    </Svg>
  );
}

// ─── Pulsing beacon ─────────────────────────────────────────────────────────

function PulsingDot({
  size,
  color,
  style,
}: {
  size: number;
  color: string;
  style?: ViewStyle;
}) {
  const opacity = useSharedValue(0.4);
  useEffect(() => {
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.97, { duration: 900 }),
        withTiming(0.4, { duration: 900 }),
      ),
      -1,
      true,
    );
    return () => {
      opacity.value = 0.4;
    };
  }, [opacity]);
  return (
    <Animated.View
      accessibilityElementsHidden
      style={[
        {
          width: size,
          height: size,
          borderRadius: size / 2,
          backgroundColor: color,
        },
        style,
        useAnimatedStyle(() => ({ opacity: opacity.value })),
      ]}
    />
  );
}

// ─── Hero card ──────────────────────────────────────────────────────────────

const RING_C = 2 * Math.PI * 45; // 282.743

function HeroCard({
  pal,
  taken,
  total,
  skipped,
}: {
  pal: Palette;
  taken: number;
  total: number;
  skipped: number;
}) {
  const { t } = useLocale();
  const plural = usePlural();
  const fmt = useMedFmt();
  const pct = total > 0 ? taken / total : 0;
  // "N doses left." counts PENDING doses only — a skipped/out-of-stock
  // dose is not coming today (reference: 2 of 6 taken, 1 skipped →
  // "3 doses left.").
  const left = total - taken - skipped;
  const dosesLeftText = `${left} ${plural(
    left,
    t("med_dose_left_one"),
    t("med_dose_left_few"),
    t("med_dose_left_many"),
  )}`;

  return (
    <View
      style={{
        height: 217,
        borderRadius: 28,
        overflow: "hidden",
        ...pal.heroCardShadow,
        elevation: pal.dark ? 0 : 6,
      }}
    >
      {/* green zone — dark emerald in BOTH themes */}
      <LinearGradient
        colors={pal.heroGrad}
        start={{ x: 0, y: 0.294 }}
        end={{ x: 1, y: 0.706 }}
        style={{ height: 147, overflow: "hidden" }}
      >
        {/* decorative glows (page-relative positions from the reference,
            clipped by the card) */}
        <View
          accessibilityElementsHidden
          style={{
            position: "absolute",
            left: 149,
            top: -105,
            width: 308,
            height: 372,
            backgroundColor: "rgba(255,255,255,0.08)",
          }}
        />
        <View
          accessibilityElementsHidden
          style={{
            position: "absolute",
            left: 123,
            top: -4,
            width: 300,
            height: 300,
            borderRadius: 150,
            borderWidth: 1,
            borderColor: "rgba(255,255,255,0.14)",
          }}
        />
        <View
          accessibilityElementsHidden
          style={{
            position: "absolute",
            left: 163,
            top: -129,
            width: 300,
            height: 300,
            borderRadius: 150,
            backgroundColor: pal.heroGlow1,
          }}
        />
        <View
          accessibilityElementsHidden
          style={{
            position: "absolute",
            left: -69,
            top: 36,
            width: 240,
            height: 240,
            borderRadius: 120,
            backgroundColor: pal.heroGlow2,
          }}
        />
        <View
          accessibilityElementsHidden
          style={{
            position: "absolute",
            left: 61,
            top: -69,
            width: 140,
            height: 140,
            borderRadius: 70,
            backgroundColor: pal.heroGlow2,
          }}
        />
        <View
          accessibilityElementsHidden
          style={{
            position: "absolute",
            left: -69,
            top: 36,
            width: 240,
            height: 240,
            borderRadius: 120,
            backgroundColor: "rgba(255,255,255,0.14)",
          }}
        />

        <View className="flex-row items-center" style={{ padding: 20, gap: 16 }}>
          {/* progress ring */}
          <View style={{ width: 100, height: 100 }}>
            <Svg width={100} height={100} accessibilityElementsHidden>
              <Circle
                cx={50}
                cy={50}
                r={45}
                stroke={pal.heroRingTrack}
                strokeWidth={10}
                fill="none"
              />
              <Circle
                cx={50}
                cy={50}
                r={45}
                stroke="#34D399"
                strokeWidth={10}
                fill="none"
                strokeLinecap="round"
                strokeDasharray={`${RING_C} ${RING_C}`}
                strokeDashoffset={RING_C * (1 - pct)}
                transform="rotate(-90 50 50)"
              />
            </Svg>
            <View className="absolute inset-0 flex items-center justify-center">
              <View className="flex-row items-center" style={{ gap: 1 }}>
                <RNText
                  style={{
                    color: "#FFFFFF",
                    fontSize: 34,
                    fontWeight: "800",
                    letterSpacing: -1,
                  }}
                >
                  {Math.round(pct * 100)}
                </RNText>
                <RNText
                  style={{
                    color: "#FFFFFF",
                    fontSize: 16,
                    fontWeight: "700",
                    letterSpacing: -1,
                  }}
                >
                  %
                </RNText>
              </View>
            </View>
          </View>

          {/* text column */}
          <View className="flex-1" style={{ gap: 4 }}>
            <RNText
              style={{
                color: "rgba(255,255,255,0.65)",
                fontSize: 11,
                fontWeight: "700",
                letterSpacing: 1.1,
                textTransform: "uppercase",
              }}
            >
              {t("med_hero_eyebrow")}
            </RNText>
            <RNText
              numberOfLines={1}
              style={{
                color: "#FFFFFF",
                fontSize: 24,
                fontWeight: "800",
                letterSpacing: -0.6,
              }}
            >
              {t("med_taken_of")
                .replace("{a}", String(taken))
                .replace("{b}", String(total))}
            </RNText>
            <RNText style={{ color: "rgba(255,255,255,0.76)", fontSize: 13 }}>
              {dosesLeftText}
            </RNText>
            <View
              className="flex-row items-center self-start rounded-full"
              style={{
                height: 26,
                marginTop: 8,
                paddingHorizontal: 10,
                gap: 6,
                backgroundColor: "rgba(255,255,255,0.16)",
                borderWidth: 1,
                borderColor: "rgba(255,255,255,0.1)",
              }}
            >
              <PillBottle size={13} color="#34D399" strokeWidth={2.2} />
              <RNText
                style={{ color: "#FFFFFF", fontSize: 12, fontWeight: "700" }}
              >
                {t("med_streak").replace("{n}", "24")}
              </RNText>
            </View>
          </View>
        </View>
      </LinearGradient>

      {/* bar zone (transparent in dark, white in light) */}
      <View
        style={{
          height: 70,
          backgroundColor: pal.heroBarZoneBg,
          paddingHorizontal: 20,
          paddingBottom: 14,
        }}
      >
        <View className="flex-row" style={{ gap: 8 }}>
          {HERO_WEEK.map((b, i) => {
            const color =
              b.kind === "full"
                ? pal.heroBarFull
                : b.kind === "part"
                  ? pal.heroBarPart
                  : pal.heroBarToday;
            const labelColor =
              b.kind === "today" ? pal.heroBarToday : pal.heroBarLabel;
            return (
              <View key={i} className="flex-1 items-center">
                <View
                  style={{
                    width: 6,
                    height: 40,
                    borderRadius: 3,
                    backgroundColor: pal.heroBarTrack,
                    overflow: "hidden",
                  }}
                  accessibilityElementsHidden
                >
                  <View
                    style={{
                      position: "absolute",
                      bottom: 0,
                      left: 0,
                      right: 0,
                      height: b.h,
                      borderRadius: 3,
                      backgroundColor: color,
                    }}
                    accessibilityElementsHidden
                  />
                </View>
                <RNText
                  style={{
                    marginTop: 6,
                    color: labelColor,
                    fontSize: 10.5,
                    fontWeight: "800",
                    letterSpacing: 0.6,
                  }}
                >
                  {fmt.dayLetter(i)}
                </RNText>
              </View>
            );
          })}
        </View>
      </View>
    </View>
  );
}

// ─── Out-of-stock banner ────────────────────────────────────────────────────

function OutOfStockBanner({
  pal,
  med,
  onOrderNow,
}: {
  pal: Palette;
  med: DoseDef;
  onOrderNow: () => void;
}) {
  const { t } = useLocale();
  return (
    <View
      style={{
        height: 88,
        borderRadius: 20,
        backgroundColor: pal.pinkBg,
        borderWidth: 1,
        borderColor: pal.pinkBorder,
        overflow: "hidden",
      }}
    >
      {/* left accent bar */}
      <View
        accessibilityElementsHidden
        style={{
          position: "absolute",
          left: 1,
          top: 1,
          width: 4,
          height: 86,
          backgroundColor: pal.pink,
        }}
      />
      <View
        className="flex-row items-center justify-between"
        style={{ height: "100%", padding: "14px 14px 14px 16", gap: 11 }}
      >
        <View className="flex-row items-center" style={{ gap: 11, flex: 1 }}>
          {/* beacon chip */}
          <View
            className="items-center justify-center rounded-full"
            style={{
              width: 20,
              height: 20,
              backgroundColor: pal.pinkBg,
            }}
            accessibilityElementsHidden
          >
            <PulsingDot size={18} color={pal.pink} />
            <View
              className="absolute rounded-full"
              style={{
                left: 5.5,
                top: 5.5,
                width: 9,
                height: 9,
                backgroundColor: pal.pink,
              }}
              accessibilityElementsHidden
            />
          </View>
          <View className="flex-1" style={{ gap: 2 }}>
            <View className="flex-row items-baseline" style={{ gap: 4 }}>
              <RNText
                numberOfLines={1}
                style={{
                  color: pal.strong,
                  fontSize: 15.5,
                  fontWeight: "800",
                  letterSpacing: -0.2,
                }}
              >
                {med.name}
              </RNText>
              <RNText
                style={{
                  color: pal.muted,
                  fontSize: 13,
                  fontWeight: "600",
                  letterSpacing: -0.2,
                }}
              >
                {med.amount}
              </RNText>
            </View>
            <RNText
              style={{ color: pal.pink, fontSize: 12.5, fontWeight: "700" }}
            >
              {t("med_oos_banner").replace("{n}", "0")}
            </RNText>
          </View>
        </View>
        <GPressable
          onPress={onOrderNow}
          accessibilityLabel={t("med_banner_order_a11y").replace(
            "{name}",
            med.name,
          )}
          className="flex-row items-center justify-center rounded-full"
          style={{
            height: 34,
            paddingHorizontal: 13,
            gap: 5,
            backgroundColor: pal.pink,
          }}
        >
          <RefreshCw size={13} color={pal.pinkBtnText} strokeWidth={2.4} />
          <RNText
            style={{
              color: pal.pinkBtnText,
              fontSize: 12.5,
              fontWeight: "800",
            }}
          >
            {t("med_order_now")}
          </RNText>
        </GPressable>
      </View>
      {/* footer row */}
      <View
        className="flex-row items-center"
        style={{
          position: "absolute",
          left: 16,
          right: 14,
          bottom: 12,
          gap: 10,
        }}
      >
        <View className="flex-row" style={{ gap: 4 }} accessibilityElementsHidden>
          {[0, 1, 2].map((i) => (
            <View
              key={i}
              style={{
                width: 12,
                height: 7,
                borderRadius: 3.5,
                borderWidth: 1,
                borderColor: pal.dark
                  ? "rgba(252,165,165,0.45)"
                  : "rgba(220,38,38,0.45)",
              }}
            />
          ))}
        </View>
        <RNText
          numberOfLines={1}
          style={{ color: pal.muted, fontSize: 11.5, fontWeight: "600" }}
        >
          {t("med_last_filled_banner")
            .replace("{date}", "Aug 4")
            .replace("{pharmacy}", "Bellmore Pharmacy")}
        </RNText>
      </View>
    </View>
  );
}

// ─── Next-dose card ─────────────────────────────────────────────────────────

function NextDoseCard({
  pal,
  dose,
  qtyLabel,
  onSnooze,
  onTaken,
}: {
  pal: Palette;
  dose: DoseDef;
  qtyLabel: string;
  onSnooze: () => void;
  onTaken: () => void;
}) {
  const { t } = useLocale();
  const hours = Math.max(1, Math.round((dose.minutes - NOW_MIN) / 60));
  return (
    <View
      className="overflow-hidden rounded-[22px]"
      style={{
        backgroundColor: pal.elevated,
        borderWidth: 1,
        borderColor: pal.nextCardBorder,
        padding: 16,
        ...pal.nextCardShadow,
        elevation: 4,
      }}
    >
      {/* glow circle, overflows the card top-right (clipped) */}
      <View
        accessibilityElementsHidden
        style={{
          position: "absolute",
          left: 251,
          top: -45,
          width: 148,
          height: 148,
          borderRadius: 74,
          borderWidth: 1,
          borderColor: "rgba(16,185,129,0.22)",
        }}
      />

      <View className="flex-row items-center" style={{ gap: 12 }}>
        <View
          className="items-center justify-center rounded-[18px]"
          style={{
            width: 60,
            height: 60,
            backgroundColor: tint(
              MED_COLORS[dose.colorKey],
              pal.dark ? 0.22 : 0.16,
            ),
            borderWidth: pal.dark ? 1 : 0,
            borderColor: pal.dark ? "rgba(16,185,129,0.34)" : "transparent",
          }}
        >
          <MedShape shape={dose.shape} colorKey={dose.colorKey} width={52} height={28} pal={pal} />
        </View>
        <View className="flex-1">
          <View className="flex-row items-center" style={{ gap: 5 }}>
            <PulsingDot size={pal.dark ? 9 : 8} color="#10B981" />
            <RNText
              style={{
                color: pal.emeraldBright,
                fontSize: 10.5,
                fontWeight: "800",
                letterSpacing: 1,
                textTransform: "uppercase",
              }}
            >
              {t("med_next_in").replace("{n}", String(hours))}
            </RNText>
          </View>
          <RNText
            numberOfLines={1}
            style={{
              color: pal.strong,
              fontSize: 18,
              fontWeight: "800",
              letterSpacing: -0.4,
              marginTop: 2,
            }}
          >
            {dose.name}
          </RNText>
          <RNText
            numberOfLines={1}
            style={{ color: pal.muted, fontSize: 13, marginTop: 2 }}
          >
            {dose.amount} · {qtyLabel} · {dose.time}
          </RNText>
        </View>
      </View>

      {/* note chip */}
      {dose.noteKey ? (
        <View
          className="flex-row items-center self-start rounded-full"
          style={{
            height: 24,
            marginTop: 12,
            paddingHorizontal: 9,
            gap: 6,
            backgroundColor: pal.chip,
          }}
        >
          {dose.noteKey === "med_with_food" ? (
            <Utensils size={13} color={pal.muted} strokeWidth={2.2} />
          ) : (
            <Droplet size={13} color={pal.muted} strokeWidth={2.2} />
          )}
          <RNText style={{ color: pal.muted, fontSize: 12, fontWeight: "600" }}>
            {t(
              dose.noteKey === "med_with_food"
                ? "med_take_with_food"
                : dose.noteKey,
            )}
          </RNText>
        </View>
      ) : null}

      {/* buttons */}
      <View className="flex-row" style={{ marginTop: 12, gap: 10 }}>
        <GPressable
          onPress={onSnooze}
          accessibilityLabel={t("med_snooze_a11y")}
          className="flex-row flex-1 items-center justify-center rounded-[14px]"
          style={{
            height: 48,
            backgroundColor: pal.chip,
            borderWidth: 1,
            borderColor: pal.chipBorder,
            gap: 8,
          }}
        >
          <Clock size={16} color={pal.strong} strokeWidth={2.3} />
          <RNText
            style={{ color: pal.strong, fontSize: 14.5, fontWeight: "700" }}
          >
            {t("med_snooze")}
          </RNText>
        </GPressable>
        <GPressable
          onPress={onTaken}
          accessibilityLabel={t("med_btn_taken_a11y")}
          className="flex-row items-center justify-center rounded-[14px]"
          style={{
            width: 109,
            height: 48,
            backgroundColor: "#10B981",
            gap: 6,
            ...pal.takenBtnShadow,
            elevation: 4,
          }}
        >
          <Check size={17} color="#FFFFFF" strokeWidth={2.6} />
          <RNText
            style={{ color: "#FFFFFF", fontSize: 15, fontWeight: "800" }}
          >
            {t("med_taken_btn")}
          </RNText>
        </GPressable>
      </View>
    </View>
  );
}

// ─── Time-of-day section ────────────────────────────────────────────────────

function SectionHeader({
  icon: Icon,
  title,
  range,
  taken,
  total,
  pal,
}: {
  icon: typeof Sunrise;
  title: string;
  range: string;
  taken: number;
  total: number;
  pal: Palette;
}) {
  const complete = total > 0 && taken === total;
  const pct = total > 0 ? (taken / total) * 100 : 0;
  return (
    <View style={{ paddingHorizontal: 2 }}>
      <View className="flex-row items-center" style={{ height: 30, gap: 9 }}>
        <View
          className="items-center justify-center rounded-[10px]"
          style={{
            width: 30,
            height: 30,
            backgroundColor: pal.emeraldTint,
          }}
          accessibilityElementsHidden
        >
          <Icon size={18} color={pal.emeraldBright} strokeWidth={2.4} />
        </View>
        <RNText
          style={{
            color: pal.strong,
            fontSize: 17,
            fontWeight: "800",
            letterSpacing: -0.3,
          }}
        >
          {title}
        </RNText>
        <RNText style={{ color: pal.muted, fontSize: 12, fontWeight: "500" }}>
          {range}
        </RNText>
        <View className="flex-1" />
        <RNText
          style={{
            color: complete ? pal.emeraldBright : pal.muted,
            fontSize: 13,
            fontWeight: "700",
          }}
        >
          {taken}/{total}
        </RNText>
      </View>
      <View
        style={{
          marginTop: 8,
          height: 3,
          borderRadius: 1.5,
          backgroundColor: pal.track,
          overflow: "hidden",
        }}
        accessibilityElementsHidden
      >
        <View
          style={{
            width: `${pct}%`,
            height: 3,
            borderRadius: 1.5,
            backgroundColor: "#10B981",
          }}
          accessibilityElementsHidden
        />
      </View>
    </View>
  );
}

// ─── Med row ────────────────────────────────────────────────────────────────

function MedRow({
  dose,
  state,
  pal,
  qtyLabel,
  onMarkTaken,
  onUndo,
  onMoreOptions,
  onRowTap,
}: {
  dose: DoseDef;
  state: DoseState;
  pal: Palette;
  qtyLabel: string;
  onMarkTaken: () => void;
  onUndo: () => void;
  onMoreOptions: () => void;
  onRowTap: () => void;
}) {
  const { t } = useLocale();
  const isTaken = state === "taken";
  const isSkipped = state === "skipped";
  const isPending = state === "pending";
  const h = isSkipped ? 90 : 84;
  const color = MED_COLORS[dose.colorKey];

  const nameColor = isTaken
    ? pal.muted
    : isSkipped
      ? pal.faint
      : pal.strong;

  return (
    <View
      style={{
        height: h,
        borderRadius: 20,
        backgroundColor: pal.row,
        borderWidth: 1,
        borderColor: pal.rowBorder,
        opacity: isSkipped ? 0.72 : 1,
        ...(!pal.dark ? pal.rowShadow : {}),
        elevation: pal.dark ? 0 : 2,
      }}
    >
      {/* left accent bar */}
      {isTaken ? (
        <View
          accessibilityElementsHidden
          style={{
            position: "absolute",
            left: 1,
            top: 1,
            width: 3,
            height: h - 2,
            borderRadius: "20px 0 0 20px",
            backgroundColor: "#10B981",
          }}
        />
      ) : null}
      {isSkipped ? (
        <View
          accessibilityElementsHidden
          style={{
            position: "absolute",
            left: 1,
            top: 1,
            width: 3,
            height: h - 2,
            backgroundColor: pal.pink,
          }}
        />
      ) : null}

      <View
        className="flex-row items-center"
        style={{
          position: "absolute",
          top: 0,
          left: 0,
          right: 0,
          bottom: 0,
          padding: "10px 6px 10px 12px",
          gap: 12,
        }}
      >
        {/* med icon chip */}
        <View
          className="items-center justify-center rounded-[14px]"
          style={{
            width: 44,
            height: 44,
            backgroundColor: tint(color, pal.dark ? 0.22 : 0.16),
            borderWidth: isTaken ? 1 : 0,
            borderColor: isTaken ? pal.takenChipBorder : "transparent",
          }}
          accessibilityElementsHidden
        >
          <MedShape shape={dose.shape} colorKey={dose.colorKey} width={36} height={20} pal={pal} />
        </View>

        {/* text column */}
        <View className="flex-1">
          <RNText
            numberOfLines={1}
            style={{
              color: nameColor,
              fontSize: 16,
              fontWeight: "700",
              letterSpacing: -0.2,
              textDecorationLine: isSkipped ? "line-through" : "none",
              textDecorationColor: pal.skippedText,
            }}
          >
            {dose.name}
          </RNText>
          <View
            className="flex-row flex-wrap items-center"
            style={{ gap: "4px 8px", marginTop: 3 }}
          >
            <RNText
              style={{
                color: nameColor,
                fontSize: 13,
                fontWeight: "800",
              }}
            >
              {qtyLabel}
            </RNText>
            <RNText
              style={{ color: pal.muted, fontSize: 13, fontWeight: "500" }}
            >
              · {dose.amount}
            </RNText>
            <View
              className="items-center justify-center rounded-full"
              style={{
                height: 20,
                paddingHorizontal: 8,
                backgroundColor: tint(color, pal.dark ? 0.2 : 0.12),
              }}
              accessibilityElementsHidden
            >
              <RNText
                style={{
                  color: pal.medText[dose.colorKey],
                  fontSize: 11.5,
                  fontWeight: "800",
                }}
              >
                {dose.time}
              </RNText>
            </View>
          </View>
          <View
            className="flex-row items-center"
            style={{ marginTop: 4, gap: 8 }}
          >
            {isTaken ? (
              <RNText
                style={{
                  color: pal.emeraldBright,
                  fontSize: 12.5,
                  fontWeight: "600",
                }}
              >
                {t("med_taken_label").replace("{time}", dose.takenAt ?? dose.time)}
              </RNText>
            ) : null}
            {isSkipped ? (
              <>
                <RNText
                  style={{
                    color: pal.skippedText,
                    fontSize: 12.5,
                    fontWeight: "600",
                  }}
                >
                  {t("med_skipped_today")}
                </RNText>
                {dose.outOfStock ? (
                  <View
                    className="items-center justify-center rounded-full"
                    style={{
                      height: 20,
                      paddingHorizontal: 8,
                      backgroundColor: pal.pinkBg,
                    }}
                    accessibilityElementsHidden
                  >
                    <RNText
                      style={{
                        color: pal.pink,
                        fontSize: 10.5,
                        fontWeight: "800",
                      }}
                    >
                      {t("med_out_of_stock")}
                    </RNText>
                  </View>
                ) : null}
              </>
            ) : null}
            {isPending && dose.noteKey ? (
              <RNText
                style={{
                  color: pal.faint,
                  fontSize: 12.5,
                  fontWeight: "600",
                }}
              >
                {t(dose.noteKey)}
              </RNText>
            ) : null}
          </View>
        </View>

        {/* right controls */}
        {isTaken ? (
          <GPressable
            onPress={onUndo}
            accessibilityLabel={
              t("med_taken_a11y").replace("{name}", dose.name)
            }
            className="items-center justify-center"
            style={{ width: 44, height: 44 }}
          >
            <View className="relative" style={{ width: 30, height: 30 }}>
              <View
                className="absolute inset-0 rounded-full"
                style={{
                  backgroundColor: pal.chip,
                  borderWidth: 2,
                  borderColor: "transparent",
                }}
                accessibilityElementsHidden
              />
              <View
                className="absolute inset-0 rounded-full"
                style={{ backgroundColor: "#10B981" }}
                accessibilityElementsHidden
              />
              <View className="absolute inset-0 flex items-center justify-center">
                <Check size={15} color="#FFFFFF" strokeWidth={3.4} />
              </View>
            </View>
          </GPressable>
        ) : isSkipped ? (
          <GPressable
            onPress={onRowTap}
            accessibilityLabel={
              t("med_skipped_a11y").replace("{name}", dose.name)
            }
            className="items-center justify-center"
            style={{ width: 44, height: 44 }}
          >
            <View
              className="items-center justify-center rounded-full"
              style={{
                width: 30,
                height: 30,
                backgroundColor: pal.chip,
                borderWidth: 2,
                borderColor: "transparent",
              }}
            >
              <SkipForward size={13} color={pal.skippedText} strokeWidth={2.4} />
            </View>
          </GPressable>
        ) : (
          <View className="flex-row items-center">
            <View className="items-center" style={{ width: 46, gap: 8 }}>
              <View className="flex-row" style={{ gap: 4 }} accessibilityElementsHidden>
                {[0, 1, 2].map((i) => (
                  <View
                    key={i}
                    style={{
                      width: 12,
                      height: 7,
                      borderRadius: 3.5,
                      backgroundColor: color,
                      borderWidth: 1,
                      borderColor: color,
                    }}
                  />
                ))}
              </View>
              <GPressable
                onPress={onMoreOptions}
                accessibilityLabel={
                  t("med_more_options").replace("{name}", dose.name)
                }
                className="items-center justify-center rounded-full"
                style={{
                  width: 30,
                  height: 30,
                  backgroundColor: pal.chip,
                  borderWidth: 1,
                  borderColor: pal.chipBorder,
                }}
              >
                <EllipsisVertical size={16} color={pal.dotsIcon} strokeWidth={2.2} />
              </GPressable>
            </View>
            <GPressable
              onPress={onMarkTaken}
              accessibilityLabel={
                t("med_mark_taken").replace("{name}", dose.name)
              }
              className="items-center justify-center"
              style={{ width: 44, height: 44 }}
            >
              <View
                className="items-center justify-center rounded-full"
                style={{
                  width: 30,
                  height: 30,
                  borderWidth: 2,
                  borderColor: pal.plusCircleBorder,
                }}
              >
                <Plus size={15} color={pal.plusCircleBorder} strokeWidth={2.4} />
              </View>
            </GPressable>
          </View>
        )}
      </View>
    </View>
  );
}

// ─── Refills card ───────────────────────────────────────────────────────────

function RefillsCard({
  pal,
  refills,
  onOrderAll,
  onReorder,
}: {
  pal: Palette;
  refills: RefillDef[];
  onOrderAll: () => void;
  onReorder: (name: string) => void;
}) {
  const { t } = useLocale();
  const plural = usePlural();
  return (
    <View
      className="rounded-[24px]"
      style={{
        backgroundColor: pal.elevated,
        borderWidth: 1,
        borderColor: pal.refillsBorder,
        padding: 16,
        ...pal.refillsShadow,
        elevation: 4,
      }}
    >
      <View className="flex-row items-center justify-between">
        <View style={{ gap: 2 }}>
          <RNText
            style={{
              color: pal.strong,
              fontSize: 17,
              fontWeight: "800",
              letterSpacing: -0.3,
            }}
          >
            {t("med_refills")}
          </RNText>
          <RNText style={{ color: pal.muted, fontSize: 13, fontWeight: "500" }}>
            {t("med_refills_sub").replace("{n}", String(refills.length))}
          </RNText>
        </View>
        <GPressable
          onPress={onOrderAll}
          accessibilityLabel={t("med_order_all")}
          className="flex-row items-center justify-center rounded-full"
          style={{
            height: 32,
            paddingHorizontal: 12,
            gap: 5,
            backgroundColor: pal.emeraldTint,
          }}
        >
          <RefreshCw size={14} color={pal.emeraldBright} strokeWidth={2.4} />
          <RNText
            style={{
              color: pal.emeraldBright,
              fontSize: 12.5,
              fontWeight: "700",
            }}
          >
            {t("med_order_all")}
          </RNText>
        </GPressable>
      </View>

      {refills.map((r, idx) => {
        const color = MED_COLORS[r.colorKey];
        const pct = r.total > 0 ? (r.left / r.total) * 100 : 0;
        const statusLabel =
          r.status === "oos"
            ? t("med_oos_order")
            : r.status === "tomorrow"
              ? t("med_refill_tomorrow")
              : t("med_refill_in")
                  .replace(
                    "{n}",
                    String(r.days ?? 0),
                  )
                  .replace(
                    "{unit}",
                    plural(
                      r.days ?? 0,
                      t("med_refill_in_one"),
                      t("med_refill_in_few"),
                      t("med_refill_in_many"),
                    ),
                  );
        const statusColor =
          r.status === "oos" ? pal.pink : pal.amber;
        const statusBg =
          r.status === "oos" ? pal.pinkBg : pal.amberBg;
        return (
          <View
            key={r.name}
            className="flex-row"
            style={{
              paddingTop: 14,
              paddingBottom: idx === refills.length - 1 ? 0 : 14,
              gap: 12,
            }}
          >
            <View
              className="items-center justify-center rounded-[13px]"
              style={{
                width: 40,
                height: 40,
                backgroundColor: tint(color, pal.dark ? 0.22 : 0.16),
              }}
              accessibilityElementsHidden
            >
              <MedShape shape={r.shape} colorKey={r.colorKey} width={34} height={18} pal={pal} />
            </View>
            <View className="flex-1" style={{ gap: 8 }}>
              <View className="flex-row items-center justify-between">
                <View className="flex-row items-baseline" style={{ gap: 4 }}>
                  <RNText
                    numberOfLines={1}
                    style={{
                      color: pal.strong,
                      fontSize: 15,
                      fontWeight: "700",
                      letterSpacing: -0.2,
                    }}
                  >
                    {r.name}
                  </RNText>
                  <RNText
                    style={{
                      color: pal.muted,
                      fontSize: 12.5,
                      fontWeight: "600",
                      letterSpacing: -0.2,
                    }}
                  >
                    {r.amount}
                  </RNText>
                </View>
                <RNText
                  style={{
                    color: pal.muted,
                    fontSize: 11.5,
                    fontWeight: "700",
                  }}
                >
                  {t("med_fill_by").replace("{date}", r.fillBy)}
                </RNText>
              </View>
              <View className="flex-row items-center" style={{ gap: 8 }}>
                <View
                  className="flex-1 overflow-hidden rounded-[3px]"
                  style={{ height: 5, backgroundColor: pal.track }}
                  accessibilityElementsHidden
                >
                  <View
                    style={{
                      height: 5,
                      width: `${pct}%`,
                      backgroundColor:
                        r.status === "oos" ? pal.pink : pal.amber,
                    }}
                    accessibilityElementsHidden
                  />
                </View>
                <RNText
                  style={{
                    color: pal.muted,
                    fontSize: 11.5,
                    fontWeight: "600",
                  }}
                >
                  {t("med_left_of")
                    .replace("{a}", String(r.left))
                    .replace("{b}", String(r.total))}
                </RNText>
              </View>
              <View className="flex-row items-center justify-between">
                <View
                  className="flex-row items-center rounded-full"
                  style={{
                    height: 22,
                    paddingHorizontal: 8,
                    gap: 5,
                    backgroundColor: statusBg,
                  }}
                  accessibilityElementsHidden
                >
                  <RefreshCw size={11} color={statusColor} strokeWidth={2.6} />
                  <RNText
                    style={{
                      color: statusColor,
                      fontSize: 11.5,
                      fontWeight: "700",
                    }}
                  >
                    {statusLabel}
                  </RNText>
                </View>
                <GPressable
                  onPress={() => onReorder(r.name)}
                  accessibilityLabel={`${t("med_reorder")} ${r.name}`}
                  className="flex-row items-center"
                  style={{ gap: 2 }}
                >
                  <RNText
                    style={{
                      color: pal.emeraldBright,
                      fontSize: 12,
                      fontWeight: "800",
                    }}
                  >
                    {t("med_reorder")}
                  </RNText>
                  <ChevronRight
                    size={15}
                    color={pal.emeraldBright}
                    strokeWidth={2.6}
                  />
                </GPressable>
              </View>
              <RNText
                numberOfLines={1}
                style={{ color: pal.faint, fontSize: 11, fontWeight: "500" }}
              >
                {t("med_pharmacy_line")
                  .replace("{pharmacy}", PHARMACY)
                  .replace("{date}", r.lastFilled)}
              </RNText>
            </View>
          </View>
        );
      })}
    </View>
  );
}

// ─── This-week card ─────────────────────────────────────────────────────────

function ThisWeekCard({
  pal,
  takenToday,
  skippedToday,
}: {
  pal: Palette;
  takenToday: number;
  skippedToday: number;
}) {
  const { t } = useLocale();
  const fmt = useMedFmt();
  return (
    <View
      className="rounded-[22px]"
      style={{
        backgroundColor: pal.row,
        borderWidth: 1,
        borderColor: pal.rowBorder,
        padding: 16,
        ...pal.weekShadow,
        elevation: pal.dark ? 0 : 2,
      }}
    >
      <View className="flex-row items-center justify-between">
        <View style={{ gap: 2 }}>
          <RNText
            style={{
              color: pal.strong,
              fontSize: 17,
              fontWeight: "800",
              letterSpacing: -0.3,
            }}
          >
            {t("med_this_week")}
          </RNText>
          <RNText
            numberOfLines={1}
            style={{ color: pal.muted, fontSize: 13, fontWeight: "500" }}
          >
            {t("med_week_sub")
              .replace("{a}", String(takenToday))
              .replace("{b}", String(skippedToday))}
          </RNText>
        </View>
        <View
          className="flex-row items-center rounded-full"
          style={{
            height: 26,
            paddingHorizontal: 10,
            gap: 5,
            backgroundColor: pal.emeraldTint,
          }}
          accessibilityElementsHidden
        >
          <TrendingUp size={13} color={pal.emeraldBright} strokeWidth={2.6} />
          <RNText
            style={{
              color: pal.emeraldBright,
              fontSize: 12,
              fontWeight: "800",
            }}
          >
            {WEEK_STATS.pct}%
          </RNText>
        </View>
      </View>

      {/* bars */}
      <View className="flex-row" style={{ marginTop: 16, gap: 8 }}>
        {WEEK_BARS.map((b, i) => {
          const fill =
            b.kind === "emerald50"
              ? "rgba(16,185,129,0.5)"
              : b.kind === "today"
                ? "#10B981"
                : pal.weekFill;
          const isToday = i === 6;
          return (
            <View key={i} className="flex-1 items-center">
              <View
                className="overflow-hidden rounded-[7px]"
                style={{ width: "100%", height: 58, backgroundColor: pal.track }}
                accessibilityElementsHidden
              >
                <View
                  style={{
                    position: "absolute",
                    bottom: 0,
                    left: 0,
                    right: 0,
                    height: b.h,
                    borderRadius: 7,
                    backgroundColor: fill,
                  }}
                  accessibilityElementsHidden
                />
              </View>
              <RNText
                style={{
                  marginTop: 7,
                  color: isToday ? pal.emeraldBright : pal.faint,
                  fontSize: 10.5,
                  fontWeight: "800",
                  letterSpacing: 0.6,
                }}
              >
                {fmt.dayLetter(i)}
              </RNText>
            </View>
          );
        })}
      </View>

      {/* stats */}
      <View
        className="flex-row items-center"
        style={{
          marginTop: 18,
          paddingTop: 14,
          borderTopWidth: 1,
          borderTopColor: pal.statBorder,
        }}
      >
        <StatBlock
          value={String(takenToday)}
          label={t("med_stat_taken")}
          pal={pal}
        />
        <View
          style={{
            width: 1,
            height: 34,
            backgroundColor: pal.divider,
          }}
          accessibilityElementsHidden
        />
        <StatBlock
          value={String(skippedToday)}
          label={t("med_stat_skipped")}
          pal={pal}
        />
        <View
          style={{
            width: 1,
            height: 34,
            backgroundColor: pal.divider,
          }}
          accessibilityElementsHidden
        />
        <StatBlock
          value={String(WEEK_STATS.run)}
          label={t("med_stat_day_run")}
          pal={pal}
        />
      </View>

      {/* caption */}
      <View className="flex-row" style={{ marginTop: 14, gap: 8 }}>
        <TrendingUp
          size={14}
          color={pal.emeraldBright}
          strokeWidth={2.4}
          style={{ marginTop: 2 }}
        />
        <RNText
          className="flex-1"
          style={{
            color: pal.muted,
            fontSize: 12.5,
            fontWeight: "600",
            lineHeight: 18,
          }}
        >
          {t("med_week_caption")}
        </RNText>
      </View>
    </View>
  );
}

function StatBlock({
  value,
  label,
  pal,
}: {
  value: string;
  label: string;
  pal: Palette;
}) {
  return (
    <View className="flex-1 items-center">
      <RNText
        style={{
          color: pal.strong,
          fontSize: 24,
          fontWeight: "800",
          letterSpacing: -0.6,
        }}
      >
        {value}
      </RNText>
      <RNText
        style={{
          color: pal.muted,
          fontSize: 10.5,
          fontWeight: "700",
          letterSpacing: 1,
          marginTop: 2,
          textTransform: "uppercase",
        }}
      >
        {label}
      </RNText>
    </View>
  );
}

// ─── Screen ─────────────────────────────────────────────────────────────────

export default function MedicationRemindersPattern({
  data,
  on = {},
}: Props) {
  const pal = usePalette();
  const { t } = useLocale();
  const plural = usePlural();
  const fmt = useMedFmt();
  const insets = useSafeAreaInsets();

  const doses = data?.doses ?? DOSES;
  const refills = data?.refills ?? REFILLS;

  const [states, setStates] = useState<Record<string, DoseState>>(() =>
    Object.fromEntries(doses.map((d) => [d.id, d.initialState])),
  );

  const soon = () => Alert.alert(t("app_name"), t("coming_soon"));

  const markTaken = (id: string) =>
    setStates((prev) =>
      prev[id] === "taken" ? prev : { ...prev, [id]: "taken" },
    );
  const undoTaken = (id: string) =>
    setStates((prev) =>
      prev[id] === "pending" ? prev : { ...prev, [id]: "pending" },
    );

  const qtyLabel = (d: DoseDef) =>
    `${d.qtyValue} ${plural(
      d.qtyValue,
      t(`med_${d.qtyUnit}_one`),
      t(`med_${d.qtyUnit}_few`),
      t(`med_${d.qtyUnit}_many`),
    )}`;

  const byId = useMemo(
    () => Object.fromEntries(doses.map((d) => [d.id, d])),
    [doses],
  );

  const takenCount = doses.filter((d) => states[d.id] === "taken").length;
  const skippedCount = doses.filter((d) => states[d.id] === "skipped")
    .length;
  const total = doses.length;
  const nextDose = doses
    .filter((d) => states[d.id] === "pending")
    .sort((a, b) => a.minutes - b.minutes)[0] ?? null;
  const outOfStockMed = doses.find((d) => d.outOfStock) ?? doses[2];

  return (
    <View className="flex-1" style={{ backgroundColor: pal.pageBg }}>
      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingHorizontal: 18,
          paddingTop: insets.top + 12,
          paddingBottom: insets.bottom + 40,
        }}
      >
        {/* header */}
        <View
          className="flex-row items-center justify-between"
          style={{ marginBottom: 16 }}
        >
          <View>
            <RNText
              style={{
                color: pal.muted,
                fontSize: 12.5,
                fontWeight: "700",
                letterSpacing: 1,
                textTransform: "uppercase",
              }}
            >
              {fmt.eyebrowDate}
            </RNText>
            <RNText
              style={{
                color: pal.strong,
                fontSize: 34,
                fontWeight: "800",
                letterSpacing: -1,
                lineHeight: 40,
                marginTop: 1,
              }}
            >
              {t("med_title")}
            </RNText>
          </View>
          <GPressable
            onPress={
              on.onBell
                ? () => on.onBell?.()
                : soon
            }
            accessibilityLabel={t("med_bell")}
            className="relative items-center justify-center rounded-full"
            style={{
              width: 44,
              height: 44,
              backgroundColor: pal.row,
              borderWidth: 1,
              borderColor: pal.rowBorder,
            }}
          >
            <Bell size={19} color={pal.strong} strokeWidth={2.2} />
            <View
              className="absolute rounded-full"
              style={{
                top: 11,
                right: 11,
                width: 8,
                height: 8,
                backgroundColor: "#10B981",
                borderWidth: 1,
                borderColor: pal.row,
              }}
              accessibilityElementsHidden
            />
          </GPressable>
        </View>

        {/* hero: today's doses */}
        <HeroCard pal={pal} taken={takenCount} total={total} skipped={skippedCount} />

        {/* out-of-stock banner */}
        <View style={{ marginTop: 12 }}>
          <OutOfStockBanner
            pal={pal}
            med={outOfStockMed}
            onOrderNow={() => {
              if (on.onOrderNow) on.onOrderNow(outOfStockMed.name);
              else soon();
            }}
          />
        </View>

        {/* next dose */}
        {nextDose ? (
          <View style={{ marginTop: 12 }}>
            <NextDoseCard
              pal={pal}
              dose={nextDose}
              qtyLabel={qtyLabel(nextDose)}
              onSnooze={() => {
                if (on.onSnooze) on.onSnooze(nextDose.id);
                else soon();
              }}
              onTaken={() => {
                if (on.onTakenFromCard) on.onTakenFromCard(nextDose.id);
                else markTaken(nextDose.id);
              }}
            />
          </View>
        ) : null}

        {/* time-of-day sections */}
        {SECTIONS.map((s) => {
          const Icon = s.icon;
          const sectionDoses = s.doseIds
            .map((id) => byId[id])
            .filter(Boolean) as DoseDef[];
          const sectionTaken = sectionDoses.filter(
            (d) => states[d.id] === "taken",
          ).length;
          const firstPendingIdx = sectionDoses.findIndex(
            (d) => states[d.id] === "pending",
          );
          return (
            <View key={s.key} style={{ marginTop: 26 }}>
              <SectionHeader
                icon={Icon}
                title={t(s.titleKey)}
                range={s.range}
                taken={sectionTaken}
                total={sectionDoses.length}
                pal={pal}
              />
              <View style={{ marginTop: 12, gap: 10 }}>
                {sectionDoses.map((d, i) => (
                  <React.Fragment key={d.id}>
                    <MedRow
                      dose={d}
                      state={states[d.id]}
                      pal={pal}
                      qtyLabel={qtyLabel(d)}
                      onMarkTaken={() => markTaken(d.id)}
                      onUndo={() => undoTaken(d.id)}
                      onMoreOptions={() => {
                        if (on.onMoreOptions) on.onMoreOptions(d.id);
                        else soon();
                      }}
                      onRowTap={soon}
                    />
                    {/* the reference drops the hint once the evening
                        section has its first taken dose */}
                    {s.key === "evening" &&
                    sectionTaken === 0 &&
                    i === firstPendingIdx ? (
                      <RNText
                        style={{
                          color: pal.faint,
                          fontSize: 11.5,
                          fontWeight: "600",
                          paddingHorizontal: 4,
                          marginTop: -4,
                        }}
                      >
                        {t("med_hint")}
                      </RNText>
                    ) : null}
                  </React.Fragment>
                ))}
              </View>
            </View>
          );
        })}

        {/* refills */}
        <View style={{ marginTop: 26 }}>
          <RefillsCard
            pal={pal}
            refills={refills}
            onOrderAll={() => {
              if (on.onOrderAll) on.onOrderAll();
              else soon();
            }}
            onReorder={(name) => {
              if (on.onReorder) on.onReorder(name);
              else soon();
            }}
          />
        </View>

        {/* this week */}
        <View style={{ marginTop: 20 }}>
          <ThisWeekCard
            pal={pal}
            takenToday={takenCount}
            skippedToday={skippedCount}
          />
        </View>
      </ScrollView>
    </View>
  );
}
