/**
 * "Health log" — the Health tab on REAL data (stage 0011; the medication
 * half reworked in stage 0013).
 *
 * Stage 0009 rebuilt the gluestack "Medication reminders" pattern screen
 * as a faithful native reconstruction (sample data, reference palette,
 * med-shape glyphs — the recorded reference lives in
 * `docs/stages/0009-health-medication-reminders/task.md`). Stage 0011
 * reworks that file IN PLACE, the same way stage 0006 reworked
 * `nutrition-log.tsx`: the screen now runs on the user's real data.
 * Stage 0013 reworks the MEDICATION half around the user's real
 * routine — meds of one time window are taken together, so they are
 * shown and marked together:
 *
 *  - **med grouping per slot**: ALL meds of a slot live in ONE card
 *    (one background) marked by ONE checkbox — "took the whole window's
 *    pills". Checking it logs a dose event for EVERY med of the slot
 *    (the DB keeps per-med events for history / dots / counters). A
 *    fully taken card shows the recorded-vital `emeraldTint`
 *    background — the same highlight as a saved vital (tint only, no
 *    green border). User-feedback round: once the window is marked
 *    taken the checkbox DISAPPEARS (nothing left to edit — the
 *    emeraldTint card is the "taken" signal); `onDoseUndo` stays in
 *    the contract but the UI never offers unmarking.
 *    The card is a VitalRow-style HEADER row (bottle-with-cross icon
 *    chip + "Приём препаратов" + the checkbox on the right, opposite
 *    the label) over the med list (name left, dose icons right); the
 *    group counts as ONE item in the section counter (Утро = weight +
 *    BP + pulse + group).
 *  - **dose icons instead of "N capsules" text**: one icon per whole
 *    unit, a half icon / quarter icon for 0.5 / 0.25 (`meds.qty` is
 *    fractional since stage 0013). The planned-time chip is GONE —
 *    the section already says when to take them. User-feedback round:
 *    ONE uniform glyph for every med — an amber (#F59E0B) circle
 *    (26 dp), whole = filled disc + a vertical score line (a tablet's
 *    groove), half = half filled + dashed outline, quarter = quarter
 *    filled + dashed outline (the stage-0009 4-shape × 6-colour
 *    per-id set was dropped; a round-6 dashed-cross variant of the
 *    quarter glyph was tried and reverted in round 7).
 *  - **page edit mode**: regimen management is behind an explicit
 *    header button ("Редактировать" ↔ "Готово"). VIEW mode (default):
 *    no "Add medication" rows, tapping a med does nothing. EDIT mode:
 *    the dashed add-med rows appear in the date-editable sections and
 *    tapping a med opens its edit form (accordion inside the group
 *    card). The "late evening" date rule is unchanged. Round 6: the
 *    button is icon-only (a "график" stub chip + the edit icon —
 *    pencil since round 7, the gear was replaced on the user's
 *    request). Round 7 tried a FIXED header (eyebrow + day title +
 *    buttons + the 7-day strip pinned above the scroll area) —
 *    REVERTED in round 8 on the user's request ("вернём как было
 *    изначально, без закреплённого хедера"); the page scrolls as a
 *    whole again (round-6 layout), with the round-6/7 icon-only
 *    header buttons kept.
 *
 * Kept from stage 0011: the Food-style 7-day week strip (last day =
 * today, tap to switch); the three daily sections in the user's
 * routine order (Утро — weight → blood pressure → pulse → meds; За 2
 * часа до сна — meds; Перед сном — blood pressure → pulse → meds); the
 * one-line **vitals rows** (icon + name + the value pinned to the
 * right edge; an UNRECORDED vital on an editable day sits in an inline
 * one-line input with an OK button — stage 0013 removed the field
 * placeholders; once saved the form is GONE and the plain value sits
 * on the greenish "saved" tint; weight shows the delta vs. the
 * previous measurement, red ▲ / green ▼); the **"late evening" rule**
 * (while the local time is < 06:00 the previous day's evening +
 * bedtime stay editable — a late night belongs to the previous day).
 *
 * Data/Actions contract (stage-6 convention): the screen receives
 * `Data` (7 days + the regimen + the lateEvening flag) mapped from the
 * local `health_entries` / `meds` DB rows by `rowsToData`, and writes
 * back through the local-first data layer (`on*` actions, see
 * `src/app/(tabs)/health.tsx`) — the slot checkbox loops the per-med
 * `onDoseTaken`; `onDoseUndo` remains in the contract but the UI no
 * longer offers unmarking (the checkbox disappears once taken, see
 * above). `onSync` pushes the outbox to the server after every write —
 * the screen shows the top success notification ONLY when the server
 * acknowledged (user-feedback round), the retry-warning otherwise.
 * On its own
 * (no `data`/`on`) it runs on a small SAMPLE
 * with unwired actions → the app's "coming soon" alert.
 *
 * Kept from the stage-0009 reconstruction: the reference's own emerald
 * palette (hardcoded light/dark, plain surfaces), the SectionHeader.
 * Dropped: the Refills card, the out-of-stock banner, the next-dose
 * countdown card, the streak pill, the hero progress ring, the bell,
 * the per-med plus-circle (→ the slot-group checkbox), the "N units ·
 * dose" text line (→ dose icons), the planned-time chip, and — in the
 * stage-0013 user-feedback round — the reference's multi-colour
 * med-shape glyphs (→ the single uniform amber circle, see above).
 *
 * react-native-svg for the dose glyphs; Reanimated for the accordion
 * clip + the day-switch fade; gluestack-ui v5 components (GButton,
 * GInput, GPressable, GToast) where they can express the reference.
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
  ChartLine,
  Gauge,
  HeartPulse,
  Moon,
  MoonStar,
  Pencil,
  Plus,
  RefreshCw,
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
    // stage 0016: the stock section rebuilt on the stage-0009 Refills
    // design — its card border/shadow + the status-pill colours (all
    // values restored from the stage-0009 palette; the out-of-stock
    // TEXT colour was pal.pink, which equals today's pal.danger)
    refillsBorder: dark ? "rgba(16,185,129,0.18)" : "#E0E4E9",
    refillsShadow: dark
      ? sh("#10B981", 0.14, 26, 10)
      : sh("#0D0F14", 0.07, 22, 12),
    // the non-critical status text + supply-bar colour (the stage-0009
    // pal.amber — NOT the dose-glyph amber above, which is #F59E0B)
    refillsAmber: dark ? "#FBBF24" : "#B45309",
    pinkBg: dark ? "rgba(252,165,165,0.14)" : "rgba(220,38,38,0.08)",
    amberBg: dark ? "rgba(251,191,36,0.15)" : "rgba(180,83,9,0.09)",
    plusCircleBorder: dark ? "#565B65" : "#A4A9B3",
    // stage-0013 user-feedback round: the old per-med medText colour
    // map was dropped with the 6-colour glyph set — the dose icons are
    // ONE uniform colour now (DOSE_ICON_COLOR).
  };
}

// ─── Types & contract ───────────────────────────────────────────────────────

export type HealthSlot = "morning" | "evening" | "bedtime";
export type VitalKind = "bp" | "pulse" | "weight";
export type MedUnit = "tablet" | "capsule" | "puff" | "drop";

// Stage-0013 user-feedback round: ALL dose glyphs share ONE colour —
// the app's amber accent (legible in both the light and the dark
// theme). The old design drew a deterministic 4-shape × 6-colour set
// from the med id (the stage-0009 reference's multi-colour pills);
// the user asked for a single uniform glyph instead.
export const DOSE_ICON_COLOR = "#F59E0B";

/** The user's scheduled-dose list (the regimen). */
export interface MedDef {
  id: string;
  name: string;
  qty: number;
  unit: MedUnit;
  amount: string | null;
  /**
   * remaining stock in units (the "in stock" section); null = the
   * user does not track this med's stock. Decremented by the data
   * layer when a dose is logged taken.
   */
  stockCount: number | null;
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
  /** remaining stock units (the "in stock" section); null = not tracked */
  stockCount?: number | null;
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
  /**
   * Set the shared remaining supply of a med name (stage 0016 round 2:
   * the "Пополнить" form on the stock card) — the tab resolves the
   * tracking row and writes through the local data layer.
   */
  onStockSet?: (name: string, stockCount: number) => void;
  /**
   * Push the pending local writes to the server (and pull the latest
   * state) — the offline-first confirmation step. Resolves true when
   * the server acknowledged the outbox; the screen shows the top
   * success notification only then (user-feedback round: "saved on
   * the server"), and the retry-warning otherwise.
   */
  onSync?: () => Promise<boolean>;
  /**
   * Open the Health charts page (stage 0017) — the ChartLine button in
   * the day header. The tab pushes `/health/charts`, a screen of the
   * Health tab's own nested Stack (the bottom tab bar stays attached);
   * without the action the button stays the stage-0013 stub (no-op).
   */
  onOpenCharts?: () => void;
};

