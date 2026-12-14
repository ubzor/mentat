/**
 * "Health log" — the Health tab on REAL data (stage 0011).
 *
 * Stage 0009 rebuilt the gluestack "Medication reminders" pattern screen
 * as a faithful native reconstruction (sample data, reference palette,
 * med-shape glyphs — the recorded reference lives in
 * `docs/stages/0009-health-medication-reminders/task.md`). Stage 0011
 * reworks that file IN PLACE, the same way stage 0006 reworked
 * `nutrition-log.tsx`: the screen now runs on the user's real data —
 *
 *  - a Food-style **7-day week strip** (last day = today, tap to switch);
 *  - three daily sections in the user's routine order:
 *      Утро            — weight → blood pressure → pulse → meds
 *      За 2 часа до сна — meds
 *      Перед сном      — blood pressure → pulse → meds
 *  - **vitals rows** (blood pressure = 2 numbers, pulse = 1, weight = 1)
 *    as ONE line: icon + name + the value pinned to the right edge. An
 *    UNRECORDED vital on an editable day sits in an inline one-line
 *    input (BP = "sys / dia" fields) with an OK button: type → OK → the
 *    local-first logVital (outbox → server) + the top toast; out-of-
 *    range input → the validation message as a top toast. Once saved
 *    the form is GONE — a recorded vital shows the plain value on the
 *    greenish "saved" background tint and a tap does nothing (the
 *    value is final). Weight shows the delta vs. the previous
 *    measurement (red ▲ up / green ▼ down + the difference);
 *  - **med rows** in the stage-0009 MedRow design (glyph chip, name,
 *    "N tablets · dose", planned-time chip, taken/pending states,
 *    plus-circle = mark taken, emerald check = undo);
 *  - the **med regimen is user-managed**: each section has a dashed
 *    "Add medication" row; tapping a med row opens its edit form
 *    (name / qty / unit / dose / time + Delete);
 *  - the **"late evening" rule**: while the local time is < 06:00 the
 *    evening + bedtime sections of the PREVIOUS day stay editable — a
 *    late night's doses and measurements belong to the previous day
 *    (the user goes to bed after midnight).
 *
 * Data/Actions contract (stage-6 convention): the screen receives
 * `Data` (7 days + the regimen + the lateEvening flag) mapped from the
 * local `health_entries` / `meds` DB rows by `rowsToData`, and writes
 * back through the local-first data layer (`on*` actions, see
 * `src/app/(tabs)/health.tsx`). On its own (no `data`/`on`) it runs on a
 * small SAMPLE with unwired actions → the app's "coming soon" alert.
 *
 * Kept from the stage-0009 reconstruction: the reference's own emerald
 * palette (hardcoded light/dark, the hero's dark-emerald idea replaced
 * by plain surfaces), the med-shape SVG glyphs (capsule / tablet /
 * inhaler / bottle), the SectionHeader and the MedRow visual language.
 * Dropped: the Refills card, the out-of-stock banner, the next-dose
 * countdown card, the streak pill, the hero progress ring, the bell.
 *
 * react-native-svg for the med-shape glyphs; Reanimated for the
 * accordion clip + the day-switch fade; gluestack-ui v5 components
 * (GButton, GInput, GPressable, GToast) where they can express the
 * reference.
 */
import {
  GButton,
  GInput,
  GInputField,
  GPressable,
  GToast,
  GToastTitle,
  useGToast,
} from "@/components/ui/gluestack";
import { useLocale } from "@/i18n";
import { useAppScheme } from "@/store/theme";
import type { HealthEntry, Med } from "@mentat/db";
import React, { useCallback, useMemo, useState } from "react";
import {
  Alert,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text as RNText,
  TextInput,
  View,
  type TextStyle,
  type ViewStyle,
  type ScrollViewInstance,
  type ViewInstance,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Gauge,
  HeartPulse,
  Moon,
  MoonStar,
  Plus,
  Scale,
  Sunrise,
  Trash2,
  type LucideIcon,
  X,
} from "lucide-react-native";
import Animated, {
  FadeInDown,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withSpring,
  type WithSpringConfig,
} from "react-native-reanimated";
import { Circle, Path, Rect, Svg } from "react-native-svg";

// ─── Palette ────────────────────────────────────────────────────────────────
// The stage-0009 reference screen ships its own identity (stage decision) —
// hardcoded light/dark values of the reference's own palette; the screen
// themes itself and works in both app themes.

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
    danger: dark ? "#FCA5A5" : "#DC2626",
    amber: "#F59E0B",
    plusCircleBorder: dark ? "#565B65" : "#A4A9B3",
    // med time-chip / icon text colours (full med colour in dark, dark
    // variants in light — recorded from the stage-0009 reference preview)
    medText: {
      red: dark ? "#EF4444" : "#AC3131",
      violet: dark ? "#8B5CF6" : "#6442B1",
      amber: dark ? "#F59E0B" : "#B07208",
      sky: dark ? "#0EA5E9" : "#0A77A8",
      teal: dark ? "#14B8A6" : "#0E8478",
      orange: dark ? "#F97316" : "#B35310",
    } as Record<MedColorKey, string>,
  };
}

// ─── Types & contract ───────────────────────────────────────────────────────

export type HealthSlot = "morning" | "evening" | "bedtime";
export type VitalKind = "bp" | "pulse" | "weight";
type MedColorKey = "red" | "violet" | "amber" | "sky" | "teal" | "orange";
type MedShapeKind = "capsule" | "tablet" | "inhaler" | "bottle";
export type MedUnit = "tablet" | "capsule" | "puff" | "drop";

const MED_COLORS: Record<MedColorKey, string> = {
  red: "#EF4444",
  violet: "#8B5CF6",
  amber: "#F59E0B",
  sky: "#0EA5E9",
  teal: "#14B8A6",
  orange: "#F97316",
};

/** The user's scheduled-dose list (the regimen). */
export interface MedDef {
  id: string;
  name: string;
  qty: number;
  unit: MedUnit;
  amount: string | null;
  slot: HealthSlot;
  /** planned time "HH:MM" (24 h) — orders rows within the slot */
  time: string;
}

export interface VitalRecord {
  /** the health_entries row id (used to delete / clear a value) */
  id: string;
  kind: VitalKind;
  systolic: number | null;
  diastolic: number | null;
  bpm: number | null;
  weightKg: number | null;
  /** ISO datetime of the last recording */
  recordedAt: string | null;
}

/** A "dose taken" event row for the day. */
export interface DoseRecord {
  id: string;
  medId: string;
  medName: string;
  recordedAt: string | null;
}

export interface SlotData {
  vitals: Partial<Record<VitalKind, VitalRecord>>;
  doses: DoseRecord[];
}

export interface HealthDay {
  iso: string;
  date: Date;
  morning: SlotData;
  evening: SlotData;
  bedtime: SlotData;
}

export type Data = {
  /** 7 days, today LAST (the Food convention) */
  days: HealthDay[];
  todayIndex: number;
  /** the user's regimen (all slots) */
  meds: MedDef[];
  /** true while local time < 06:00 — yesterday's evening/bedtime stay
      editable (a late night belongs to the previous day) */
  lateEvening: boolean;
};

export type VitalPatch = {
  systolic?: number;
  diastolic?: number;
  bpm?: number;
  weightKg?: number;
};

export type MedInput = {
  /** present = update the existing regimen row */
  id?: string;
  name: string;
  qty: number;
  unit: MedUnit;
  amount: string | null;
  slot: HealthSlot;
  time: string;
};

export type Actions = {
  /** Save a vital for (date, slot) — upserts the slot row. */
  onVitalSave?: (
    kind: VitalKind,
    date: string,
    slot: HealthSlot,
    values: VitalPatch,
  ) => void;
  /** Mark a dose taken for (date, med) — upserts the dose event. */
  onDoseTaken?: (date: string, med: MedDef) => void;
  /** Undo a dose (the event row id). */
  onDoseUndo?: (eventId: string) => void;
  /** Add (no id) or update (id) a regimen row. */
  onMedSave?: (med: MedInput) => void;
  /** Delete a regimen row. */
  onMedDelete?: (id: string) => void;
};

