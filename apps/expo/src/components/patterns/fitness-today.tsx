/**
 * "Fitness today" — the gluestack pattern screen
 * (https://gluestack.io/preview/fitness-today) rebuilt for the Health tab.
 *
 * The original is a Pro pattern (code unavailable on this gluestack plan),
 * so the screen is reconstructed from the live preview: the recorded
 * structure, palettes, sample data and interaction states live in
 * `docs/stages/0007-tasks-calendar-health/log.md` (appendix B in
 * `task.md`).
 *
 * gluestack-ui v5 components where they fit
 * (`@/components/ui/gluestack`: Tabs with the sliding pill indicator for
 * the Steps/Calories/Minutes control, Pressable/Button for rows and
 * "See all"); react-native-svg for the activity rings, the dark gradient
 * panel + red bloom and the workout sparklines; Reanimated for the ring
 * sweep, count-ups and the value bubble.
 *
 * No network: everything is sample data (Sun Nov 29, 2026; week
 * Nov 23–29). Unwired actions answer with "coming soon", same convention
 * as stages 0004/0005.
 */
import {
  GPressable,
  GTabs,
  GTabsIndicator,
  GTabsList,
  GTabsTrigger,
  GTabsTriggerText,
} from "@/components/ui/gluestack";
import { useLocale } from "@/i18n";
import { useAppScheme } from "@/store/theme";
import React, { useEffect, useMemo, useRef, useState } from "react";
import {
  Alert,
  ScrollView,
  Text as RNText,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { Bike, Dumbbell, Flame, Footprints, Heart, Moon } from "lucide-react-native";
import Animated, { FadeIn, FadeInUp } from "react-native-reanimated";
import {
  Circle,
  Defs,
  LinearGradient,
  Path,
  RadialGradient,
  Rect,
  Stop,
  Svg,
} from "react-native-svg";

// ─── Palette ────────────────────────────────────────────────────────────────
// The reference screen ships its own identity (stage decision) — hardcoded
// light/dark values of the reference's own palette (appendix B); the
// screen themes itself and works in both app themes. The rings card stays
// dark in BOTH themes (it is the reference's dark hero panel).

type Palette = ReturnType<typeof usePalette>;

function usePalette() {
  const dark = useAppScheme() === "dark";
  return {
    dark,
    pageBg: dark ? "#000000" : "#F4F4F6",
    card: dark ? "#111113" : "#FFFFFF",
    cardBorder: dark ? "#232327" : "transparent",
    divider: dark ? "#232327" : "#ECECF7",
    strong: dark ? "#FAFAFA" : "#0A0A0A",
    muted: dark ? "#8E8E93" : "#6E6E76",
    accent: dark ? "#FF5A45" : "#FF4530",
    accentTint: dark ? "rgba(255,90,69,0.16)" : "rgba(255,69,48,0.11)",
    ringCardBorder: "rgba(255,255,255,0.07)",
    ringGrad: dark ? ["#1C1C20", "#0D0D0F"] : ["#232327", "#0C0C0E"],
    segBg: dark ? "#1C1C1F" : "#F0F0F3",
    segActive: dark ? "#2E2E33" : "#191919",
    bar: dark ? "#2A2A2F" : "#E4E4E9",
    barGoal: dark ? "#56565E" : "#BDBDC6",
    barToday: dark ? "#FF5A45" : "#FF4530",
    barSelected: dark ? "#FAFAFA" : "#0A0A0A",
    goalLine: dark ? "rgba(255,255,255,0.08)" : "rgba(0,0,0,0.07)",
    bubbleBg: dark ? "#FAFAFA" : "#0A0A0A",
    bubbleText: dark ? "#111113" : "#FAFAFA",
    legend: dark ? "rgba(255,255,255,0.68)" : "rgba(255,255,255,0.55)",
    caption: "rgba(255,255,255,0.68)",
    steps: dark ? "#B4F03A" : "#69B400",
    heart: dark ? "#FF5A45" : "#FF4530",
    sleep: dark ? "#35D0F2" : "#0AA2CB",
    rowRun: dark ? "#FF5A45" : "#FF4530",
    rowRide: dark ? "#35D0F2" : "#0AA2CB",
    rowStrength: dark ? "#B4F03A" : "#69B400",
    tint15: "rgba(255,90,69,0.15)",
    tint15Cyan: "rgba(53,208,242,0.15)",
    tint15Green: "rgba(180,240,58,0.15)",
    avatarBg: "#2A1F1C",
  };
}

// ─── Formatting helpers ─────────────────────────────────────────────────────

function useFmt() {
  const { locale } = useLocale();
  const tag = locale === "ru" ? "ru-RU" : "en-US";
  return useMemo(() => {
    const d = (iso: string) => new Date(`${iso}T12:00:00`);
    const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
    return {
      tag,
      num: (n: number) => n.toLocaleString(tag),
      /** "SUNDAY, NOVEMBER 29" / "ВОСКРЕСЕНЬЕ, 29 НОЯБРЯ" */
      eyebrowDate: (iso: string) => {
        const wd = d(iso).toLocaleDateString(tag, { weekday: "long" });
        const rest =
          tag === "ru-RU"
            ? d(iso).toLocaleDateString(tag, {
                day: "numeric",
                month: "long",
              })
            : d(iso).toLocaleDateString(tag, {
                month: "long",
                day: "numeric",
              });
        return `${wd}, ${rest}`.toUpperCase();
      },
      /** "Friday" / "Пятница" */
      weekdayLong: (iso: string) =>
        cap(d(iso).toLocaleDateString(tag, { weekday: "long" })),
      /** "Nov 23 to 29" / "23–29 ноя" */
      weekRange: (a: string, b: string) => {
        if (tag === "ru-RU")
          return `${d(a).getDate()}–${d(b).getDate()} ${d(b).toLocaleDateString(tag, { month: "short" })}`;
        return `${d(a).toLocaleDateString(tag, { month: "short" })} ${d(a).getDate()} to ${d(b).getDate()}`;
      },
      /** chart day letter: "M"/"П" — first letter of the short weekday */
      dayLetter: (iso: string, offset: number) => {
        const dt = d(iso);
        dt.setDate(dt.getDate() + offset);
        return dt
          .toLocaleDateString(tag, { weekday: "short" })
          .replace(".", "")
          .charAt(0)
          .toUpperCase();
      },
    };
  }, [tag]);
}

/** Eased count-up for the stat numbers (replays on metric switch). */
function useCountUp(target: number, duration = 700): number {
  const [val, setVal] = useState(0);
  const fromRef = useRef(0);
  useEffect(() => {
    const from = fromRef.current;
    const start = Date.now();
    let raf = 0;
    const tick = () => {
      const p = Math.min(1, (Date.now() - start) / duration);
      const e = 1 - Math.pow(1 - p, 3);
      setVal(from + (target - from) * e);
      if (p < 1) raf = requestAnimationFrame(tick);
      else fromRef.current = target;
    };
    raf = requestAnimationFrame(tick);
    return () => {
      cancelAnimationFrame(raf);
      fromRef.current = target;
    };
  }, [target, duration]);
  return val;
}

// ─── Types & sample data ────────────────────────────────────────────────────

type Metric = "steps" | "kcal" | "min";

interface WeekStats {
  /** Mon → Sun */
  steps: number[];
  kcal: number[];
  min: number[];
  goals: Record<Metric, number>;
  rangeFrom: string;
  rangeTo: string;
}

const WEEK: WeekStats = {
  steps: [6240, 9120, 7480, 11260, 5310, 12640, 8412],
  kcal: [412, 548, 465, 642, 371, 705, 486],
  min: [22, 41, 28, 52, 16, 64, 32],
  goals: { steps: 10000, kcal: 600, min: 30 },
  rangeFrom: "2026-11-23",
  rangeTo: "2026-11-29",
};

const RINGS = {
  move: { value: 486, goal: 600 },
  exercise: { value: 32, goal: 30 },
  stand: { value: 9, goal: 12 },
};

interface Workout {
  id: string;
  /** i18n key of the day word, or ISO date for a weekday */
  dayKey: string;
  time: string;
  minutes: number;
  kcal: number;
  title: string;
  kind: "run" | "ride" | "strength";
}

const WORKOUTS: Workout[] = [
  {
    id: "w1",
    dayKey: "fit_today",
    time: "7:05 AM",
    minutes: 31,
    kcal: 342,
    title: "Morning run",
    kind: "run",
  },
  {
    id: "w2",
    dayKey: "fit_yesterday",
    time: "6:20 PM",
    minutes: 46,
    kcal: 418,
    title: "Evening ride",
    kind: "ride",
  },
  {
    id: "w3",
    dayKey: "2026-11-27",
    time: "7:30 AM",
    minutes: 42,
    kcal: 268,
    title: "Upper body",
    kind: "strength",
  },
];

const SPARK_PATHS: Record<Workout["kind"], { d: string; s: [number, number]; e: [number, number] }> = {
  run: {
    d: "M5,22 C9,10 15,25 21,15 S27,3 33,9 S39,20 43,7",
    s: [5, 22],
    e: [43, 7],
  },
  ride: {
    d: "M5,8 C14,2 16,16 11,20 S22,29 28,19 S36,5 43,17",
    s: [5, 8],
    e: [43, 17],
  },
  strength: {
    d: "M5,15 C10,4 16,24 22,12 S30,2 36,16 S40,20 43,10",
    s: [5, 15],
    e: [43, 10],
  },
};

// ─── Contract ───────────────────────────────────────────────────────────────

export type Data = {
  stats?: WeekStats;
  workouts?: Workout[];
};
export type Actions = {
  onSeeAll?: () => void;
  onStatTap?: (stat: "steps" | "heart" | "sleep") => void;
  onWorkoutTap?: (w: Workout) => void;
};
type Props = { data?: Data; on?: Actions };

// ─── Rings ──────────────────────────────────────────────────────────────────

const RING_DEFS = [
  { key: "move" as const, r: 66.5, track: "#FF2D55", from: "#FF2D55", to: "#FF8A3C", id: "ft-move" },
  { key: "exercise" as const, r: 48.5, track: "#8FE000", from: "#8FE000", to: "#D9FF4A", id: "ft-exercise" },
  { key: "stand" as const, r: 30.5, track: "#12B8F0", from: "#12B8F0", to: "#5EEAD4", id: "ft-stand" },
];

function RingProgress({
  def,
  progress,
  sweep,
}: {
  def: (typeof RING_DEFS)[number];
  progress: number;
  /** 0→1 eased sweep factor (JS count-up, applied after render) */
  sweep: number;
}) {
  const C = 2 * Math.PI * def.r;
  const v = Math.min(1, progress) * sweep;
  if (v <= 0) return null;
  return (
    <Circle
      cx={74}
      cy={74}
      r={def.r}
      stroke={`url(#${def.id})`}
      strokeWidth={15}
      strokeLinecap="round"
      fill="none"
      strokeDasharray={String(C)}
      strokeDashoffset={C * (1 - v)}
      transform="rotate(-90 74 74)"
    />
  );
}

function RingsCard({ pal }: { pal: Palette }) {
  const { t } = useLocale();
  const fmt = useFmt();
  const [panelSize, setPanelSize] = useState<{ w: number; h: number }>({
    w: 0,
    h: 0,
  });
  const sweep = useCountUp(1, 900);

  const moveV = useCountUp(RINGS.move.value);
  const exV = useCountUp(RINGS.exercise.value);
  const standV = useCountUp(RINGS.stand.value);

  const legend: {
    label: string;
    color: string;
    value: number;
    unit: string;
    progress: number;
  }[] = [
    {
      label: t("fit_move"),
      color: "#FF8A3C",
      value: Math.round(moveV),
      unit: `/ ${RINGS.move.goal} ${t("fit_kcal")}`,
      progress: RINGS.move.value / RINGS.move.goal,
    },
    {
      label: t("fit_exercise"),
      color: "#D9FF4A",
      value: Math.round(exV),
      unit: `/ ${RINGS.exercise.goal} ${t("fit_min")}`,
      progress: RINGS.exercise.value / RINGS.exercise.goal,
    },
    {
      label: t("fit_stand"),
      color: "#5EEAD4",
      value: Math.round(standV),
      unit: `/ ${RINGS.stand.goal} ${t("fit_hr")}`,
      progress: RINGS.stand.value / RINGS.stand.goal,
    },
  ];

  return (
    <View
      className="relative"
      style={{
        marginHorizontal: 20,
        marginTop: 20,
        borderRadius: 28,
      }}
    >
      {/* dark gradient panel (stays dark in both themes) */}
      <View
        className="absolute inset-0 overflow-hidden rounded-[28px]"
        style={{
          borderWidth: 1,
          borderColor: pal.ringCardBorder,
        }}
        onLayout={(e) =>
          setPanelSize({
            w: e.nativeEvent.layout.width,
            h: e.nativeEvent.layout.height,
          })
        }
        accessibilityElementsHidden
      >
        {panelSize.w > 0 ? (
          <Svg width={panelSize.w} height={panelSize.h}>
            <Defs>
              <LinearGradient id="ft-card" x1="0" y1="0" x2="0.83" y2="0.56">
                <Stop offset="0" stopColor={pal.ringGrad[0]} />
                <Stop offset="1" stopColor={pal.ringGrad[1]} />
              </LinearGradient>
            </Defs>
            <Rect
              x={0}
              y={0}
              width={panelSize.w}
              height={panelSize.h}
              fill="url(#ft-card)"
            />
          </Svg>
        ) : null}
      </View>
      {/* red bloom, overflows the panel top-left like the reference */}
      <Svg
        width={240}
        height={240}
        style={{ position: "absolute", left: -7, top: -25 }}
        accessibilityElementsHidden
      >
        <Defs>
          <RadialGradient id="ft-bloom">
            <Stop offset="0" stopColor="#FF4530" stopOpacity={0.5} />
            <Stop offset="0.45" stopColor="#FF4530" stopOpacity={0.22} />
            <Stop offset="0.72" stopColor="#FF4530" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={120} cy={120} r={120} fill="url(#ft-bloom)" />
      </Svg>

      <View
        className="flex-row items-center"
        style={{ padding: "20px 10px 0px 18px", gap: 24 }}
      >
        <Svg
          width={148}
          height={148}
          viewBox="0 0 148 148"
          accessibilityLabel={t("fit_move")}
        >
          <Defs>
            {RING_DEFS.map((d) => (
              <LinearGradient key={d.id} id={d.id} x1="0" y1="0" x2="1" y2="1">
                <Stop offset="0" stopColor={d.from} />
                <Stop offset="1" stopColor={d.to} />
              </LinearGradient>
            ))}
          </Defs>
          {RING_DEFS.map((d) => (
            <React.Fragment key={d.id}>
              <Circle
                cx={74}
                cy={74}
                r={d.r}
                stroke={d.track}
                strokeWidth={15}
                fill="none"
              />
              <RingProgress
                def={d}
                progress={RINGS[d.key].value / RINGS[d.key].goal}
                sweep={sweep}
              />
            </React.Fragment>
          ))}
        </Svg>
        <View className="flex-1" style={{ gap: 14 }}>
          {legend.map((l) => (
            <View key={l.label}>
              <RNText
                style={{
                  color: l.color,
                  fontSize: 11,
                  fontWeight: "800",
                  letterSpacing: 0.9,
                  textTransform: "uppercase",
                }}
              >
                {l.label}
              </RNText>
              <View className="flex-row items-baseline" style={{ gap: 5 }}>
                <RNText
                  style={{
                    color: "#FFFFFF",
                    fontSize: 21,
                    fontWeight: "800",
                    letterSpacing: -0.6,
                  }}
                >
                  {fmt.num(l.value)}
                </RNText>
                <RNText
                  numberOfLines={1}
                  style={{
                    color: pal.legend,
                    fontSize: 12.5,
                    fontWeight: "500",
                  }}
                >
                  {l.unit}
                </RNText>
              </View>
            </View>
          ))}
        </View>
      </View>
      <View style={{ padding: "28px 10px 15px 18px" }}>
        <RNText
          style={{
            color: pal.caption,
            fontSize: 13.5,
            lineHeight: 19,
          }}
        >
          {t("fit_ring_caption")}
        </RNText>
      </View>
    </View>
  );
}

// ─── Stat cards ─────────────────────────────────────────────────────────────

function StatCard({
  label,
  labelColor,
  icon,
  iconSize,
  children,
  pal,
  onTap,
}: {
  label: string;
  labelColor: string;
  icon: React.ComponentType<{
    size?: number;
    color?: string;
    strokeWidth?: number;
  }>;
  iconSize?: number;
  children: React.ReactNode;
  pal: Palette;
  onTap: () => void;
}) {
  const Icon = icon;
  return (
    <GPressable
      onPress={onTap}
      accessibilityLabel={label}
      className="flex-1 overflow-hidden rounded-[20px] border"
      style={{
        height: 117,
        backgroundColor: pal.card,
        borderColor: pal.cardBorder,
        borderWidth: 1,
        padding: 12,
      }}
    >
      <View className="flex-row items-center" style={{ gap: 5 }}>
        <Icon size={iconSize ?? 14} color={labelColor} strokeWidth={2} />
        <RNText
          numberOfLines={1}
          style={{ color: labelColor, fontSize: 12, fontWeight: "700" }}
        >
          {label}
        </RNText>
      </View>
      <View className="flex-1">{children}</View>
    </GPressable>
  );
}

function StatValue({
  value,
  pal,
}: {
  value: number;
  pal: Palette;
}) {
  const fmt = useFmt();
  const animated = useCountUp(value);
  return (
    <RNText
      style={{
        color: pal.strong,
        fontSize: 22,
        fontWeight: "800",
        letterSpacing: -0.7,
        marginTop: 10,
      }}
    >
      {fmt.num(Math.round(animated))}
    </RNText>
  );
}

function Unit({ children, pal }: { children: React.ReactNode; pal: Palette }) {
  return (
    <RNText
      style={{
        color: pal.muted,
        fontSize: 12.5,
        fontWeight: "600",
        marginLeft: 4,
      }}
    >
      {children}
    </RNText>
  );
}

// ─── Week chart ─────────────────────────────────────────────────────────────

function WeekSection({
  metric,
  onMetric,
  selDay,
  onSelDay,
  pal,
}: {
  metric: Metric;
  onMetric: (m: Metric) => void;
  selDay: number;
  onSelDay: (d: number) => void;
  pal: Palette;
}) {
  const { t } = useLocale();
  const fmt = useFmt();
  const values = WEEK[metric];
  const goal = WEEK.goals[metric];
  const max = Math.max(...values);
  const hit = values.filter((v) => v >= goal).length;
  const avg = Math.round(values.reduce((s, v) => s + v, 0) / values.length);
  const avgAnim = useCountUp(avg);
  const PLOT_H = 124;

  const metricLabel =
    metric === "steps"
      ? t("fit_avg_steps")
      : metric === "kcal"
        ? t("fit_avg_kcal")
        : t("fit_avg_min");
  const unit =
    metric === "kcal" ? t("fit_kcal") : metric === "min" ? t("fit_min") : "";
  const tabLabel =
    metric === "steps"
      ? t("fit_tab_steps")
      : metric === "kcal"
        ? t("fit_tab_kcal")
        : t("fit_tab_min");
  const goalLabel =
    goal >= 1000 ? `${goal / 1000}k` : String(goal);

  const tabs: { key: Metric; label: string }[] = [
    { key: "steps", label: t("fit_tab_steps") },
    { key: "kcal", label: t("fit_tab_kcal") },
    { key: "min", label: t("fit_tab_min") },
  ];

  return (
    <View
      style={{
        alignSelf: "center",
        width: 312,
        marginTop: 28,
      }}
    >
      <View className="flex-row items-start justify-between">
        <View>
          <RNText
            style={{
              color: pal.strong,
              fontSize: 18,
              fontWeight: "700",
              letterSpacing: -0.3,
            }}
          >
            {t("fit_this_week")}
          </RNText>
          <RNText style={{ color: pal.muted, fontSize: 13, marginTop: 2 }}>
            {fmt.weekRange(WEEK.rangeFrom, WEEK.rangeTo)}{" "}
            {t("fit_goal_hit").replace("{a}", String(hit)).replace("{b}", "7")}
          </RNText>
        </View>
        <View className="items-end">
          <RNText
            style={{
              color: pal.strong,
              fontSize: 22,
              fontWeight: "800",
              letterSpacing: -0.7,
            }}
          >
            {fmt.num(Math.round(avgAnim))}
          </RNText>
          <RNText
            style={{ color: pal.muted, fontSize: 12, marginTop: 1 }}
          >
            {metricLabel}
          </RNText>
        </View>
      </View>

      <View style={{ marginTop: 14 }}>
        <GTabs
          value={metric}
          onValueChange={(v: string) => onMetric(v as Metric)}
          orientation="horizontal"
        >
          <GTabsList
            className="h-[38px] rounded-[13px] p-[3px]"
            style={{ backgroundColor: pal.segBg }}
          >
            <GTabsIndicator
              className="rounded-[10px]"
              style={{ backgroundColor: pal.segActive }}
            />
            {tabs.map(({ key, label }) => (
              <GTabsTrigger key={key} value={key} className="flex-1">
                <GTabsTriggerText
                  style={{
                    color: metric === key ? pal.strong : pal.muted,
                    fontSize: 13.5,
                    fontWeight: metric === key ? "700" : "500",
                  }}
                >
                  {label}
                </GTabsTriggerText>
              </GTabsTrigger>
            ))}
          </GTabsList>
        </GTabs>
      </View>

      <View className="flex-row" style={{ marginTop: 40 }}>
        {/* goal label column */}
        <View className="relative" style={{ width: 28, height: PLOT_H }}>
          <RNText
            style={{
              position: "absolute",
              top: Math.max(
                0,
                PLOT_H - (goal / max) * PLOT_H - 6,
              ),
              color: pal.muted,
              fontSize: 11,
              fontWeight: "600",
            }}
          >
            {goalLabel}
          </RNText>
        </View>
        {/* plot */}
        <View className="relative flex-1" style={{ height: PLOT_H }}>
          <View
            className="absolute"
            style={{
              top: PLOT_H - (goal / max) * PLOT_H,
              left: 0,
              right: 0,
              height: 1,
              backgroundColor: pal.goalLine,
            }}
            accessibilityElementsHidden
          />
          <Animated.View
            key={metric}
            entering={FadeInUp.duration(220)}
            className="absolute inset-0 flex-row"
          >
            {values.map((v, i) => {
              const h = Math.round((v / max) * PLOT_H);
              const isToday = i === 6;
              const isSel = i === selDay;
              const bg = isToday
                ? pal.barToday
                : isSel
                  ? pal.barSelected
                  : v >= goal
                    ? pal.barGoal
                    : pal.bar;
              return (
                <GPressable
                  key={`${metric}-${i}`}
                  className="flex-1"
                  onPress={() => onSelDay(i)}
                  accessibilityLabel={`${tabLabel} ${fmt.num(v)}${
                    unit ? ` ${unit}` : ""
                  }`}
                >
                  <View className="relative" style={{ height: PLOT_H }}>
                    <View
                      className="absolute"
                      style={{
                        bottom: 0,
                        left: "50%",
                        transform: [{ translateX: "-50%" }],
                        width: 22,
                        height: h,
                        borderRadius: 11,
                        backgroundColor: bg,
                      }}
                      accessibilityElementsHidden
                    />
                    {isSel ? (
                      <Animated.View
                        key={selDay}
                        entering={FadeIn.duration(120)}
                        className="absolute items-center justify-center rounded-[8px]"
                        style={{
                          bottom: h + 10,
                          left: "50%",
                          transform: [{ translateX: "-50%" }],
                          height: 24,
                          paddingHorizontal: 8,
                          backgroundColor: pal.bubbleBg,
                        }}
                      >
                        <RNText
                          style={{
                            color: pal.bubbleText,
                            fontSize: 12,
                            fontWeight: "700",
                          }}
                        >
                          {fmt.num(v)}
                          {unit ? ` ${unit}` : ""}
                        </RNText>
                      </Animated.View>
                    ) : null}
                  </View>
                </GPressable>
              );
            })}
          </Animated.View>
        </View>
      </View>
      <View className="flex-row" style={{ marginTop: 8, paddingLeft: 28 }}>
        {values.map((_, i) => (
          <View
            key={i}
            className="flex-1 items-center"
            accessibilityElementsHidden
          >
            <RNText
              style={{
                color: i === 6 ? pal.accent : pal.muted,
                fontSize: 12,
                fontWeight: i === 6 ? "700" : "500",
              }}
            >
              {fmt.dayLetter(WEEK.rangeFrom, i)}
            </RNText>
          </View>
        ))}
      </View>

    </View>
  );
}

// ─── Workouts ───────────────────────────────────────────────────────────────

const KIND_STYLE: Record<Workout["kind"], { icon: typeof Bike }> = {
  run: { icon: Footprints },
  ride: { icon: Bike },
  strength: { icon: Dumbbell },
};

function Sparkline({
  kind,
  color,
}: {
  kind: Workout["kind"];
  color: string;
}) {
  const p = SPARK_PATHS[kind];
  return (
    <Svg
      width={48}
      height={28}
      viewBox="0 0 48 28"
      accessibilityElementsHidden
    >
      <Path
        d={p.d}
        stroke={color}
        strokeWidth={1}
        fill="none"
        opacity={0.9}
      />
      <Circle cx={p.s[0]} cy={p.s[1]} r={2.6} fill={color} />
      <Circle cx={p.e[0]} cy={p.e[1]} r={3.2} fill={color} />
    </Svg>
  );
}

function WorkoutRow({
  w,
  i,
  pal,
  on,
}: {
  w: Workout;
  i: number;
  pal: Palette;
  on: Actions;
}) {
  const { t } = useLocale();
  const fmt = useFmt();
  const { icon: Icon } = KIND_STYLE[w.kind];
  const color =
    w.kind === "run" ? pal.rowRun : w.kind === "ride" ? pal.rowRide : pal.rowStrength;
  const soon = () => Alert.alert(t("app_name"), t("coming_soon"));
  const dayLabel = w.dayKey.startsWith("fit_")
    ? t(w.dayKey)
    : fmt.weekdayLong(w.dayKey);

  return (
    <GPressable
      onPress={() => {
        if (on.onWorkoutTap) on.onWorkoutTap(w);
        else soon();
      }}
      accessibilityLabel={`${w.title}, ${dayLabel}, ${w.time}, ${w.minutes} ${t("fit_min")}, ${w.kcal} ${t("fit_kcal")}`}
      className="flex-row items-center"
      style={{
        height: 73,
        borderTopWidth: i > 0 ? 1 : 0,
        borderTopColor: pal.divider,
      }}
    >
      <View
        className="items-center justify-center rounded-[15px]"
        style={{
          width: 46,
          height: 46,
          backgroundColor:
            w.kind === "run"
              ? pal.tint15
              : w.kind === "ride"
                ? pal.tint15Cyan
                : pal.tint15Green,
        }}
      >
        <Icon size={22} color={color} strokeWidth={2.2} />
      </View>
      <View className="flex-1" style={{ marginLeft: 12 }}>
        <RNText
          numberOfLines={1}
          style={{
            color: pal.strong,
            fontSize: 16,
            fontWeight: "600",
            letterSpacing: -0.2,
          }}
        >
          {w.title}
        </RNText>
        <RNText
          style={{ color: pal.muted, fontSize: 13, marginTop: 2 }}
        >
          {dayLabel}, {w.time}
        </RNText>
      </View>
      <Sparkline kind={w.kind} color={color} />
      <View className="items-end" style={{ marginLeft: 20 }}>
        <View className="flex-row items-baseline">
          <RNText
            style={{
              color: pal.strong,
              fontSize: 16,
              fontWeight: "700",
              letterSpacing: -0.3,
            }}
          >
            {w.kcal}
          </RNText>
          <RNText
            style={{ color: pal.muted, fontSize: 12, fontWeight: "500", marginLeft: 3 }}
          >
            {t("fit_kcal")}
          </RNText>
        </View>
        <RNText style={{ color: pal.muted, fontSize: 13, marginTop: 2 }}>
          {w.minutes} {t("fit_min")}
        </RNText>
      </View>
    </GPressable>
  );
}

// ─── Screen ─────────────────────────────────────────────────────────────────

export default function FitnessTodayPattern({ data, on = {} }: Props) {
  const pal = usePalette();
  const { t } = useLocale();
  const fmt = useFmt();
  const insets = useSafeAreaInsets();
  const [metric, setMetric] = useState<Metric>("steps");
  const [selDay, setSelDay] = useState(6); // today (Sun)

  const soon = () => Alert.alert(t("app_name"), t("coming_soon"));
  void data;

  return (
    <View className="flex-1" style={{ backgroundColor: pal.pageBg }}>
      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingBottom: insets.bottom + 24,
        }}
      >
        {/* header */}
        <View
          className="flex-row items-center justify-between px-5"
          style={{ paddingTop: insets.top + 20, paddingRight: 20 }}
        >
          <View>
            <RNText
              style={{
                color: pal.muted,
                fontSize: 12,
                fontWeight: "700",
                letterSpacing: 0.9,
              }}
            >
              {fmt.eyebrowDate(WEEK.rangeTo)}
            </RNText>
            <RNText
              style={{
                color: pal.strong,
                fontSize: 36,
                fontWeight: "800",
                letterSpacing: -1.2,
                lineHeight: 42,
                marginTop: 1,
              }}
            >
              {t("fit_today")}
            </RNText>
          </View>
          <View className="flex-row items-center" style={{ gap: 10 }}>
            <View
              className="flex-row items-center justify-center rounded-full"
              style={{
                height: 36,
                paddingHorizontal: 10,
                backgroundColor: pal.accentTint,
                gap: 6,
              }}
            >
              <Flame size={14} color={pal.accent} strokeWidth={2.2} />
              <RNText
                style={{
                  color: pal.accent,
                  fontSize: 13.5,
                  fontWeight: "700",
                }}
              >
                {t("fit_streak").replace("{n}", "12")}
              </RNText>
            </View>
            <GPressable
              onPress={soon}
              accessibilityLabel="Your profile"
              className="items-center justify-center rounded-full"
              style={{
                width: 42,
                height: 42,
                backgroundColor: pal.avatarBg,
              }}
            >
              <RNText
                style={{ color: "#FFFFFF", fontSize: 13, fontWeight: "700" }}
              >
                MC
              </RNText>
            </GPressable>
          </View>
        </View>

        {/* activity rings */}
        <RingsCard pal={pal} />

        {/* stat cards */}
        <View
          className="flex-row px-5"
          style={{ marginTop: 20, gap: 10 }}
        >
          <StatCard
            label={t("fit_steps")}
            labelColor={pal.steps}
            icon={Footprints}
            iconSize={14}
            pal={pal}
            onTap={soon}
          >
            <StatValue value={8412} pal={pal} />
          </StatCard>
          <StatCard
            label={t("fit_heart")}
            labelColor={pal.heart}
            icon={Heart}
            iconSize={14}
            pal={pal}
            onTap={soon}
          >
            <View className="flex-row items-baseline" style={{ marginTop: 10 }}>
              <StatValue value={72} pal={pal} />
              <Unit pal={pal}>{t("fit_bpm")}</Unit>
            </View>
          </StatCard>
          <StatCard
            label={t("fit_sleep")}
            labelColor={pal.sleep}
            icon={Moon}
            iconSize={14}
            pal={pal}
            onTap={soon}
          >
            <View className="flex-row items-baseline" style={{ marginTop: 10 }}>
              <StatValue value={7} pal={pal} />
              <Unit pal={pal}>{t("fit_h")}</Unit>
              <StatValue value={24} pal={pal} />
              <Unit pal={pal}>{t("fit_m")}</Unit>
            </View>
            <View
              className="flex-row items-center justify-between"
              style={{ marginTop: 14 }}
            >
              <RNText style={{ color: pal.muted, fontSize: 10.5, fontWeight: "500" }}>
                11:42
              </RNText>
              <RNText style={{ color: pal.muted, fontSize: 10.5, fontWeight: "500" }}>
                7:06
              </RNText>
            </View>
          </StatCard>
        </View>

        {/* this week */}
        <WeekSection
          metric={metric}
          onMetric={setMetric}
          selDay={selDay}
          onSelDay={setSelDay}
          pal={pal}
        />

        {/* recent workouts */}
        <View style={{ marginHorizontal: 20, marginTop: 28 }}>
          <View className="flex-row items-center justify-between">
            <RNText
              style={{
                color: pal.strong,
                fontSize: 20,
                fontWeight: "700",
                letterSpacing: -0.4,
              }}
            >
              {t("fit_workouts")}
            </RNText>
            <GPressable
              onPress={() => {
                if (on.onSeeAll) on.onSeeAll();
                else soon();
              }}
              accessibilityLabel={t("fit_see_all")}
            >
              <RNText
                style={{
                  color: pal.accent,
                  fontSize: 14.5,
                  fontWeight: "600",
                }}
              >
                {t("fit_see_all")}
              </RNText>
            </GPressable>
          </View>
          <View
            className="overflow-hidden rounded-[24px] border"
            style={{
              marginTop: 12,
              backgroundColor: pal.card,
              borderColor: pal.cardBorder,
              borderWidth: 1,
              paddingHorizontal: 16,
              paddingVertical: 4,
            }}
          >
            {WORKOUTS.map((w, i) => (
              <WorkoutRow key={w.id} w={w} i={i} pal={pal} on={on} />
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}