type Props = { data?: Data; on?: Actions };

// ─── Constants ──────────────────────────────────────────────────────────────

/** The "late evening" cutoff: while local time < 06:00 the previous
    day's evening + bedtime sections stay editable. */
const LATE_EVENING_HOUR = 6;

const SLOTS: HealthSlot[] = ["morning", "evening", "bedtime"];

/**
 * Stage 0013: the form no longer asks for a planned time (the section
 * says when to take it). The `time` column stays NOT NULL — new rows
 * get their slot's default so the within-slot ordering stays stable
 * (equal times fall back to createdAt order).
 */
const SLOT_DEFAULT_TIME: Record<HealthSlot, string> = {
  morning: "08:00",
  evening: "21:00",
  bedtime: "23:00",
};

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

/** Local midnight (00:00) of `d`'s calendar day (stage 0018 anchor clamp). */
function localMidnight(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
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
      // the stock count can carry quarters (19.75 tablets) — up to
      // two decimal places (19,75 in ru)
      num2: (n: number) =>
        n.toLocaleString(tag, { maximumFractionDigits: 2 }),
      // the Refills card's "Fill by {date}" (stage-0009 "Nov 17" style)
      fillBy: (d: Date) =>
        d.toLocaleDateString(tag, { month: "short", day: "numeric" }),
    };
  }, [tag]);
}

/** ru/en plural for counters (1 / 2-4 / 5+) — the "Refill in N days"
 *  status label (same helper as nutrition-log.tsx). */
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

// ─── Contract helpers ───────────────────────────────────────────────────────