type Props = { data?: Data; on?: Actions };

// ─── Constants ──────────────────────────────────────────────────────────────

/** The "late evening" cutoff: while local time < 06:00 the previous
    day's evening + bedtime sections stay editable. */
const LATE_EVENING_HOUR = 6;

const SLOTS: HealthSlot[] = ["morning", "evening", "bedtime"];

/**
 * The user's routine: which vitals live in which slot, in display order
 * (утро — weight, bp, pulse; перед сном — bp, pulse; evening — none).
 */
const VITALS_BY_SLOT: Record<HealthSlot, VitalKind[]> = {
  morning: ["weight", "bp", "pulse"],
  evening: [],
  bedtime: ["bp", "pulse"],
};

const SECTION_META: Record<HealthSlot, { icon: LucideIcon; titleKey: string }> = {
  morning: { icon: Sunrise, titleKey: "med_morning" },
  evening: { icon: MoonStar, titleKey: "health_evening_2h" },
  bedtime: { icon: Moon, titleKey: "health_bedtime" },
};

const VITAL_META: Record<
  VitalKind,
  { labelKey: string; unitKey: string; icon: LucideIcon; color: string }
> = {
  bp: { labelKey: "health_bp", unitKey: "health_mmhg", icon: Gauge, color: "#0EA5E9" },
  pulse: { labelKey: "health_pulse", unitKey: "health_bpm", icon: HeartPulse, color: "#EF4444" },
  weight: { labelKey: "health_weight", unitKey: "health_kg", icon: Scale, color: "#8B5CF6" },
};

const UNITS: MedUnit[] = ["tablet", "capsule", "puff", "drop"];

const SPRING: WithSpringConfig = { damping: 18, stiffness: 220, mass: 0.8 };

// ─── Dates & formatting ─────────────────────────────────────────────────────

/** Local-time "YYYY-MM-DD". */
export function localIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Local-time "HH:MM" (24 h). */
export function hm(d: Date): string {
  return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
}

/** The real 7-day window: the six previous days + today (last). */
export function buildHealthWeek(now: Date = new Date()): HealthDay[] {
  const days: HealthDay[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    days.push({
      iso: localIso(d),
      date: d,
      morning: { vitals: {}, doses: [] },
      evening: { vitals: {}, doses: [] },
      bedtime: { vitals: {}, doses: [] },
    });
  }
  return days;
}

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

function useFmt() {
  const { locale } = useLocale();
  const tag = locale === "ru" ? "ru-RU" : "en-US";
  return useMemo(() => {
    const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
    return {
      /** "Вторник, 14 декабря" / "Tuesday, December 14" (title case;
          uppercased by textTransform like the stage-0009 eyebrow).
          ru: day+month in ONE toLocaleDateString call so ICU emits the
          genitive month ("14 декабря"). */
      eyebrow: (d: Date) =>
        tag === "ru-RU"
          ? `${cap(d.toLocaleDateString(tag, { weekday: "long" }))}, ${d.toLocaleDateString(tag, { day: "numeric", month: "long" })}`
          : `${cap(d.toLocaleDateString(tag, { weekday: "long" }))}, ${d.toLocaleDateString(tag, { month: "long" })} ${d.getDate()}`,
      weekday: (d: Date) => d.toLocaleDateString(tag, { weekday: "long" }),
      shortDay: (d: Date) =>
        d.toLocaleDateString(tag, { weekday: "short" }).replace(".", ""),
      num1: (n: number) =>
        n.toLocaleString(tag, { maximumFractionDigits: 1 }),
    };
  }, [tag]);
}

// ─── Contract helpers ───────────────────────────────────────────────────────

function medRowToDef(r: Med): MedDef {
  return {
    id: r.id,
    name: r.name,
    qty: r.qty,
    unit: r.unit,
    amount: r.amount,
    slot: r.slot,
    time: r.time,
  };
}

/**
 * Maps local `meds` + `health_entries` rows into the screen data: the
 * 7-day window (older rows fall outside and are not shown), vitals and
 * dose events grouped by day + slot, the regimen as MedDef[].
 *
 * `now` is the WINDOW ANCHOR — "today" per the caller (the route passes
 * the stage-0012 `useToday()` local-midnight value so the window slides
 * at midnight; standalone/sample callers pass nothing = the wall clock).
 * `lateEvening` is a wall-clock property ("is it currently before
 * local 06:00"), so it is evaluated from `new Date()`, NOT from the
 * anchor — the anchor is midnight by definition and its hours read 0
 * all day.
 */
export function rowsToData(
  rows: HealthEntry[],
  medRows: Med[],
  now: Date = new Date(),
): Data {
  const days = buildHealthWeek(now);
  const byIso = new Map(days.map((d) => [d.iso, d]));
  for (const r of rows) {
    const day = byIso.get(r.date);
    if (!day) continue;
    const slot = day[r.slot];
    if (r.kind === "bp" || r.kind === "pulse" || r.kind === "weight") {
      slot.vitals[r.kind] = {
        id: r.id,
        kind: r.kind,
        systolic: r.systolic,
        diastolic: r.diastolic,
        bpm: r.bpm,
        weightKg: r.weightKg,
        recordedAt: r.recordedAt,
      };
    } else {
      slot.doses.push({
        id: r.id,
        medId: r.medId ?? "",
        medName: r.medName ?? "",
        recordedAt: r.recordedAt,
      });
    }
  }
  return {
    days,
    todayIndex: days.length - 1,
    meds: medRows.map(medRowToDef),
    lateEvening: new Date().getHours() < LATE_EVENING_HOUR,
  };
}

/** Expected items for the day (vitals constants + the current regimen). */
export function dayExpected(day: HealthDay, meds: MedDef[]): number {
  return SLOTS.reduce(
    (n, s) => n + VITALS_BY_SLOT[s].length + meds.filter((m) => m.slot === s).length,
    0,
  );
}

/** Filled items for the day (recorded vitals + taken doses). */
export function dayFilled(day: HealthDay, meds: MedDef[]): number {
  return SLOTS.reduce((n, s) => {
    const sd = day[s];
    return (
      n +
      VITALS_BY_SLOT[s].filter((k) => sd.vitals[k] != null).length +
      sd.doses.length
    );
  }, 0);
}

/**
 * The nearest weight measurement strictly BEFORE `index` within the
 * 7-day window (weight is a morning-only vital). Feeds the weight
 * row's "delta vs. the previous measurement".
 */
export function weightBefore(days: HealthDay[], index: number): number | null {
  for (let i = index - 1; i >= 0; i--) {
    const w = days[i].morning.vitals.weight?.weightKg;
    if (w != null) return w;
  }
  return null;
}

/** Deterministic med-shape + colour per regimen row id. */
function medVisual(id: string): { shape: MedShapeKind; colorKey: MedColorKey } {
  let h = 0;
  for (let i = 0; i < id.length; i++) h = (h * 31 + id.charCodeAt(i)) >>> 0;
  const shapes: MedShapeKind[] = ["capsule", "tablet", "inhaler", "bottle"];
  const colors: MedColorKey[] = ["red", "violet", "amber", "sky", "teal", "orange"];
  return { shape: shapes[h % shapes.length], colorKey: colors[(h >> 3) % colors.length] };
}

// ─── Sample data (standalone dev mode: no `data`/`on` props) ────────────────

const SAMPLE: Data = (() => {
  const now = new Date();
  const days = buildHealthWeek(now);
  const meds: MedDef[] = [
    { id: "sample-levo", name: "Levothyroxine", qty: 1, unit: "tablet", amount: "50 mcg", slot: "morning", time: "07:00" },
    { id: "sample-atorva", name: "Atorvastatin", qty: 1, unit: "capsule", amount: "20 mg", slot: "evening", time: "20:30" },
    { id: "sample-omega", name: "Omega 3", qty: 1, unit: "capsule", amount: "1000 mg", slot: "bedtime", time: "23:30" },
  ];
  const y = days[5];
  y.morning.vitals.weight = { id: "s1", kind: "weight", systolic: null, diastolic: null, bpm: null, weightKg: 74.5, recordedAt: `${y.iso}T07:05:00` };
  y.morning.vitals.bp = { id: "s2", kind: "bp", systolic: 128, diastolic: 82, bpm: null, weightKg: null, recordedAt: `${y.iso}T07:10:00` };
  y.morning.vitals.pulse = { id: "s3", kind: "pulse", systolic: null, diastolic: null, bpm: 68, weightKg: null, recordedAt: `${y.iso}T07:10:00` };
  y.morning.doses.push({ id: "s4", medId: "sample-levo", medName: "Levothyroxine", recordedAt: `${y.iso}T07:02:00` });
  y.evening.doses.push({ id: "s5", medId: "sample-atorva", medName: "Atorvastatin", recordedAt: `${y.iso}T20:31:00` });
  y.bedtime.vitals.bp = { id: "s6", kind: "bp", systolic: 134, diastolic: 86, bpm: null, weightKg: null, recordedAt: `${y.iso}T23:05:00` };
  y.bedtime.doses.push({ id: "s7", medId: "sample-omega", medName: "Omega 3", recordedAt: `${y.iso}T23:32:00` });
  const t = days[6];
  t.morning.vitals.weight = { id: "s8", kind: "weight", systolic: null, diastolic: null, bpm: null, weightKg: 74.3, recordedAt: `${t.iso}T07:02:00` };
  t.morning.doses.push({ id: "s9", medId: "sample-levo", medName: "Levothyroxine", recordedAt: `${t.iso}T07:01:00` });
  return { days, todayIndex: days.length - 1, meds, lateEvening: now.getHours() < LATE_EVENING_HOUR };
})();

// ─── Med shape glyphs (stage-0009 reference shapes, viewBox 0 0 52 28) ─────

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
    <Svg width={width} height={height} viewBox="0 0 52 28" accessibilityElementsHidden>
      {shape === "capsule" ? (
        <>
          <Rect x={1.5} y={1.5} width={49} height={25} rx={12.5} {...base} />
          <Path d="M26 2 V 26" stroke={color} strokeWidth={1.8} opacity={0.65} fill="none" />
        </>
      ) : null}
      {shape === "tablet" ? (
        <>
          <Circle cx={26} cy={14} r={12.5} {...base} />
          <Path d="M19 14 H 33" stroke={color} strokeWidth={1.8} strokeLinecap="round" fill="none" />
        </>
      ) : null}
      {shape === "inhaler" ? (
        <>
          <Rect x={17} y={3} width={18} height={22} rx={4.5} {...base} />
          <Rect x={20.5} y={18} width={11} height={4.5} rx={1.8} fill={color} opacity={0.7} />
        </>
      ) : null}
      {shape === "bottle" ? (
        <>
          <Path d="M17 4 H 35 L 37 21 Q 26 27 15 21 Z" {...base} strokeLinejoin="round" />
          <Path d="M18 9 H 34" stroke={color} strokeWidth={1.6} strokeLinecap="round" opacity={0.6} fill="none" />
        </>
      ) : null}
    </Svg>
  );
}

// ─── Week strip (the Food pattern's day tabs, health dot semantics) ────────

/** Dot states: nothing planned/recorded → faint; fully done → emerald;
    in progress → amber. */
function dayDot(day: HealthDay, meds: MedDef[], pal: Palette): string {
  const expected = dayExpected(day, meds);
  const filled = dayFilled(day, meds);
  if (filled === 0) return pal.faint;
  if (expected > 0 && filled >= expected) return "#10B981";
  return pal.amber;
}

function WeekStrip({
  pal,
  days,
  meds,
  selected,
  onSelect,
}: {
  pal: Palette;
  days: HealthDay[];
  meds: MedDef[];
  selected: number;
  onSelect: (i: number) => void;
}) {
  const fmt = useFmt();
  return (
    <View className="flex-row gap-1">
      {days.map((d, i) => {
        const active = i === selected;
        return (
          <GButton
            key={d.iso}
            size="icon"
            onPress={() => onSelect(i)}
            accessibilityLabel={fmt.weekday(d.date)}
            accessibilityState={{ selected: active }}
            className="h-[58px] flex-1 flex-col gap-0 rounded-xl items-center justify-center"
            style={{
              backgroundColor: active ? pal.emeraldTint : "transparent",
              borderWidth: 1,
              borderColor: active ? pal.emeraldTint : "transparent",
            }}
          >
            <RNText
              style={{
                fontSize: 11,
                fontWeight: "500",
                color: active ? pal.strong : pal.muted,
              }}
            >
              {fmt.shortDay(d.date)}
            </RNText>
            <RNText
              style={{
                fontSize: 16,
                fontWeight: "700",
                color: active ? pal.strong : pal.muted,
                marginTop: 1,
              }}
            >
              {String(d.date.getDate())}
            </RNText>
            <View
              style={{
                width: 5,
                height: 5,
                borderRadius: 3,
                backgroundColor: dayDot(d, meds, pal),
                marginTop: 4,
              }}
              accessibilityElementsHidden
            />
          </GButton>
        );
      })}
    </View>
  );
}

// ─── Section header (stage-0009 design, no range text) ─────────────────────