function medRowToDef(r: Med): MedDef {
  return {
    id: r.id,
    name: r.name,
    qty: r.qty,
    unit: r.unit,
    amount: r.amount,
    stockCount: r.stockCount ?? null,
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
 *
 * Stage 0018 (hardening): the anchor is clamped so it can never be
 * OLDER than the real local day. `useToday()` flips on two paths
 * (midnight timer + the `AppState → active` re-check) — if BOTH were
 * lost (Android freezes the process overnight and the foreground event
 * never fires), a stale anchor would pin the window to yesterday
 * FOREVER and the "Сегодня" page would refuse every entry. The clamp
 * self-heals on any re-render; it equals the value the hook converges
 * to, so it cannot create an inconsistency.
 */
export function rowsToData(
  rows: HealthEntry[],
  medRows: Med[],
  now: Date = new Date(),
): Data {
  // stage 0018: the window anchor can never be older than the real
  // local day (see the function doc)
  const fresh = localMidnight(new Date());
  const anchor = fresh.getTime() > now.getTime() ? fresh : now;
  const days = buildHealthWeek(anchor);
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

/** Expected items for the day (vitals constants + ONE med-group per
    slot that has any meds — stage-0013 user-feedback round: the whole
    group counts as a single item, like the single checkbox implies). */
export function dayExpected(day: HealthDay, meds: MedDef[]): number {
  return SLOTS.reduce(
    (n, s) =>
      n + VITALS_BY_SLOT[s].length + (meds.some((m) => m.slot === s) ? 1 : 0),
    0,
  );
}

/** Filled items for the day (recorded vitals + a med-group that is
    FULLY taken — the same single-item semantics as dayExpected). */
export function dayFilled(day: HealthDay, meds: MedDef[]): number {
  return SLOTS.reduce((n, s) => {
    const sd = day[s];
    const slotMeds = meds.filter((m) => m.slot === s);
    const groupTaken =
      slotMeds.length > 0 &&
      slotMeds.every((m) => sd.doses.some((d) => d.medId === m.id));
    return (
      n +
      VITALS_BY_SLOT[s].filter((k) => sd.vitals[k] != null).length +
      (groupTaken ? 1 : 0)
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



// ─── Sample data (standalone dev mode: no `data`/`on` props) ────────────────

const SAMPLE: Data = (() => {
  const now = new Date();
  const days = buildHealthWeek(now);
  const meds: MedDef[] = [
    // user-feedback round: stock counts so the "in stock" section
    // renders in standalone dev mode (one med at 0 = the out-of-stock
    // state)
    { id: "sample-levo", name: "Levothyroxine", qty: 1, unit: "tablet", amount: "50 mcg", stockCount: 28, slot: "morning", time: "07:00" },
    { id: "sample-atorva", name: "Atorvastatin", qty: 1, unit: "capsule", amount: "20 mg", stockCount: 0, slot: "evening", time: "20:30" },
    // stage-0013: a fractional qty so the whole+half dose icons render
    // in standalone dev mode
    { id: "sample-omega", name: "Omega 3", qty: 1.5, unit: "capsule", amount: "1000 mg", stockCount: 12, slot: "bedtime", time: "23:30" },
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

// ─── Dose icons (stage 0013: whole / half / quarter of the med shapes) ────
//
// A dose is drawn as pill icons INSTEAD of the "N capsules" text:
// one icon per whole unit, a half icon / quarter icon for 0.5 / 0.25
// (meds.qty is fractional since stage 0013). Each icon is the med's
// deterministic shape with the TAKEN fraction filled in the med's full
// colour and the remainder as the stage-0009 faint tint + outline.

type DoseFraction = 1 | 0.5 | 0.25;

/** Decompose a dose quantity into icon parts, wholes first:
    2 → [1,1]; 1.5 → [1,0.5]; 0.75 → [0.5,0.25]; 0.25 → [0.25].
    (The form's 0.25-step validation guarantees an exact decomposition.) */
function doseParts(qty: number): DoseFraction[] {
  const whole = Math.floor(qty + 1e-9);
  const frac = Math.round((qty - whole) * 100) / 100;
  const parts: DoseFraction[] = Array.from({ length: whole }, () => 1 as const);
  if (frac >= 0.75) parts.push(0.5, 0.25);
  else if (frac >= 0.5) parts.push(0.5);
  else if (frac >= 0.25) parts.push(0.25);
  return parts.length ? parts : [1];
}

/**
 * One dose icon (stage-0013 user-feedback round): a UNIFORM circle in
 * the single DOSE_ICON_COLOR (viewBox 0 0 28 28, r=12). fraction 1 =
 * the filled disc with a vertical score line (a tablet's groove);
 * 0.5 = the left half filled + the right half's outline DASHED;
 * 0.25 = the upper-left quarter filled + the remaining outline dashed
 * (the round-6 dashed cross dividers were reverted — round 7).
 * Same glyph for every med (the old deterministic shape/colour set is
 * gone). NOTE: react-native-svg elements must be the package's
 * capitalized React components (Circle/Path/Svg) — lowercase DOM tags
 * are not registered RN views and crash the release build.
 */
function DoseGlyph({
  fraction,
  width,
  height,
}: {
  fraction: DoseFraction;
  width: number;
  height: number;
}) {
  const c = DOSE_ICON_COLOR;
  const dash = { stroke: c, strokeWidth: 1.6, strokeDasharray: "2.5 2.5", fill: "none" } as const;
  return (
    <Svg width={width} height={height} viewBox="0 0 28 28" accessibilityElementsHidden>
      {fraction === 1 ? (
        // filled disc + a vertical score line (reads as a tablet)
        <>
          <Circle cx={14} cy={14} r={12} fill={c} />
          <Path
            d="M14 4.5 V23.5"
            stroke="rgba(0,0,0,0.3)"
            strokeWidth={1.7}
            strokeLinecap="round"
            fill="none"
          />
        </>
      ) : fraction === 0.5 ? (
        // left half-disc filled; right half's outline dashed
        <>
          <Path d="M14 2 A12 12 0 0 0 14 26 Z" fill={c} />
          <Path d="M14 2 A12 12 0 0 1 14 26" {...dash} />
        </>
      ) : (
        // upper-left quarter filled; the remaining 270° outline dashed.
        // NOTE: the arc sweep MUST be 0 (CCW on screen): with sweep=1
        // the (large=1, sweep=1) combination resolves to the MIRRORED
        // circle (centre (2,2)) and its 270° arc runs off the 0..28
        // viewBox → the dashed outline was invisible (only the filled
        // quarter showed). (Stage-0013 round 7: the round-6 dashed
        // cross dividers were reverted on the user's request.)
        <>
          <Path d="M14 14 L14 2 A12 12 0 0 0 2 14 Z" fill={c} />
          <Path d="M2 14 A12 12 0 1 0 14 2" {...dash} />
        </>
      )}
    </Svg>
  );
}

/** The dose-icon run for a regimen row (N wholes + the fraction).
    Slightly enlarged (26 dp) — the med rows keep their 44 dp
    minHeight, so the names' spacing is unchanged. */
function DoseIcons({ med }: { med: MedDef }) {
  const parts = doseParts(med.qty);
  return (
    <View
      className="flex-row items-center"
      style={{ gap: 4, height: 26 }}
      accessibilityElementsHidden
    >
      {parts.map((f, i) => (
        <DoseGlyph key={i} fraction={f} width={26} height={26} />
      ))}
    </View>
  );
}

/**
 * The "Приём препаратов" header-chip icon: an apothecary BOTTLE WITH A
 * CROSS in the single DOSE_ICON_COLOR (the dose icons' amber). Custom
 * SVG — icon sets have no bottle-with-cross in the dose glyphs' flat
 * style (same reason the dose glyphs themselves are drawn here).
 */
function IntakeIcon({ width, height }: { width: number; height: number }) {
  const c = DOSE_ICON_COLOR;
  return (
    <Svg width={width} height={height} viewBox="0 0 24 24" accessibilityElementsHidden>
      {/* cap */}
      <Rect x={8} y={1.5} width={8} height={4.5} rx={1.5} fill={c} />
      {/* body */}
      <Rect x={5.5} y={6} width={13} height={16.5} rx={3} fill={c} />
      {/* the cross (white reads on the amber body in both themes) */}
      <Rect x={10.8} y={10.25} width={2.4} height={8} fill="#FFFFFF" />
      <Rect x={8} y={13.05} width={8} height={2.4} fill="#FFFFFF" />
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
            className="h-[50px] flex-1 flex-col gap-0 rounded-xl items-center justify-center"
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
        style={{ height: 26, gap: 8, paddingLeft: 12, paddingRight: 12 }}
      >
        <View
          className="items-center justify-center rounded-[9px]"
          style={{ width: 26, height: 26, backgroundColor: pal.emeraldTint }}
          accessibilityElementsHidden
        >
          <Icon size={16} color={pal.emeraldBright} strokeWidth={2.4} />
        </View>
        <RNText
          style={{
            color: pal.strong,
            fontSize: 16,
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
          marginTop: 6,
          height: 2,
          borderRadius: 1,
          backgroundColor: pal.track,
          overflow: "hidden",
        }}
        accessibilityElementsHidden
      >
        <View
          style={{
            width: `${pct}%`,
            height: 2,
            borderRadius: 1,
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
    height: 34,
    borderRadius: 10,
    backgroundColor: pal.chip,
    borderWidth: 1,
    borderColor: pal.chipBorder,
    color: pal.strong,
    fontSize: 14.5,
    fontWeight: "600",
    textAlign: "center",
    padding: 0,
  };

  const okButton = (
    <GPressable
      onPress={submit}
      accessibilityLabel={t("health_ok")}
      className="items-center justify-center rounded-[10px]"
      style={{
        height: 34,
        paddingHorizontal: 14,
        backgroundColor: "#10B981",
        ...sh("#10B981", 0.4, 14, 8),
        elevation: 4,
      }}
    >
      <RNText style={{ color: "#FFFFFF", fontSize: 13, fontWeight: "800" }}>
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
        style={{ height: 52, paddingLeft: 12, paddingRight: 12, gap: 10 }}
        accessibilityLabel={
          recorded && value
            ? `${t(meta.labelKey)}: ${value.main} ${value.unit}`
            : t(meta.labelKey)
        }
      >
        {/* icon chip — offset from the row edge (the stage-0011 padding fix) */}
        <View
          className="items-center justify-center rounded-[12px]"
          style={{
            width: 38,
            height: 38,
            backgroundColor: tint(meta.color, pal.dark ? 0.22 : 0.16),
          }}
          accessibilityElementsHidden
        >
          <Icon size={18} color={meta.color} strokeWidth={2.2} />
        </View>
        {/* name — takes the remaining space, truncates before the inputs */}
        <View className="flex-1">
          <RNText
            numberOfLines={1}
            style={{
              color: pal.strong,
              fontSize: 15,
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
                maxLength={3}
                accessibilityLabel={t("health_sys_label")}
                style={[inputStyle, { width: 44 }]}
              />
              <RNText style={{ color: pal.muted, fontSize: 14, fontWeight: "600" }}>/</RNText>
              <TextInput
                value={diaValue}
                onChangeText={setDiaStr}
                onFocus={focus}
                keyboardType="number-pad"
                maxLength={3}
                accessibilityLabel={t("health_dia_label")}
                style={[inputStyle, { width: 44 }]}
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
                maxLength={kind === "weight" ? 6 : 3}
                accessibilityLabel={kind === "pulse" ? t("health_pulse") : t("health_weight")}
                style={[inputStyle, { width: 60 }]}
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

// ─── Med group card (stage 0013: one background + one checkbox per slot) ──

/**
 * All meds of one daily slot in ONE card ("one background") marked by
 * ONE checkbox — the user takes the window's pills together. The taken
 * state = every med of the slot has a dose event for the day; the card
 * then shows the recorded-vital `emeraldTint` background (the same
 * highlight as a saved vital row). Checking the box logs a dose event
 * for EVERY med of the slot; unmarking is not offered (the checkbox
 * disappears once taken — `onDoseUndo` stays in the screen's Actions
 * contract for future surfaces).
 *
 * Stage-0013 interactions: in VIEW mode the rows are inert (no tap-to-
 * edit — that belongs to edit mode) and the only control is the
 * checkbox; in EDIT mode a tap on a row opens its edit form as the
 * stage-0011 accordion, inside this card below the rows. User-feedback
 * round: once the window is marked taken the checkbox DISAPPEARS from
 * the header (nothing left to edit — the emeraldTint card background
 * is the "taken" signal); the header shows the bottle-with-cross
 * icon, and the dose icons are the enlarged uniform amber circles
 * (whole = filled disc + score line). On a read-only (past) day an
 * untaken group's box is an inert dimmed square.
 */
function MedGroup({
  meds,
  doses,
  editable,
  editMode,
  expandedId,
  onExpandedChange,
  pal,
  onMark,
  onSaveMed,
  onDeleteMed,
  onFieldFocus,
}: {
  /** the slot's meds in display order */
  meds: MedDef[];
  /** the "dose taken" event rows for this slot + day */
  doses: DoseRecord[];
  /** today / the late-evening exception */
  editable: boolean;
  /** page edit mode — rows are tappable, the edit accordion works */
  editMode: boolean;
  expandedId: string | null;
  onExpandedChange: (id: string | null) => void;
  pal: Palette;
  /** mark EVERY med of the slot as taken (the check is final after) */
  onMark: () => void;
  onSaveMed: (input: MedInput) => void;
  onDeleteMed: (id: string) => void;
  onFieldFocus: (pageY: number, height: number) => void;
}) {
  const { t } = useLocale();
  const doseFor = (medId: string) => doses.find((d) => d.medId === medId);
  const takenCount = meds.filter((m) => doseFor(m.id)).length;
  const groupTaken = meds.length > 0 && takenCount === meds.length;

  // Accordion idiom (same as AddMedRow / the stage-0011 MedRow). The
  // form's seed is kept (derived-state pattern — adjusted during
  // render, like the renderForm flip below) across the close
  // animation, so the clip/fade out still plays after expandedId goes
  // null; `key={formMed.id}` re-inits the fields when another med's
  // form is opened mid-way.
  const expandedMed = meds.find((m) => expandedId === `med:${m.id}`);
  const [lastMed, setLastMed] = React.useState<MedDef | undefined>(undefined);
  if (expandedMed && (!lastMed || lastMed.id !== expandedMed.id)) {
    setLastMed(expandedMed);
  }
  const formMed = expandedMed ?? lastMed;
  const progress = useSharedValue(0);
  const formH = useSharedValue(0);
  const [renderForm, setRenderForm] = React.useState(!!expandedMed);
  if (expandedMed && !renderForm) {
    setRenderForm(true);
  }
  const jsFormUnmount = React.useRef<() => void>(() => {});
  React.useEffect(() => {
    jsFormUnmount.current = () => setRenderForm(false);
  }, []);
  React.useEffect(() => {
    if (expandedMed) {
      progress.value = withSpring(1, SPRING);
    } else if (renderForm) {
      progress.value = withSpring(0, SPRING, () => {
        "worklet";
        runOnJS(jsFormUnmount.current)();
      });
    }
  }, [expandedMed, renderForm, progress]);

  const formClip = useAnimatedStyle(() => ({
    height: Math.max(0, formH.value * progress.value),
  }));
  const formFade = useAnimatedStyle(() => ({ opacity: progress.value }));

  /** The single checkbox square (26×26 in a 40×40 touch target). */
  const checkboxVisual = (filled: boolean, dim: boolean) => (
    <View
      className="items-center justify-center rounded-[8px]"
      style={{
        width: 26,
        height: 26,
        backgroundColor: filled ? "#10B981" : "transparent",
        borderWidth: filled ? 0 : 2,
        borderColor: dim ? pal.divider : pal.plusCircleBorder,
        opacity: dim ? 0.7 : 1,
      }}
      accessibilityElementsHidden
    >
      {filled ? <CheckIcon /> : null}
    </View>
  );

  return (
    <View
      style={{
        borderRadius: 20,
        overflow: "hidden",
        // "taken" state: the greenish background tint ONLY — the exact
        // same highlight as a recorded vital row (no green border)
        backgroundColor: groupTaken ? pal.emeraldTint : pal.row,
        borderWidth: 1,
        borderColor: pal.rowBorder,
        opacity: !groupTaken && !editable ? 0.6 : 1,
        ...(!pal.dark ? pal.rowShadow : {}),
        elevation: pal.dark ? 0 : 2,
      }}
    >
      {/* stage-0013 user-feedback round: a VitalRow-style header —
          the bottle-with-cross icon chip + "Приём препаратов" + the
          group's SINGLE checkbox on the right; the med list (name
          left, dose icons right) sits below */}
      <View
        className="flex-row items-center"
        style={{ height: 52, paddingLeft: 12, paddingRight: 12, gap: 10 }}
      >
        <View
          className="items-center justify-center rounded-[12px]"
          style={{
            width: 38,
            height: 38,
            backgroundColor: tint(DOSE_ICON_COLOR, pal.dark ? 0.22 : 0.16),
          }}
          accessibilityElementsHidden
        >
          <IntakeIcon width={20} height={20} />
        </View>
        <View className="flex-1">
          <RNText
            numberOfLines={1}
            style={{
              color: pal.strong,
              fontSize: 15,
              fontWeight: "700",
              letterSpacing: -0.2,
            }}
          >
            {t("health_med_intake")}
          </RNText>
        </View>
        {/* Stage-0013 user-feedback round: once the window is marked
            taken there is nothing left to edit. Stage 0019 (user
            request): instead of the checkbox disappearing, the header
            shows the emerald «Отмечено» label. The card's emeraldTint
            background is the "taken" signal. (`onDoseUndo` stays in
            the Actions contract for future surfaces.) */}
        {groupTaken ? (
          <RNText
            style={{
              color: pal.emeraldBright,
              fontSize: 13.5,
              fontWeight: "700",
              letterSpacing: -0.1,
            }}
          >
            {t("med_group_taken")}
          </RNText>
        ) : editable ? (
          <GPressable
            onPress={onMark}
            accessibilityLabel={t("med_slot_mark")}
            accessibilityState={{ checked: false }}
            className="items-center justify-center"
            style={{ width: 40, height: 40 }}
          >
            {checkboxVisual(false, false)}
          </GPressable>
        ) : (
          <View
            className="items-center justify-center"
            style={{ width: 40, height: 40 }}
            accessibilityElementsHidden
          >
            {checkboxVisual(false, true)}
          </View>
        )}
      </View>

      {/* the med rows: NAME on the left (+ the amount, if set), the
          dose icons on the right */}
      <View style={{ paddingLeft: 12, paddingRight: 12, paddingBottom: 6, gap: 2 }}>
        {meds.map((m) => {
          const isExpanded = expandedId === `med:${m.id}`;
          const rowBody = (
            <View
              className="flex-row items-center"
              style={{ minHeight: 38, gap: 10 }}
              accessibilityLabel={`${m.name}${m.amount ? `, ${m.amount}` : ""}`}
            >
              <View className="flex-1" style={{ gap: 1 }}>
                <RNText
                  numberOfLines={1}
                  style={{
                    color: pal.strong,
                    fontSize: 15,
                    fontWeight: "700",
                    letterSpacing: -0.2,
                  }}
                >
                  {m.name}
                </RNText>
                {m.amount ? (
                  <RNText
                    numberOfLines={1}
                    style={{ color: pal.muted, fontSize: 12.5, fontWeight: "500" }}
                  >
                    {m.amount}
                  </RNText>
                ) : null}
              </View>
              <DoseIcons med={m} />
            </View>
          );
          // stage-0013: the tap-to-edit accordion is EDIT-MODE only —
          // in view mode the row is inert (the group checkbox is the
          // sole control)
          if (editMode && editable) {
            return (
              <GPressable
                key={m.id}
                onPress={() =>
                  onExpandedChange(isExpanded ? null : `med:${m.id}`)
                }
                accessibilityLabel={`${m.name} — ${t("edit")}`}
                accessibilityState={{ expanded: isExpanded }}
              >
                {rowBody}
              </GPressable>
            );
          }
          return <View key={m.id}>{rowBody}</View>;
        })}
      </View>

      {/* the med edit form (edit mode): the stage-0011 accordion
          mechanism, inside the group card below the rows */}
      {renderForm && formMed ? (
        <Animated.View style={[{ overflow: "hidden" }, formClip]}>
          <Animated.View
            style={[
              {
                position: "absolute",
                top: 0,
                left: 0,
                right: 0,
                // the form area is always the plain row surface, even
                // inside the taken (tinted) card
                backgroundColor: pal.row,
              },
              formFade,
            ]}
            onLayout={(e) => {
              formH.value = e.nativeEvent.layout.height;
            }}
          >
            <MedForm
              key={formMed.id}
              slot={formMed.slot}
              seed={formMed}
              pal={pal}
              onSave={(input) => {
                onExpandedChange(null);
                onSaveMed(input);
              }}
              onDelete={() => {
                onExpandedChange(null);
                onDeleteMed(formMed.id);
              }}
              onCancel={() => onExpandedChange(null)}
              onFieldFocus={onFieldFocus}
            />
          </Animated.View>
        </Animated.View>
      ) : null}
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

/**
 * Inline med form: name / qty + unit / dose (+ Delete when editing).
 * Stage 0013: qty is fractional in 0.25 steps (quarter / half units);
 * the time field is gone — new rows get the slot's default time
 * internally (the section says when to take it).
 */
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
  // user-feedback round: the remaining-stock field ("in stock"
  // section) — empty = the med's stock is not tracked (null)
  const [stockStr, setStockStr] = useState(
    seed?.stockCount != null ? String(seed.stockCount) : "",
  );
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
    // stage-0013: fractional doses in 0.25 steps (0.25 / 0.5 / 0.75 /
    // 1 / 1.5 …) — the ru decimal-pad emits a comma
    const qty = parseFloat(qtyStr.trim().replace(",", "."));
    if (!Number.isFinite(qty) || qty <= 0 || qty > 99 || (qty * 4) % 1 !== 0) {
      setError(t("health_med_qty_invalid"));
      return;
    }
    // user-feedback round: the stock field is OPTIONAL — empty = the
    // med's stock is not tracked (null). Fractions allowed in 0.25
    // steps, like the dose qty (Локрен is taken quarter by quarter —
    // the user needs to be able to enter e.g. 19,75)
    let stockCount: number | null = null;
    const sRaw = stockStr.trim().replace(",", ".");
    if (sRaw !== "") {
      const s = parseFloat(sRaw);
      if (!Number.isFinite(s) || s < 0 || s > 999 || (s * 4) % 1 !== 0) {
        setError(t("health_med_stock_invalid"));
        return;
      }
      stockCount = Math.round(s * 100) / 100;
    }
    onSave({
      id: seed?.id,
      name: n,
      qty: Math.round(qty * 100) / 100,
      unit,
      amount: amount.trim() ? amount.trim() : null,
      stockCount,
      slot,
      // stage-0013: the time is no longer asked — the slot default (or
      // the value the row already carries) keeps the NOT NULL column
      // populated
      time: seed?.time ?? SLOT_DEFAULT_TIME[slot],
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
      style={{ paddingLeft: 12, paddingRight: 12, paddingTop: 4, paddingBottom: 10 }}
    >
      <View
        style={{
          borderTopWidth: 1,
          borderTopColor: pal.divider,
          paddingTop: 10,
          gap: 10,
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
          <GInput style={[fieldStyle, { width: 56, justifyContent: "center" }]}>
            <GInputField
              value={qtyStr}
              onChangeText={(v) => {
                setQtyStr(v);
                setError(null);
              }}
              onFocus={focus}
              // stage-0013: fractional qty (0.25 / 0.5 / …)
              keyboardType="decimal-pad"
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
                    height: 30,
                    backgroundColor: active ? pal.emeraldTint : pal.chip,
                    borderWidth: 1,
                    borderColor: active ? pal.emeraldTint : pal.chipBorder,
                  }}
                >
                  <RNText
                    numberOfLines={1}
                    style={{
                      color: active ? pal.emeraldBright : pal.muted,
                      fontSize: 11,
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

        {/* dose + remaining stock (user-feedback round: the "in stock"
            section's value is set HERE, one line to keep the form
            compact — empty = not tracked) */}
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
          <GInput style={[fieldStyle, { width: 96, justifyContent: "center" }]}>
            <GInputField
              value={stockStr}
              onChangeText={(v) => {
                setStockStr(v);
                setError(null);
              }}
              onFocus={focus}
              // fractional stock in 0.25 steps (the ru decimal-pad
              // emits a comma, like the qty field)
              keyboardType="decimal-pad"
              placeholder={t("health_stock_ph")}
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
              className="flex-row items-center justify-center rounded-[10px]"
              style={{
                height: 36,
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
            className="flex-row items-center justify-center rounded-[10px]"
            style={{
              height: 36,
              paddingHorizontal: 12,
              backgroundColor: pal.chip,
              borderWidth: 1,
              borderColor: pal.chipBorder,
              gap: 6,
            }}
          >
            <X size={14} color={pal.strong} strokeWidth={2.4} />
            <RNText style={{ color: pal.strong, fontSize: 13, fontWeight: "700" }}>
              {t("cancel")}
            </RNText>
          </GPressable>
          <GPressable
            onPress={submit}
            accessibilityLabel={t("save")}
            className="flex-row items-center justify-center rounded-[10px]"
            style={{
              height: 36,
              paddingHorizontal: 16,
              backgroundColor: "#10B981",
              ...sh("#10B981", 0.4, 14, 8),
              elevation: 4,
            }}
          >
            <RNText style={{ color: "#FFFFFF", fontSize: 13.5, fontWeight: "800" }}>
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
        style={{ height: 46, gap: 8 }}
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

// ─── Stock section (user-feedback round: the "in stock" card) ──────────────

/**
 * The "in stock" section (stage 0016 user-feedback round: rebuilt on
 * the stage-0009 "Refills" card design — the emerald-bordered elevated
 * card, the subtitle, the "Пополнить" pill, and one row per med: the
 * dose-glyph chip, name, the supply bar, the remaining count and the
 * status pill).
 *
 * Round 2 (user decisions): ALL tracked meds are listed — not only the
 * ones running out within 3 weeks (the subtitle still counts those).
 * The supply bar is a STATUS indicator, not a percentage of a pack:
 *  - RED   — out of stock (0 left): bar empty, "Нет в наличии";
 *  - AMBER — less than a week of supply left (`LOW_STOCK_DAYS`): bar
 *    proportional to days left / 7;
 *  - GREEN — a week or more left: bar FULL ("целиком заполненная").
 * The right-side date label of row 1 is always shown: "Заказать до
 * {date}" while the med needs action (out of stock / under a week),
 * "Хватит до {date}" for the green ones (so the green rows carry NO
 * status pill — the date would be printed twice).
 *
 * Round 3 (user decisions): the "Пополнить" pill does NOT open a
 * modal — it switches the block into INLINE editing: each row's count
 * becomes an editable field (in place of the supply bar), and two
 * buttons appear at the bottom of the block, "Отмена" / "Сохранить".
 * Save goes through `onStockSave` (one shared-supply write per
 * changed med name).
 *
 * Everything is COMPUTED from the regimen (the stage-0009 sample
 * fields — pack total, pharmacy, last-filled date — the real data
 * model does not have): one row per MED NAME (a med taken twice a day
 * lives in two regimen rows; its stock sums the tracked rows, its
 * daily dose ALL rows of that name); "days left" = stock / daily dose.
 * Hidden when no med is tracked (stock is entered in the med form's
 * stock field, edit mode). Regimen-level info — not day-specific, so
 * it sits at the bottom of the page under the three slot sections.
 */
const REFILL_HORIZON_DAYS = 21; // the subtitle's "within 3 weeks"
const LOW_STOCK_DAYS = 7; // under a week left → the amber status

function StockCard({
  meds,
  pal,
  onStockSave,
}: {
  meds: MedDef[];
  pal: Palette;
  onStockSave: (entries: { name: string; stockCount: number }[]) => void;
}) {
  const { t } = useLocale();
  const fmt = useFmt();
  const plural = usePlural();
  /** inline editing mode (round 3: the "Пополнить" form is NOT a
      modal — the block itself turns into editable rows + the
      "Отмена" / "Сохранить" buttons at its bottom) */
  const [editing, setEditing] = useState(false);
  /** draft inputs, keyed by lower-cased med name */
  const [drafts, setDrafts] = useState<Record<string, string>>({});

  // one entry per med name (case-insensitive): the stock sums the rows
  // that track it, the daily dose sums ALL rows of that name
  type StockEntry = {
    name: string;
    amount: string | null;
    unit: MedUnit;
    tracked: boolean;
    left: number;
    dailyDose: number;
    daysLeft: number; // Infinity when dailyDose === 0
  };
  const byName = new Map<string, Omit<StockEntry, "daysLeft">>();
  for (const m of meds) {
    const key = m.name.trim().toLowerCase();
    const e =
      byName.get(key) ??
      {
        name: m.name,
        amount: m.amount,
        unit: m.unit,
        tracked: false,
        left: 0,
        dailyDose: 0,
      };
    e.dailyDose += m.qty;
    if (m.stockCount != null) {
      e.tracked = true;
      e.left += m.stockCount;
    }
    byName.set(key, e);
  }
  // the card lists EVERY tracked med (round 2), most urgent first
  const items = [...byName.values()]
    .filter((e) => e.tracked)
    .map((e) => ({
      ...e,
      daysLeft: e.dailyDose > 0 ? e.left / e.dailyDose : Infinity,
    }))
    .sort((a, b) => a.daysLeft - b.daysLeft);
  if (items.length === 0) return null;

  // the subtitle still counts what runs out within 3 weeks (or at all)
  const lowCount = items.filter(
    (e) =>
      e.left <= 0 ||
      (Number.isFinite(e.daysLeft) && e.daysLeft <= REFILL_HORIZON_DAYS),
  ).length;

  const now = new Date();
  const addDays = (days: number) =>
    new Date(now.getFullYear(), now.getMonth(), now.getDate() + days);

  // ── inline editing ────────────────────────────────────────────────────
  const startEditing = () => {
    const d: Record<string, string> = {};
    for (const e of items) {
      const key = e.name.trim().toLowerCase();
      d[key] = e.left > 0 ? fmt.num2(e.left) : "0";
    }
    setDrafts(d);
    setEditing(true);
  };

  const cancelEditing = () => setEditing(false);

  const saveEditing = () => {
    const changed: { name: string; stockCount: number }[] = [];
    for (const e of items) {
      const key = e.name.trim().toLowerCase();
      const raw = (drafts[key] ?? "").trim().replace(",", ".");
      if (raw === "") continue; // blank → leave the med as it is
      const v = Number(raw);
      if (!Number.isFinite(v) || v < 0) continue;
      const next = Math.round(v * 100) / 100;
      if (next === e.left) continue; // unchanged
      changed.push({ name: e.name, stockCount: next });
    }
    setEditing(false);
    if (changed.length > 0) onStockSave(changed);
  };

  return (
    <View
      className="rounded-[24px]"
      style={{
        marginTop: 18,
        backgroundColor: pal.elevated,
        borderWidth: 1,
        borderColor: pal.refillsBorder,
        padding: 16,
        ...pal.refillsShadow,
        elevation: 4,
      }}
      accessibilityLabel={t("med_refills")}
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
            {t("med_refills_sub").replace("{n}", String(lowCount))}
          </RNText>
        </View>
        <GPressable
          onPress={startEditing}
          accessibilityLabel={t("med_refill_stock")}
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
            {t("med_refill_stock")}
          </RNText>
        </GPressable>
      </View>

      {items.map((item, idx) => {
        const key = item.name.trim().toLowerCase();
        const isOos = item.left <= 0;
        const isLow =
          !isOos &&
          Number.isFinite(item.daysLeft) &&
          item.daysLeft < LOW_STOCK_DAYS;
        const needsAction = isOos || isLow;
        const days = Math.max(1, Math.ceil(item.daysLeft));
        // the right-side date label is ALWAYS shown (round 3):
        // "Заказать до {date}" while the med needs action (out of
        // stock / under a week), "Хватит до {date}" for the green ones
        // — so the green rows carry NO status pill (the date would be
        // printed twice)
        const dateLabel = needsAction
          ? t("med_fill_by").replace(
              "{date}",
              fmt.fillBy(addDays(isOos ? 0 : days)),
            )
          : t("med_stock_ok").replace("{date}", fmt.fillBy(addDays(days)));
        // the pill only exists for the action states (round 3)
        const statusLabel = isOos
          ? t("med_oos_order")
          : item.daysLeft <= 1
            ? t("med_refill_tomorrow")
            : t("med_refill_in")
                .replace("{n}", String(days))
                .replace(
                  "{unit}",
                  plural(
                    days,
                    t("med_refill_in_one"),
                    t("med_refill_in_few"),
                    t("med_refill_in_many"),
                  ),
                );
        const statusColor = isOos ? pal.danger : pal.refillsAmber;
        const statusBg = isOos ? pal.pinkBg : pal.amberBg;
        const barPct = isOos
          ? 0
          : isLow
            ? Math.min(100, (item.daysLeft / LOW_STOCK_DAYS) * 100)
            : 100;
        const barColor = isOos ? pal.danger : isLow ? pal.refillsAmber : pal.emerald;
        return (
          <View
            key={item.name}
            className="flex-row"
            style={{
              paddingTop: 14,
              paddingBottom: idx === items.length - 1 ? 0 : 14,
              gap: 12,
            }}
          >
            <View
              className="items-center justify-center rounded-[13px]"
              style={{
                width: 40,
                height: 40,
                backgroundColor: tint(DOSE_ICON_COLOR, pal.dark ? 0.22 : 0.16),
              }}
              accessibilityElementsHidden
            >
              <DoseGlyph fraction={1} width={24} height={24} />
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
                    {item.name}
                  </RNText>
                  {item.amount ? (
                    <RNText
                      style={{
                        color: pal.muted,
                        fontSize: 12.5,
                        fontWeight: "600",
                        letterSpacing: -0.2,
                      }}
                    >
                      {item.amount}
                    </RNText>
                  ) : null}
                </View>
                <RNText
                  style={{
                    color: pal.muted,
                    fontSize: 11.5,
                    fontWeight: "700",
                  }}
                >
                  {dateLabel}
                </RNText>
              </View>
              {/* round 3: inline editing — the count becomes an input
                  (in place of the supply bar); the pill row is hidden
                  while editing */}
              {editing ? (
                <View className="flex-row items-center" style={{ gap: 8 }}>
                  <TextInput
                    value={drafts[key] ?? ""}
                    onChangeText={(v) =>
                      setDrafts((prev) => ({ ...prev, [key]: v }))
                    }
                    keyboardType="decimal-pad"
                    placeholder="0"
                    placeholderTextColor={pal.faint}
                    style={{
                      flex: 1,
                      height: 40,
                      borderRadius: 10,
                      backgroundColor: pal.chip,
                      borderWidth: 1,
                      borderColor: pal.chipBorder,
                      paddingHorizontal: 10,
                      color: pal.strong,
                      fontSize: 15,
                      fontWeight: "700",
                      textAlign: "right",
                    }}
                  />
                  <RNText
                    style={{
                      color: pal.muted,
                      fontSize: 11.5,
                      fontWeight: "600",
                    }}
                  >
                    {t(`med_${item.unit}_short`)}
                  </RNText>
                </View>
              ) : (
                <View className="flex-row items-center" style={{ gap: 8 }}>
                  <View
                    className="flex-1 overflow-hidden rounded-[3px]"
                    style={{ height: 5, backgroundColor: pal.track }}
                    accessibilityElementsHidden
                  >
                    <View
                      style={{
                        height: 5,
                        width: `${barPct}%`,
                        backgroundColor: barColor,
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
                    {fmt.num2(item.left)} {t(`med_${item.unit}_short`)}
                  </RNText>
                </View>
              )}
              {!editing && needsAction ? (
                <View
                  className="flex-row items-center rounded-full"
                  style={{
                    alignSelf: "flex-start",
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
              ) : null}
            </View>
          </View>
        );
      })}

      {/* ── round 3: the inline-editing buttons at the block's bottom ── */}
      {editing ? (
        <View className="flex-row items-center" style={{ marginTop: 14, gap: 10 }}>
          <GPressable
            onPress={cancelEditing}
            accessibilityLabel={t("cancel")}
            className="flex-1 items-center justify-center rounded-full"
            style={{
              height: 44,
              borderWidth: 1,
              borderColor: pal.chipBorder,
              backgroundColor: pal.chip,
            }}
          >
            <RNText
              style={{ color: pal.strong, fontSize: 14, fontWeight: "700" }}
            >
              {t("cancel")}
            </RNText>
          </GPressable>
          <GPressable
            onPress={saveEditing}
            accessibilityLabel={t("med_stock_save")}
            className="flex-1 items-center justify-center rounded-full"
            style={{ height: 44, backgroundColor: pal.emeraldTint }}
          >
            <RNText
              style={{
                color: pal.emeraldBright,
                fontSize: 14,
                fontWeight: "800",
              }}
            >
              {t("med_stock_save")}
            </RNText>
          </GPressable>
        </View>
      ) : null}
    </View>
  );
}

// ─── Section (vitals + meds + add row) ─────────────────────────────────────

function HealthSection({
  slotKey,
  day,
  meds,
  editable,
  editMode,
  prevWeightKg,
  pal,
  expandedId,
  onExpandedChange,
  onSaveVital,
  onVitalInvalid,
  onTaken,
  onSaveMed,
  onDeleteMed,
  onFieldFocus,
}: {
  slotKey: HealthSlot;
  day: HealthDay;
  meds: MedDef[];
  editable: boolean;
  /** page edit mode — the add-med row + tap-to-edit meds appear */
  editMode: boolean;
  /** previous weight measurement, kg — the weight row's delta */
  prevWeightKg: number | null;
  pal: Palette;
  expandedId: string | null;
  onExpandedChange: (id: string | null) => void;
  onSaveVital: (kind: VitalKind, slot: HealthSlot, values: VitalPatch) => void;
  /** out-of-range vital input → the message as a top toast */
  onVitalInvalid: (message: string) => void;
  onTaken: (med: MedDef) => void;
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

  // Stage-0013 user-feedback round: the whole med group counts as ONE
  // item (the single checkbox marks all of them together)
  const groupTaken =
    slotMeds.length > 0 &&
    slotMeds.every((m) => slot.doses.some((d) => d.medId === m.id));
  const expected = vitals.length + (slotMeds.length > 0 ? 1 : 0);
  if (expected === 0 && !editable) {
    return null; // a past day with nothing planned here (no evening meds)
  }
  const filled =
    vitals.filter((k) => slot.vitals[k] != null).length + (groupTaken ? 1 : 0);

  const dayHasNothing = dayFilled(day, meds) === 0;

  return (
    <View style={{ marginTop: 18 }}>
      <SectionHeader
        icon={Icon}
        title={t(meta.titleKey)}
        taken={filled}
        total={expected}
        pal={pal}
      />
      <View style={{ marginTop: 10, gap: 8 }}>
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
        {/* stage-0013: the slot's meds as ONE group card — one
            background + one checkbox (marking loops the per-med
            actions through the screen) */}
        {slotMeds.length > 0 ? (
          <MedGroup
            meds={slotMeds}
            doses={slot.doses}
            editable={editable}
            editMode={editMode}
            expandedId={expandedId}
            onExpandedChange={onExpandedChange}
            pal={pal}
            onMark={() => slotMeds.forEach((m) => onTaken(m))}
            onSaveMed={onSaveMed}
            onDeleteMed={onDeleteMed}
            onFieldFocus={onFieldFocus}
          />
        ) : null}
        {/* the add-med row is EDIT-MODE only (stage 0013) */}
        {editMode && editable ? (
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
  // stage-0013: the page-level edit mode — the regimen-management UI
  // (the "Add medication" rows + tap-a-med-to-edit) is hidden until the
  // user asks for it; it is screen-local and not persisted
  const [editMode, setEditMode] = useState(false);

  // Stage 0018: `selected` is an INDEX into the sliding 7-day window,
  // so when the window slides at midnight (stage 0012) the same index
  // silently points at an OLDER calendar day — the page lands on a
  // read-only past day ("entries inactive, like yesterday's") while
  // the strip already shows the new today. The window's last-day iso
  // changes ONLY on that rollover, so it is the flip detector: snap
  // the selection to the new "today" (a new morning opens on today's
  // ACTIVE forms; the viewed day stays one tap away in the strip).
  // A same-day query refetch keeps the iso → sync cycles never move
  // the user's selection.
  const windowTodayIso = days[todayIndex].iso;
  const prevWindowTodayIso = React.useRef(windowTodayIso);
  React.useEffect(() => {
    if (prevWindowTodayIso.current !== windowTodayIso) {
      prevWindowTodayIso.current = windowTodayIso;
      setSelected(todayIndex);
      // don't carry an open med-edit form into the new day
      setExpandedId(null);
    }
  }, [windowTodayIso, todayIndex]);

  const dayIndex = Math.min(selected, days.length - 1);
  const day = days[dayIndex];
  const isToday = selected === todayIndex;
  // the nearest previous weight measurement (any earlier day in the
  // window) — the weight row's delta
  const prevWeightKg = weightBefore(days, dayIndex);

  // ── editability (the "late evening" rule) ────────────────────────────────
  // stage-0027: a day is editable if it is the wall-clock today OR the
  // window's last day — the page the UI labels «Сегодня». On a healthy
  // engine the two are the same day (the stage-0018 anchor clamp keeps
  // the window's last day from lagging the real local day), so the union
  // changes nothing in normal operation. They DIVERGE when the JS
  // engine's local-date interpretation drifts from the system clock
  // overnight (the 2026-12-21 incident: the long-lived process read
  // "2026-12-20" at render time while the system clock said Dec 21
  // 12:10 MSK — the window/label said «Сегодня = 21» while
  // localIso(new Date()) said 20, and the labeled "Сегодня" page
  // rendered read-only). The union makes the page the UI labels
  // «Сегодня» editable even in that state; past days stay read-only
  // except the late-evening exception below.
  const now = new Date();
  const todayIso = localIso(now);
  const yesterdayIso = localIso(
    new Date(now.getFullYear(), now.getMonth(), now.getDate() - 1),
  );
  const slotEditable = (d: HealthDay, slot: HealthSlot): boolean => {
    if (d.iso === todayIso || d.iso === windowTodayIso) return true;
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
  /**
   * User-feedback round: after a local write, push the outbox to the
   * server and toast the outcome at the top — the success notification
   * only when the server ACKNOWLEDGED the data ("успешно на сервере"),
   * the retry-warning otherwise. One retry covers the false-negative
   * where a periodic sync is already in flight (syncNow() returns
   * false immediately in that case, and our write rides the NEXT
   * cycle). The local UI update stays instant — only the toast waits.
   */
  const confirmOnServer = useCallback(
    async (title: string) => {
      if (!on.onSync) return; // sample mode / unwired → nothing to confirm
      let ok = await on.onSync().catch(() => false);
      if (!ok) {
        await new Promise((r) => setTimeout(r, 1200));
        ok = await on.onSync().catch(() => false);
      }
      notify(
        <GToast style={toastCard}>
          <GToastTitle
            style={{ color: ok ? pal.strong : pal.danger }}
          >
            {ok ? title : t("health_toast_send_failed")}
          </GToastTitle>
        </GToast>,
      );
    },
    [on, notify, t, pal, toastCard],
  );

  const handleVitalSave = (kind: VitalKind, slot: HealthSlot, values: VitalPatch) => {
    if (on.onVitalSave) {
      on.onVitalSave(kind, day.iso, slot, values);
      void confirmOnServer(t("health_toast_saved"));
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

  // The group checkbox loops this once per med — the server
  // confirmation (sync + toast) must happen ONCE per tap, not per med,
  // and AFTER the whole batch of local writes. The group press marks
  // every med of the slot synchronously in one forEach; confirming from
  // inside the FIRST iteration snapshots the outbox while it still
  // holds only that med's ops (stage 0019: the 2026-12-17 incident) —
  // the push sends just the first med, the subsequent pull (which
  // REPLACES the local tables with the server state) then deletes the
  // other meds' dose rows locally, the page reverts to unmarked, the
  // user re-taps, and the re-marked meds get NEW row ids → duplicate
  // rows on the server (the upsert key is the row id). Deferring the
  // confirm to a macrotask runs it after the synchronous forEach
  // completes → the snapshot sees every op of the batch.
  const doseBatchRef = React.useRef(false);
  const handleTaken = (med: MedDef) => {
    if (!on.onDoseTaken) {
      soon();
      return;
    }
    on.onDoseTaken(day.iso, med);
    if (doseBatchRef.current) return;
    doseBatchRef.current = true;
    setTimeout(() => {
      doseBatchRef.current = false;
      void confirmOnServer(t("health_toast_dose_marked"));
    }, 0);
  };

  const handleSaveMed = (input: MedInput) => {
    if (on.onMedSave) {
      on.onMedSave(input);
      void confirmOnServer(
        `${input.id ? t("health_toast_saved") : t("health_toast_added")}: ${input.name}`,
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

  // Stage 0016 round 2: the stock card's "Пополнить" form saves SEVERAL
  // med supplies at once — the local writes happen per med, but the
  // server confirmation (sync + ONE top toast) must happen once.
  const handleStockSave = (entries: { name: string; stockCount: number }[]) => {
    if (on.onStockSet) {
      for (const e of entries) on.onStockSet(e.name, e.stockCount);
      void confirmOnServer(t("med_stock_saved"));
    } else soon();
  };

  return (
    <View className="flex-1" style={{ backgroundColor: pal.pageBg }}>
      {/* stage-0013 round 8: the round-7 FIXED-HEADER experiment
          (header + day picker pinned above the scroll area) was
          REVERTED on the user's request ("вернём как было
          изначально, без закреплённого хедера") — the header, the
          day picker and the sections scroll together again, exactly
          like the round-6 layout. The round-6/7 icon-only header
          buttons (the "график" stub + the edit pencil) are KEPT. */}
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
            paddingTop: insets.top + 10,
            paddingHorizontal: 16,
            paddingBottom: insets.bottom + 32,
          }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* header (Food-style: the selected day) */}
          <View style={{ marginTop: 4, marginBottom: 12 }}>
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
            <View className="flex-row items-center">
              <RNText
                style={{
                  color: pal.strong,
                  fontSize: 28,
                  fontWeight: "800",
                  letterSpacing: -0.8,
                  lineHeight: 34,
                  marginTop: 1,
                }}
              >
                {isToday ? t("today") : fmt.weekday(day.date)}
              </RNText>
              <View className="flex-1" />
              {/* stage-0013 round 6 (round 7: gear → pencil): the header
                  is TWO icon-only buttons — the "график" button (stage
                  0017: opens the Health charts page via
                  `onOpenCharts`) and the page edit-mode toggle as an
                  EDIT (pencil) icon without text (the
                  "Редактировать"/"Готово" pill was dropped). Active
                  state keeps the chip/emeraldTint visual language so the
                  mode is visible at a glance. */}
              <View
                className="flex-row items-center"
                style={{ gap: 8, marginTop: 1 }}
              >
                <GPressable
                  onPress={() => on.onOpenCharts?.()} // stage 0017
                  accessibilityLabel={t("health_chart")}
                  className="items-center justify-center rounded-full"
                  style={{
                    width: 32,
                    height: 32,
                    backgroundColor: pal.chip,
                    borderWidth: 1,
                    borderColor: pal.chipBorder,
                  }}
                >
                  <ChartLine size={16} color={pal.muted} strokeWidth={2.2} />
                </GPressable>
                <GPressable
                  onPress={() => setEditMode((v) => !v)}
                  accessibilityLabel={editMode ? t("health_done") : t("health_edit")}
                  accessibilityState={{ selected: editMode }}
                  className="items-center justify-center rounded-full"
                  style={{
                    width: 32,
                    height: 32,
                    backgroundColor: editMode ? pal.emeraldTint : pal.chip,
                    borderWidth: 1,
                    borderColor: editMode ? pal.emeraldTint : pal.chipBorder,
                  }}
                >
                  <Pencil
                    size={16}
                    color={editMode ? pal.emeraldBright : pal.muted}
                    strokeWidth={2.2}
                  />
                </GPressable>
              </View>
            </View>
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
                editMode={editMode}
                prevWeightKg={prevWeightKg}
                pal={pal}
                expandedId={expandedId}
                onExpandedChange={setExpandedId}
                onSaveVital={handleVitalSave}
                onVitalInvalid={handleVitalInvalid}
                onTaken={handleTaken}
                onSaveMed={handleSaveMed}
                onDeleteMed={handleDeleteMed}
                onFieldFocus={requestFieldVisible}
              />
            ))}
            {/* user-feedback round: the "in stock" section (hidden when
                no med's stock is tracked yet) */}
            <StockCard meds={meds} pal={pal} onStockSave={handleStockSave} />
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