function SectionHeader({
  icon: Icon,
  title,
  taken,
  total,
  pal,
}: {
  icon: LucideIcon;
  title: string;
  taken: number;
  total: number;
  pal: Palette;
}) {
  const complete = total > 0 && taken === total;
  const pct = total > 0 ? (taken / total) * 100 : 0;
  return (
    <View>
      {/* paddingLeft/Right: the section icon aligns with the row icon
          chips (12 dp from the content edge), the counter with the
          rows' right controls */}
      <View
        className="flex-row items-center"
        style={{ height: 30, gap: 9, paddingLeft: 12, paddingRight: 12 }}
      >
        <View
          className="items-center justify-center rounded-[10px]"
          style={{ width: 30, height: 30, backgroundColor: pal.emeraldTint }}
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

// ─── Vital row (icon + name + the value pinned to the right edge) ─────────

/** The value line for a recorded vital ("128/82 мм рт. ст.", "68 уд/мин"). */
function vitalValue(kind: VitalKind, v: VitalRecord, t: (k: string) => string, fmt: ReturnType<typeof useFmt>): { main: string; unit: string } {
  if (kind === "bp")
    return { main: `${v.systolic ?? "–"}/${v.diastolic ?? "–"}`, unit: t("health_mmhg") };
  if (kind === "pulse") return { main: String(v.bpm ?? "–"), unit: t("health_bpm") };
  return { main: v.weightKg != null ? fmt.num1(v.weightKg) : "–", unit: t("health_kg") };
}

/**
 * One-line vital row: [icon chip] [name] … [value].
 *
 * The value has two faces:
 *  - UNRECORDED on an editable day: an inline one-line input
 *    (BP = "sys / dia" fields, pulse / weight = one field) with an OK
 *    button — type → OK → `onSave` (the local-first logVital → the sync
 *    outbox → the server) and the screen's top toast; out-of-range
 *    input calls `onInvalid(message)` → the message as a top toast (the
 *    app's error-notification idiom). Once saved the form is GONE for
 *    good — a recorded row never shows the input again and a tap does
 *    nothing (the user's 2026-12-14 round-4 decision).
 *  - RECORDED: the plain value shows pinned to the right edge
 *    ("74,5 кг", "125/80 мм рт. ст.") with the greenish "saved"
 *    background tint (NO green border — it drew too much attention,
 *    round 4).
 *
 * Weight additionally shows the delta vs. the previous measurement
 * (`prevWeightKg`): red ▲ up / green ▼ down + the difference.
 *
 * On a READ-ONLY day: recorded row = the tinted value line; not
 * recorded = "—". (The stage-0011 accordion form is long gone —
 * replaced by this inline form in round 2.)
 */
function VitalRow({
  kind,
  record,
  editable,
  prevWeightKg,
  pal,
  onSave,
  onInvalid,
  onFieldFocus,
}: {
  kind: VitalKind;
  record: VitalRecord | undefined;
  editable: boolean;
  /** the previous weight measurement, kg (weight rows only) */
  prevWeightKg?: number | null;
  pal: Palette;
  onSave: (values: VitalPatch) => void;
  /** out-of-range input → the screen shows the message as a top toast */
  onInvalid: (message: string) => void;
  onFieldFocus: (pageY: number, height: number) => void;
}) {
  const { t } = useLocale();
  const fmt = useFmt();
  const meta = VITAL_META[kind];
  const Icon = meta.icon;

  // Inline input state: `null` = "untouched" → the field FOLLOWS the
  // recorded value (a recorded value thus shows in the field, pinned to
  // the right edge); once the user edits it, the user's text wins until
  // the next save. No sync effect needed — the display is derived.
  const [sysStr, setSysStr] = useState<string | null>(null);
  const [diaStr, setDiaStr] = useState<string | null>(null);
  const [bpmStr, setBpmStr] = useState<string | null>(null);
  const [kgStr, setKgStr] = useState<string | null>(null);
  const sysValue = sysStr ?? (record?.systolic != null ? String(record.systolic) : "");
  const diaValue = diaStr ?? (record?.diastolic != null ? String(record.diastolic) : "");
  const bpmValue = bpmStr ?? (record?.bpm != null ? String(record.bpm) : "");
  const kgValue = kgStr ?? (record?.weightKg != null ? fmt.num1(record.weightKg) : "");

  const rowRef = React.useRef<ViewInstance>(null);
  const focus = () => {
    rowRef.current?.measureInWindow((_x, y, _w, h) => onFieldFocus(y, h));
  };

  const submit = () => {
    if (kind === "bp") {
      const s = parseInt(sysValue, 10);
      const d = parseInt(diaValue, 10);
      if (!Number.isFinite(s) || !Number.isFinite(d) || s < 50 || s > 300 || d < 30 || d > 200) {
        onInvalid(t("health_bp_invalid"));
        return;
      }
      onSave({ systolic: s, diastolic: d });
    } else if (kind === "pulse") {
      const b = parseInt(bpmValue, 10);
      if (!Number.isFinite(b) || b < 20 || b > 300) {
        onInvalid(t("health_pulse_invalid"));
        return;
      }
      onSave({ bpm: b });
    } else {
      const w = parseFloat(kgValue.replace(",", "."));
      if (!Number.isFinite(w) || w < 20 || w > 400) {
        onInvalid(t("health_weight_invalid"));
        return;
      }
      onSave({ weightKg: +w.toFixed(1) });
    }
    // saved → the form collapses (the row becomes the recorded state),
    // the keyboard goes away
    setSysStr(null);
    setDiaStr(null);
    setBpmStr(null);
    setKgStr(null);
    Keyboard.dismiss();
  };

  const recorded = record != null;
  const value = recorded ? vitalValue(kind, record, t, fmt) : null;
  // The form shows only while the vital is UNRECORDED on an editable
  // day; once saved the row is the plain value line forever (round 4:
  // subsequent taps must NOT reopen the form).
  const showForm = editable && !recorded;

  // Weight delta vs. the previous measurement (null = nothing to show:
  // not a weight row / no previous measurement / value unchanged).
  let weightDelta: number | null = null;
  if (kind === "weight" && recorded && record.weightKg != null && prevWeightKg != null) {
    weightDelta = Math.round((record.weightKg - prevWeightKg) * 10) / 10;
    if (weightDelta === 0) weightDelta = null;
  }

  const inputStyle: TextStyle = {
    height: 40,
    borderRadius: 12,
    backgroundColor: pal.chip,
    borderWidth: 1,
    borderColor: pal.chipBorder,
    color: pal.strong,
    fontSize: 15,
    fontWeight: "600",
    textAlign: "center",
    padding: 0,
  };

  const okButton = (
    <GPressable
      onPress={submit}
      accessibilityLabel={t("health_ok")}
      className="items-center justify-center rounded-[12px]"
      style={{
        height: 40,
        paddingHorizontal: 16,
        backgroundColor: "#10B981",
        ...sh("#10B981", 0.4, 14, 8),
        elevation: 4,
      }}
    >
      <RNText style={{ color: "#FFFFFF", fontSize: 13.5, fontWeight: "800" }}>
        {t("health_ok")}
      </RNText>
    </GPressable>
  );

  return (
    <View
      ref={rowRef}
      style={{
        borderRadius: 20,
        overflow: "hidden",
        // "saved" state: the greenish background tint only — the emerald
        // border was dropped in round 4 (drew too much attention)
        backgroundColor: recorded ? pal.emeraldTint : pal.row,
        borderWidth: 1,
        borderColor: pal.rowBorder,
        opacity: !recorded && !editable ? 0.6 : 1,
        ...(!pal.dark ? pal.rowShadow : {}),
        elevation: pal.dark ? 0 : 2,
      }}
    >
      <View
        className="flex-row items-center"
        style={{ height: 64, paddingLeft: 12, paddingRight: 12, gap: 12 }}
        accessibilityLabel={
          recorded && value
            ? `${t(meta.labelKey)}: ${value.main} ${value.unit}`
            : t(meta.labelKey)
        }
      >
        {/* icon chip — offset from the row edge (the stage-0011 padding fix) */}
        <View
          className="items-center justify-center rounded-[14px]"
          style={{
            width: 44,
            height: 44,
            backgroundColor: tint(meta.color, pal.dark ? 0.22 : 0.16),
          }}
          accessibilityElementsHidden
        >
          <Icon size={20} color={meta.color} strokeWidth={2.2} />
        </View>
        {/* name — takes the remaining space, truncates before the inputs */}
        <View className="flex-1">
          <RNText
            numberOfLines={1}
            style={{
              color: pal.strong,
              fontSize: 16,
              fontWeight: "700",
              letterSpacing: -0.2,
            }}
          >
            {t(meta.labelKey)}
          </RNText>
        </View>
        {/* right side: the inline one-line form (nothing recorded yet)
            or the recorded value pinned to the right edge (+ the
            weight delta) */}
        {showForm ? (
          kind === "bp" ? (
            <View className="flex-row items-center" style={{ gap: 6 }}>
              <TextInput
                value={sysValue}
                onChangeText={setSysStr}
                onFocus={focus}
                keyboardType="number-pad"
                placeholder="120"
                placeholderTextColor={pal.faint}
                maxLength={3}
                accessibilityLabel={t("health_sys_label")}
                style={[inputStyle, { width: 48 }]}
              />
              <RNText style={{ color: pal.muted, fontSize: 15, fontWeight: "600" }}>/</RNText>
              <TextInput
                value={diaValue}
                onChangeText={setDiaStr}
                onFocus={focus}
                keyboardType="number-pad"
                placeholder="80"
                placeholderTextColor={pal.faint}
                maxLength={3}
                accessibilityLabel={t("health_dia_label")}
                style={[inputStyle, { width: 48 }]}
              />
              {okButton}
            </View>
          ) : (
            <View className="flex-row items-center" style={{ gap: 8 }}>
              <TextInput
                value={kind === "pulse" ? bpmValue : kgValue}
                onChangeText={kind === "pulse" ? setBpmStr : setKgStr}
                onFocus={focus}
                keyboardType={kind === "weight" ? "decimal-pad" : "number-pad"}
                placeholder={kind === "pulse" ? "72" : "74,5"}
                placeholderTextColor={pal.faint}
                maxLength={kind === "weight" ? 6 : 3}
                accessibilityLabel={kind === "pulse" ? t("health_pulse") : t("health_weight")}
                style={[inputStyle, { width: 64 }]}
              />
              {okButton}
            </View>
          )
        ) : recorded && value ? (
          <View className="flex-row items-baseline" style={{ gap: 4 }}>
            <RNText style={{ color: pal.strong, fontSize: 15, fontWeight: "800" }}>
              {value.main}
            </RNText>
            <RNText style={{ color: pal.muted, fontSize: 13, fontWeight: "500" }}>
              {value.unit}
            </RNText>
            {/* weight: the delta vs. the previous measurement (red ▲ up
                / green ▼ down + the difference) */}
            {weightDelta != null ? (
              <View className="flex-row items-center" style={{ gap: 2, marginLeft: 2 }}>
                <RNText
                  style={{
                    color: weightDelta > 0 ? pal.danger : pal.emeraldBright,
                    fontSize: 10,
                    lineHeight: 13,
                  }}
                  accessibilityElementsHidden
                >
                  {weightDelta > 0 ? "▲" : "▼"}
                </RNText>
                <RNText
                  style={{
                    color: weightDelta > 0 ? pal.danger : pal.emeraldBright,
                    fontSize: 12.5,
                    fontWeight: "700",
                  }}
                >
                  {fmt.num1(Math.abs(weightDelta))}
                </RNText>
              </View>
            ) : null}
          </View>
        ) : (
          <RNText style={{ color: pal.faint, fontSize: 13, fontWeight: "500" }}>—</RNText>
        )}
      </View>
    </View>
  );
}

// ─── Med row (stage-0009 MedRow design + edit accordion) ───────────────────

function MedRow({
  med,
  dose,
  editable,
  expanded,
  pal,
  onTaken,
  onUndo,
  onToggle,
  onSaveMed,
  onDeleteMed,
  onFieldFocus,
}: {
  med: MedDef;
  dose: DoseRecord | undefined;
  editable: boolean;
  expanded: boolean;
  pal: Palette;
  onTaken: () => void;
  onUndo: () => void;
  onToggle: () => void;
  onSaveMed: (input: MedInput) => void;
  onDeleteMed: (id: string) => void;
  onFieldFocus: (pageY: number, height: number) => void;
}) {
  const { t } = useLocale();
  const plural = usePlural();
  const visual = medVisual(med.id);
  const color = MED_COLORS[visual.colorKey];

  // Accordion idiom (same as VitalRow / the Food row).
  const progress = useSharedValue(0);
  const formH = useSharedValue(0);
  const [renderForm, setRenderForm] = React.useState(expanded);
  if (expanded && !renderForm) {
    setRenderForm(true);
  }
  const jsFormUnmount = React.useRef<() => void>(() => {});
  React.useEffect(() => {
    jsFormUnmount.current = () => setRenderForm(false);
  }, []);
  React.useEffect(() => {
    if (expanded) {
      progress.value = withSpring(1, SPRING);
    } else if (renderForm) {
      progress.value = withSpring(0, SPRING, () => {
        "worklet";
        runOnJS(jsFormUnmount.current)();
      });
    }
  }, [expanded, renderForm, progress]);

  const formClip = useAnimatedStyle(() => ({
    height: Math.max(0, formH.value * progress.value),
  }));
  const formFade = useAnimatedStyle(() => ({ opacity: progress.value }));

  const isTaken = dose != null;
  const nameColor = isTaken ? pal.muted : pal.strong;
  const qtyLabel = `${med.qty} ${plural(
    med.qty,
    t(`med_${med.unit}_one`),
    t(`med_${med.unit}_few`),
    t(`med_${med.unit}_many`),
  )}`;

  return (
    <View
      style={{
        borderRadius: 20,
        overflow: "hidden",
        backgroundColor: pal.row,
        borderWidth: 1,
        borderColor: pal.rowBorder,
        opacity: !isTaken && !editable ? 0.6 : 1,
        ...(!pal.dark ? pal.rowShadow : {}),
        elevation: pal.dark ? 0 : 2,
      }}
    >
      {/* left accent bar when taken (stage-0009 design) */}
      {isTaken ? (
        <View
          accessibilityElementsHidden
          style={{
            position: "absolute",
            left: 1,
            top: 1,
            width: 3,
            height: 82,
            borderRadius: "20px 0 0 20px",
            backgroundColor: "#10B981",
          }}
        />
      ) : null}

      <GPressable
        onPress={editable ? onToggle : undefined}
        disabled={!editable}
        accessibilityLabel={`${med.name}, ${qtyLabel}${med.amount ? `, ${med.amount}` : ""}, ${med.time}`}
        accessibilityState={{ expanded }}
        className="flex-row items-center"
        style={{
          position: "relative",
          height: 84,
          // NOTE: RN ignores CSS string shorthands in `style` objects —
          // the stage-0011 `padding: "10px 8px 10px 12px"` was silently
          // dropped (icons flush against the row border). Explicit props:
          paddingLeft: 12,
          paddingRight: 12,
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
            borderColor: isTaken ? "rgba(16,185,129,0.45)" : "transparent",
          }}
          accessibilityElementsHidden
        >
          <MedShape shape={visual.shape} colorKey={visual.colorKey} width={36} height={20} pal={pal} />
        </View>

        {/* text column */}
        <View className="flex-1">
          <RNText
            numberOfLines={1}
            style={{ color: nameColor, fontSize: 16, fontWeight: "700", letterSpacing: -0.2 }}
          >
            {med.name}
          </RNText>
          <View
            className="flex-row flex-wrap items-center"
            style={{ gap: "4px 8px", marginTop: 3 }}
          >
            <RNText style={{ color: nameColor, fontSize: 13, fontWeight: "800" }}>
              {qtyLabel}
            </RNText>
            {med.amount ? (
              <RNText style={{ color: pal.muted, fontSize: 13, fontWeight: "500" }}>
                · {med.amount}
              </RNText>
            ) : null}
            {/* planned-time chip (all states, stage-0009 convention) */}
            <View
              className="items-center justify-center rounded-full"
              style={{
                height: 20,
                paddingHorizontal: 8,
                backgroundColor: tint(color, pal.dark ? 0.2 : 0.12),
              }}
              accessibilityElementsHidden
            >
              <RNText style={{ color: pal.medText[visual.colorKey], fontSize: 11.5, fontWeight: "800" }}>
                {med.time}
              </RNText>
            </View>
          </View>
          <View className="flex-row items-center" style={{ marginTop: 4, gap: 8 }}>
            {isTaken && dose.recordedAt ? (
              <RNText style={{ color: pal.emeraldBright, fontSize: 12.5, fontWeight: "600" }}>
                {t("med_taken_label").replace("{time}", hm(new Date(dose.recordedAt)))}
              </RNText>
            ) : null}
          </View>
        </View>

        {/* right controls */}
        {isTaken ? (
          <GPressable
            onPress={editable ? onUndo : undefined}
            disabled={!editable}
            accessibilityLabel={t("med_taken_a11y").replace("{name}", med.name)}
            className="items-center justify-center"
            style={{ width: 44, height: 44 }}
          >
            <View
              className="items-center justify-center rounded-full"
              style={{
                width: 30,
                height: 30,
                backgroundColor: "#10B981",
              }}
              accessibilityElementsHidden
            >
              <CheckIcon />
            </View>
          </GPressable>
        ) : editable ? (
          <GPressable
            onPress={onTaken}
            accessibilityLabel={t("med_mark_taken").replace("{name}", med.name)}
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
              accessibilityElementsHidden
            >
              <Plus size={15} color={pal.plusCircleBorder} strokeWidth={2.4} />
            </View>
          </GPressable>
        ) : (
          /* read-only missed dose: a dimmed empty circle */
          <View
            className="items-center justify-center rounded-full"
            style={{
              width: 30,
              height: 30,
              borderWidth: 2,
              borderColor: pal.divider,
              opacity: 0.7,
            }}
            accessibilityElementsHidden
          />
        )}
      </GPressable>
      {renderForm && (
        <Animated.View style={[{ overflow: "hidden" }, formClip]}>
          <Animated.View
            style={[{ position: "absolute", top: 0, left: 0, right: 0 }, formFade]}
            onLayout={(e) => {
              formH.value = e.nativeEvent.layout.height;
            }}
          >
            <MedForm
              slot={med.slot}
              seed={med}
              pal={pal}
              onSave={(input) => {
                onToggle();
                onSaveMed(input);
              }}
              onDelete={() => {
                onToggle();
                onDeleteMed(med.id);
              }}
              onCancel={onToggle}
              onFieldFocus={onFieldFocus}
            />
          </Animated.View>
        </Animated.View>
      )}
    </View>
  );
}

/** A check icon (white, the stage-0009 taken-state glyph). */
function CheckIcon() {
  // lucide's Check would work too; inline to keep the taken circle
  // exactly the reference's proportions (15px glyph, sw 3.4).
  return (
    <Svg width={15} height={15} viewBox="0 0 24 24" accessibilityElementsHidden>
      <Path
        d="M20 6 9 17l-5-5"
        stroke="#FFFFFF"
        strokeWidth={3.4}
        strokeLinecap="round"
        strokeLinejoin="round"
        fill="none"
      />
    </Svg>
  );
}

/** Inline med form: name / qty + unit / dose / time (+ Delete when editing). */
function MedForm({
  slot,
  seed,
  pal,
  onSave,
  onDelete,
  onCancel,
  onFieldFocus,
}: {
  slot: HealthSlot;
  seed?: MedDef;
  pal: Palette;
  onSave: (input: MedInput) => void;
  onDelete?: () => void;
  onCancel: () => void;
  onFieldFocus: (pageY: number, height: number) => void;
}) {
  const { t } = useLocale();
  const [name, setName] = useState(seed?.name ?? "");
  const [qtyStr, setQtyStr] = useState(seed ? String(seed.qty) : "1");
  const [unit, setUnit] = useState<MedUnit>(seed?.unit ?? "tablet");
  const [amount, setAmount] = useState(seed?.amount ?? "");
  const [time, setTime] = useState(seed?.time ?? "");
  const [error, setError] = useState<string | null>(null);
  const [confirmingDelete, setConfirmingDelete] = React.useState(false);
  React.useEffect(() => {
    if (!confirmingDelete) return;
    const tmo = setTimeout(() => setConfirmingDelete(false), 3000);
    return () => clearTimeout(tmo);
  }, [confirmingDelete]);

  const fieldStyle: ViewStyle = {
    backgroundColor: pal.chip,
    borderWidth: 1,
    borderColor: pal.chipBorder,
  };
  const fieldTextStyle = { color: pal.strong, fontSize: 14.5, fontWeight: "600" as const };
  const footerRef = React.useRef<ViewInstance>(null);
  const focus = () => {
    footerRef.current?.measureInWindow((_x, y, _w, h) => onFieldFocus(y, h));
  };

  const submit = () => {
    const n = name.trim();
    if (!n) {
      setError(t("health_med_name_invalid"));
      return;
    }
    const qty = parseInt(qtyStr, 10);
    if (!Number.isFinite(qty) || qty < 1 || qty > 99) {
      setError(t("health_med_qty_invalid"));
      return;
    }
    const tm = time.trim().match(/^([01]?\d|2[0-3]):([0-5]\d)$/);
    if (!tm) {
      setError(t("health_time_invalid"));
      return;
    }
    const norm = `${tm[1].padStart(2, "0")}:${tm[2]}`;
    onSave({
      id: seed?.id,
      name: n,
      qty,
      unit,
      amount: amount.trim() ? amount.trim() : null,
      slot,
      time: norm,
    });
  };

  const deleteTap = () => {
    if (!onDelete) return;
    if (confirmingDelete) {
      onDelete();
    } else {
      setConfirmingDelete(true);
    }
  };

  return (
    <View
      style={{ paddingLeft: 12, paddingRight: 12, paddingTop: 4, paddingBottom: 12 }}
    >
      <View
        style={{
          borderTopWidth: 1,
          borderTopColor: pal.divider,
          paddingTop: 12,
          gap: 12,
        }}
      >
        <GInput style={fieldStyle}>
          <GInputField
            value={name}
            onChangeText={(v) => {
              setName(v);
              setError(null);
            }}
            onFocus={focus}
            placeholder={t("health_med_name_ph")}
            placeholderTextColor={pal.faint}
            style={fieldTextStyle}
          />
        </GInput>

        {/* qty + unit chips */}
        <View className="flex-row items-center" style={{ gap: 8 }}>
          <GInput style={[fieldStyle, { width: 64, justifyContent: "center" }]}>
            <GInputField
              value={qtyStr}
              onChangeText={(v) => {
                setQtyStr(v);
                setError(null);
              }}
              onFocus={focus}
              keyboardType="number-pad"
              placeholder="1"
              placeholderTextColor={pal.faint}
              style={[fieldTextStyle, { textAlign: "center" as const }]}
            />
          </GInput>
          <View className="flex-row flex-1" style={{ gap: 6 }}>
            {UNITS.map((u) => {
              const active = u === unit;
              return (
                <GPressable
                  key={u}
                  onPress={() => setUnit(u)}
                  accessibilityLabel={t(`med_${u}_one`)}
                  accessibilityState={{ selected: active }}
                  className="flex-1 items-center justify-center rounded-full"
                  style={{
                    height: 32,
                    backgroundColor: active ? pal.emeraldTint : pal.chip,
                    borderWidth: 1,
                    borderColor: active ? pal.emeraldTint : pal.chipBorder,
                  }}
                >
                  <RNText
                    numberOfLines={1}
                    style={{
                      color: active ? pal.emeraldBright : pal.muted,
                      fontSize: 11.5,
                      fontWeight: "700",
                    }}
                  >
                    {t(`med_${u}_one`)}
                  </RNText>
                </GPressable>
              );
            })}
          </View>
        </View>

        {/* dose + time */}
        <View className="flex-row items-center" style={{ gap: 8 }}>
          <GInput className="flex-1" style={fieldStyle}>
            <GInputField
              value={amount}
              onChangeText={setAmount}
              onFocus={focus}
              placeholder={t("health_med_amount_ph")}
              placeholderTextColor={pal.faint}
              style={fieldTextStyle}
            />
          </GInput>
          <GInput style={[fieldStyle, { width: 88, justifyContent: "center" }]}>
            <GInputField
              value={time}
              onChangeText={(v) => {
                setTime(v);
                setError(null);
              }}
              onFocus={focus}
              placeholder={t("health_time_ph")}
              placeholderTextColor={pal.faint}
              style={[fieldTextStyle, { textAlign: "center" as const }]}
            />
          </GInput>
        </View>

        {error ? (
          <RNText style={{ color: pal.danger, fontSize: 12, fontWeight: "600" }}>
            {error}
          </RNText>
        ) : null}

        {/* footer */}
        <View
          ref={footerRef}
          className="flex-row items-center"
          style={{ gap: 8 }}
        >
          {onDelete ? (
            <GPressable
              onPress={deleteTap}
              accessibilityLabel={t("delete")}
              className="flex-row items-center justify-center rounded-[12px]"
              style={{
                height: 40,
                paddingHorizontal: 12,
                backgroundColor: confirmingDelete
                  ? (pal.dark ? "rgba(252,165,165,0.16)" : "rgba(220,38,38,0.08)")
                  : pal.chip,
                borderWidth: 1,
                borderColor: confirmingDelete ? pal.danger : pal.chipBorder,
                gap: 5,
              }}
            >
              <Trash2 size={14} color={confirmingDelete ? pal.danger : pal.muted} strokeWidth={2.2} />
              <RNText
                style={{
                  color: confirmingDelete ? pal.danger : pal.muted,
                  fontSize: 13,
                  fontWeight: "700",
                }}
              >
                {confirmingDelete ? t("food_delete_confirm") : t("delete")}
              </RNText>
            </GPressable>
          ) : null}
          <View className="flex-1" />
          <GPressable
            onPress={onCancel}
            accessibilityLabel={t("cancel")}
            className="flex-row items-center justify-center rounded-[12px]"
            style={{
              height: 40,
              paddingHorizontal: 14,
              backgroundColor: pal.chip,
              borderWidth: 1,
              borderColor: pal.chipBorder,
              gap: 6,
            }}
          >
            <X size={14} color={pal.strong} strokeWidth={2.4} />
            <RNText style={{ color: pal.strong, fontSize: 13.5, fontWeight: "700" }}>
              {t("cancel")}
            </RNText>
          </GPressable>
          <GPressable
            onPress={submit}
            accessibilityLabel={t("save")}
            className="flex-row items-center justify-center rounded-[12px]"
            style={{
              height: 40,
              paddingHorizontal: 18,
              backgroundColor: "#10B981",
              ...sh("#10B981", 0.4, 14, 8),
              elevation: 4,
            }}
          >
            <RNText style={{ color: "#FFFFFF", fontSize: 14, fontWeight: "800" }}>
              {seed ? t("save") : t("add")}
            </RNText>
          </GPressable>
        </View>
      </View>
    </View>
  );
}

// ─── Add-med row (dashed "Add medication" + expanded form) ─────────────────

function AddMedRow({
  slot,
  pal,
  expanded,
  onToggle,
  onAdd,
  onFieldFocus,
}: {
  slot: HealthSlot;
  pal: Palette;
  expanded: boolean;
  onToggle: () => void;
  onAdd: (input: MedInput) => void;
  onFieldFocus: (pageY: number, height: number) => void;
}) {
  const { t } = useLocale();
  const progress = useSharedValue(0);
  const formH = useSharedValue(0);
  const [renderForm, setRenderForm] = React.useState(expanded);
  if (expanded && !renderForm) {
    setRenderForm(true);
  }
  const jsFormUnmount = React.useRef<() => void>(() => {});
  React.useEffect(() => {
    jsFormUnmount.current = () => setRenderForm(false);
  }, []);
  React.useEffect(() => {
    if (expanded) {
      progress.value = withSpring(1, SPRING);
    } else if (renderForm) {
      progress.value = withSpring(0, SPRING, () => {
        "worklet";
        runOnJS(jsFormUnmount.current)();
      });
    }
  }, [expanded, renderForm, progress]);

  const formClip = useAnimatedStyle(() => ({
    height: Math.max(0, formH.value * progress.value),
  }));
  const formFade = useAnimatedStyle(() => ({ opacity: progress.value }));

  return (
    <View
      style={{
        borderRadius: 20,
        overflow: "hidden",
        borderWidth: 1,
        borderStyle: "dashed",
        borderColor: pal.chipBorder,
        backgroundColor: pal.row,
      }}
    >
      <GPressable
        onPress={onToggle}
        accessibilityLabel={t("health_add_med")}
        accessibilityState={{ expanded }}
        className="flex-row items-center justify-center"
        style={{ height: 52, gap: 8 }}
      >
        <Plus size={16} color={pal.emeraldBright} strokeWidth={2.4} />
        <RNText style={{ color: pal.emeraldBright, fontSize: 13.5, fontWeight: "700" }}>
          {t("health_add_med")}
        </RNText>
      </GPressable>
      {renderForm && (
        <Animated.View style={[{ overflow: "hidden" }, formClip]}>
          <Animated.View
            style={[{ position: "absolute", top: 0, left: 0, right: 0 }, formFade]}
            onLayout={(e) => {
              formH.value = e.nativeEvent.layout.height;
            }}
          >
            <MedForm
              slot={slot}
              pal={pal}
              onSave={(input) => {
                onToggle();
                onAdd(input);
              }}
              onCancel={onToggle}
              onFieldFocus={onFieldFocus}
            />
          </Animated.View>
        </Animated.View>
      )}
    </View>
  );
}

// ─── Section (vitals + meds + add row) ─────────────────────────────────────

function HealthSection({
  slotKey,
  day,
  meds,
  editable,
  prevWeightKg,
  pal,
  expandedId,
  onExpandedChange,
  onSaveVital,
  onVitalInvalid,
  onTaken,
  onUndo,
  onSaveMed,
  onDeleteMed,
  onFieldFocus,
}: {
  slotKey: HealthSlot;
  day: HealthDay;
  meds: MedDef[];
  editable: boolean;
  /** previous weight measurement, kg — the weight row's delta */
  prevWeightKg: number | null;
  pal: Palette;
  expandedId: string | null;
  onExpandedChange: (id: string | null) => void;
  onSaveVital: (kind: VitalKind, slot: HealthSlot, values: VitalPatch) => void;
  /** out-of-range vital input → the message as a top toast */
  onVitalInvalid: (message: string) => void;
  onTaken: (med: MedDef) => void;
  onUndo: (eventId: string) => void;
  onSaveMed: (input: MedInput) => void;
  onDeleteMed: (id: string) => void;
  onFieldFocus: (pageY: number, height: number) => void;
}) {
  const { t } = useLocale();
  const meta = SECTION_META[slotKey];
  const Icon = meta.icon;
  const slot = day[slotKey];
  const slotMeds = meds
    .filter((m) => m.slot === slotKey)
    .sort((a, b) => a.time.localeCompare(b.time));
  const vitals = VITALS_BY_SLOT[slotKey];

  const expected = vitals.length + slotMeds.length;
  if (expected === 0 && !editable) {
    return null; // a past day with nothing planned here (no evening meds)
  }
  const filled =
    vitals.filter((k) => slot.vitals[k] != null).length + slot.doses.length;

  const doseFor = (medId: string) => slot.doses.find((d) => d.medId === medId);
  const dayHasNothing = dayFilled(day, meds) === 0;

  return (
    <View style={{ marginTop: 26 }}>
      <SectionHeader
        icon={Icon}
        title={t(meta.titleKey)}
        taken={filled}
        total={expected}
        pal={pal}
      />
      <View style={{ marginTop: 12, gap: 10 }}>
        {vitals.map((k) => (
          <VitalRow
            key={k}
            kind={k}
            record={slot.vitals[k]}
            editable={editable}
            prevWeightKg={k === "weight" ? prevWeightKg : null}
            pal={pal}
            onSave={(values) => onSaveVital(k, slotKey, values)}
            onInvalid={onVitalInvalid}
            onFieldFocus={onFieldFocus}
          />
        ))}
        {slotMeds.map((m) => (
          <MedRow
            key={m.id}
            med={m}
            dose={doseFor(m.id)}
            editable={editable}
            expanded={expandedId === `med:${m.id}`}
            pal={pal}
            onTaken={() => onTaken(m)}
            onUndo={() => {
              const d = doseFor(m.id);
              if (d) onUndo(d.id);
            }}
            onToggle={() =>
              onExpandedChange(expandedId === `med:${m.id}` ? null : `med:${m.id}`)
            }
            onSaveMed={onSaveMed}
            onDeleteMed={onDeleteMed}
            onFieldFocus={onFieldFocus}
          />
        ))}
        {editable ? (
          <AddMedRow
            slot={slotKey}
            pal={pal}
            expanded={expandedId === `add:${slotKey}`}
            onToggle={() =>
              onExpandedChange(
                expandedId === `add:${slotKey}` ? null : `add:${slotKey}`,
              )
            }
            onAdd={onSaveMed}
            onFieldFocus={onFieldFocus}
          />
        ) : null}
        {/* first-run hint: on an empty editable day, under the section */}
        {editable && dayHasNothing && slotKey === "morning" ? (
          <RNText
            style={{
              color: pal.faint,
              fontSize: 11.5,
              fontWeight: "600",
              paddingHorizontal: 4,
              marginTop: -4,
            }}
          >
            {t("health_hint")}
          </RNText>
        ) : null}
      </View>
    </View>
  );
}

// ─── Screen ─────────────────────────────────────────────────────────────────

export default function HealthLogPattern({
  data = SAMPLE,
  on = {},
}: Props) {
  const pal = usePalette();
  const { t } = useLocale();
  const fmt = useFmt();
  const insets = useSafeAreaInsets();
  const toast = useGToast();

  const { days, meds, todayIndex, lateEvening } = data;
  const [selected, setSelected] = useState(todayIndex);
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const dayIndex = Math.min(selected, days.length - 1);
  const day = days[dayIndex];
  const isToday = selected === todayIndex;
  // the nearest previous weight measurement (any earlier day in the
  // window) — the weight row's delta
  const prevWeightKg = weightBefore(days, dayIndex);

  // ── editability (the "late evening" rule) ────────────────────────────────
  const now = new Date();
  const todayIso = localIso(now);
  const yesterdayIso = localIso(
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1),
  );
  const slotEditable = (d: HealthDay, slot: HealthSlot): boolean => {
    if (d.iso === todayIso) return true;
    if (
      lateEvening &&
      d.iso === yesterdayIso &&
      (slot === "evening" || slot === "bedtime")
    )
      return true;
    return false;
  };

  const soon = () => Alert.alert(t("app_name"), t("coming_soon"));

  // ── pt 13 (from the Food screen): keep the focused inline field above
  // the keyboard ────────────────────────────────────────────────────────────
  // Android 15+ enforces edge-to-edge, so the window is NOT resized by the
  // IME — the KAV (behavior "height") shrinks the viewport instead; the
  // focused field reports its window position on focus and we scroll the
  // list ourselves once the KAV height change has committed.
  const listRef = React.useRef<ScrollViewInstance>(null);
  const scrollYRef = React.useRef(0);
  const kavLiveRef = React.useRef(0);
  const kavFullRef = React.useRef(0);
  const kbHeightRef = React.useRef(0);
  const pendingField = React.useRef<{ pageY: number; height: number } | null>(null);
  const scrollFieldIntoView = useCallback((pageY: number, height: number) => {
    const list = listRef.current;
    const kavLive = kavLiveRef.current;
    if (!list || kavLive <= 0 || kbHeightRef.current <= 0) return;
    const visibleBottom =
      kavLive - (Platform.OS === "ios" ? kbHeightRef.current : 0);
    const desiredY = visibleBottom - height - 12;
    const delta = pageY - desiredY;
    if (delta > 0) {
      list.scrollTo({ y: scrollYRef.current + delta, animated: true });
    }
  }, []);
  const requestFieldVisible = useCallback(
    (pageY: number, height: number) => {
      if (Keyboard.isVisible() && kbHeightRef.current > 0) {
        scrollFieldIntoView(pageY, height);
      } else {
        pendingField.current = { pageY, height };
      }
    },
    [scrollFieldIntoView],
  );
  React.useEffect(() => {
    const didShow = Keyboard.addListener("keyboardDidShow", (e) => {
      kbHeightRef.current = e.endCoordinates.height;
      const field = pendingField.current;
      if (!field) return;
      pendingField.current = null;
      const wait = (attempt: number) => {
        const shrunk =
          kavFullRef.current <= 0 || kavLiveRef.current < kavFullRef.current;
        if (shrunk || attempt >= 8) {
          scrollFieldIntoView(field.pageY, field.height);
        } else {
          requestAnimationFrame(() => wait(attempt + 1));
        }
      };
      requestAnimationFrame(() => wait(0));
    });
    const hide = Keyboard.addListener("keyboardDidHide", () => {
      kbHeightRef.current = 0;
      pendingField.current = null;
    });
    return () => {
      didShow.remove();
      hide.remove();
    };
  }, [scrollFieldIntoView]);

  // ── toasts (top of the screen, like the Food page) ──────────────────────
  const toastCard = React.useMemo(
    () => ({
      backgroundColor: pal.row,
      borderColor: pal.rowBorder,
      borderWidth: 1,
      marginTop: insets.top + 4,
    }),
    [pal, insets.top],
  );
  const notify = useCallback(
    (node: React.ReactNode, duration = 2200) => {
      toast.show({ placement: "top", render: () => node, duration });
    },
    [toast],
  );

  // ── actions ──────────────────────────────────────────────────────────────
  const handleVitalSave = (kind: VitalKind, slot: HealthSlot, values: VitalPatch) => {
    if (on.onVitalSave) {
      on.onVitalSave(kind, day.iso, slot, values);
      notify(
        <GToast style={toastCard}>
          <GToastTitle style={{ color: pal.strong }}>{t("health_toast_saved")}</GToastTitle>
        </GToast>,
      );
    } else soon();
    setExpandedId(null);
  };

  // Out-of-range vital input (inline OK) → the validation message as a
  // top toast (the app's error-notification idiom, like the Food page's
  // AI-failure toasts).
  const handleVitalInvalid = (message: string) => {
    notify(
      <GToast style={toastCard}>
        <GToastTitle style={{ color: pal.danger }}>{message}</GToastTitle>
      </GToast>,
    );
  };

  const handleTaken = (med: MedDef) => {
    if (on.onDoseTaken) {
      on.onDoseTaken(day.iso, med);
    } else soon();
  };

  const handleUndo = (eventId: string) => {
    if (on.onDoseUndo) on.onDoseUndo(eventId);
    else soon();
  };

  const handleSaveMed = (input: MedInput) => {
    if (on.onMedSave) {
      on.onMedSave(input);
      notify(
        <GToast style={toastCard}>
          <GToastTitle style={{ color: pal.strong }}>
            {input.id ? t("health_toast_saved") : t("health_toast_added")}: {input.name}
          </GToastTitle>
        </GToast>,
      );
    } else soon();
    setExpandedId(null);
  };

  const handleDeleteMed = (id: string) => {
    if (on.onMedDelete) {
      on.onMedDelete(id);
      notify(
        <GToast style={toastCard}>
          <GToastTitle style={{ color: pal.strong }}>{t("health_toast_removed")}</GToastTitle>
        </GToast>,
      );
    } else soon();
    setExpandedId(null);
  };

  return (
    <View className="flex-1" style={{ backgroundColor: pal.pageBg }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
        onLayout={(e) => {
          const h = e.nativeEvent.layout.height;
          kavLiveRef.current = h;
          if (kbHeightRef.current <= 0) kavFullRef.current = h;
        }}
      >
        <ScrollView
          ref={listRef}
          style={{ flex: 1 }}
          onScroll={(e) => {
            scrollYRef.current = e.nativeEvent.contentOffset.y;
          }}
          contentContainerStyle={{
            paddingTop: insets.top + 12,
            paddingHorizontal: 18,
            paddingBottom: insets.bottom + 40,
          }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* header (Food-style: the selected day) */}
          <View style={{ marginTop: 4, marginBottom: 16 }}>
            <RNText
              style={{
                color: pal.muted,
                fontSize: 12.5,
                fontWeight: "700",
                letterSpacing: 1,
                textTransform: "uppercase",
              }}
            >
              {fmt.eyebrow(day.date)}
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
              {isToday ? t("today") : fmt.weekday(day.date)}
            </RNText>
          </View>

          <WeekStrip
            pal={pal}
            days={days}
            meds={meds}
            selected={selected}
            onSelect={(i) => {
              setSelected(i);
              setExpandedId(null);
            }}
          />

          {/* everything below re-mounts on day switch (the stage-0009
              reference replays its entrance on day change too) */}
          <Animated.View key={selected} entering={FadeInDown.duration(240)}>
            {SLOTS.map((slotKey) => (
              <HealthSection
                key={slotKey}
                slotKey={slotKey}
                day={day}
                meds={meds}
                editable={slotEditable(day, slotKey)}
                prevWeightKg={prevWeightKg}
                pal={pal}
                expandedId={expandedId}
                onExpandedChange={setExpandedId}
                onSaveVital={handleVitalSave}
                onVitalInvalid={handleVitalInvalid}
                onTaken={handleTaken}
                onUndo={handleUndo}
                onSaveMed={handleSaveMed}
                onDeleteMed={handleDeleteMed}
                onFieldFocus={requestFieldVisible}
              />
            ))}
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
