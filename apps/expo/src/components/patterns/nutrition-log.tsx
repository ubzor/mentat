/**
 * "Nutrition log" — the gluestack pattern screen (stage 4) reworked for real
 * data (stage 6):
 *
 *  - one **chronological list** of logged entries per day (no more
 *    breakfast/lunch/dinner/snacks sections); each entry carries the time it
 *    was logged ("HH:MM", 24 h) and a unique id — same food may appear
 *    several times, deleting/editing works per id (stage-4 bug: deletion was
 *    by food name and hit the first same-named entry in an earlier section).
 *  - the 7-day week strip is **real**: last day = today, the six before =
 *    the previous six days; the profile circle ("M") is gone.
 *  - **real data** via the `Data`/`Actions` contract: the screen receives
 *    `days` mapped from the `food_entries` DB rows (`rowsToData`) and the
 *    add/update/delete actions write through the local-first data layer.
 *    Manual add = **name + grams only** — the server AI estimates kcal +
 *    macros (`onAdd` is async); a recent-list row tap PREFILLS the name
 *    field (no instant add — round 3). Round 3: **grams are the only
 *    quantity** — portions/units are gone, catalogue entries re-derive
 *    their values from grams, non-catalogue entries re-estimate on a grams
 *    change.
 *  - removed per stage 6: the water card, the insight card, the "Burned"
 *    stat (ring budget = goal), "Scan a barcode", the Recent/Frequent
 *    switcher (the recent list stays, filling the sheet to the bottom
 *    edge), row edge padding added (tile / kcal no longer flush).
 *  - toasts render at the **top** of the screen (`placement: "top"`).
 *
 * On its own (no `data`/`on`) the pattern runs on SAMPLE data built on the
 * same real week with local state (catalogue foods only) — dev convenience.
 *
 * gluestack-ui v5 components where they can express the reference
 * (Button, Input, Progress, Toast, Overlay — see `@/components/ui/gluestack`);
 * plain RN + Reanimated where gluestack cannot (the gradient calorie ring
 * and the sheet shell — gluestack's BottomSheet build needs
 * @gorhom/bottom-sheet, not installed: the JS-only rebuild is kept).
 *
 * No photos: each food keeps its tinted tile + icon in place of the
 * reference's Unsplash photos; entries without a catalogue match get a
 * neutral tile.
 */
import {
  GButton,
  GButtonText,
  GInput,
  GInputField,
  GInputSlot,
  GPressable,
  GProgress,
  GProgressFilledTrack,
  GToast,
  GToastDescription,
  GToastTitle,
  Overlay,
  useGToast,
} from "@/components/ui/gluestack";
import { useLocale } from "@/i18n";
import { useAppScheme } from "@/store/theme";
import React, {
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from "react";
import {
  Alert,
  Dimensions,
  Keyboard,
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text as RNText,
  View,
  type ScrollViewInstance,
  type ViewInstance,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Apple,
  BookOpen,
  ChartLine,
  Coffee,
  Cookie,
  Fish,
  Milk,
  Nut,
  Plus,
  Search,
  type LucideIcon,
  Salad,
  Sandwich,
  Soup,
  Trash2,
  X,
} from "lucide-react-native";
import Animated, {
  Easing,
  FadeInDown,
  runOnJS,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSpring,
  withTiming,
  type WithSpringConfig,
} from "react-native-reanimated";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import { Circle, Defs, LinearGradient, Stop, Svg } from "react-native-svg";
import type { FoodEntry } from "@mentat/db";

// ─── Brand ──────────────────────────────────────────────────────────────────
// The reference screen ships its own olive-green identity (stage decision 1) —
// it is not the app's blue primary. Every colour below derives from this
// palette; the screen themes itself for both app themes.

type Palette = ReturnType<typeof usePalette>;

function usePalette() {
  const dark = useAppScheme() === "dark";
  return {
    dark,
    // surfaces
    pageBg: dark ? "#090A08" : "#F3F4F1",
    card: dark ? "#141511" : "#FFFFFF",
    nested: dark ? "#23261F" : "#E6E9E2",
    hairline: dark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.06)",
    track: dark ? "#2A2D25" : "#E6E9E2",
    // text
    strong: dark ? "#F2F4EE" : "#141710",
    muted: dark ? "#969A8E" : "#6B6F65",
    faint: dark ? "#55555B" : "#B4B4BC",
    // brand
    brand: dark ? "#9CC25A" : "#6A8D2F",
    brandSoft: dark ? "#CACA70" : "#8CB35A",
    brandTint: dark ? "rgba(156,194,90,0.14)" : "rgba(106,141,47,0.11)",
    olive: dark ? "#6A8D2F" : "#557126",
    // macros
    protein: dark ? "#F07C96" : "#DD5C7A",
    carbs: dark ? "#F0BE45" : "#DDA41E",
    fat: dark ? "#6CA6F6" : "#4A8BE6",
    // other
    danger: dark ? "#FF6369" : "#E5484D",
    overArc: "rgba(255,142,79,0.35)",
  };
}



// ─── Motion ─────────────────────────────────────────────────────────────────

const SPRING: WithSpringConfig = { damping: 18, stiffness: 220, mass: 0.8 };

// ─── Types & catalogue ──────────────────────────────────────────────────────

export interface CatalogFood {
  id: string;
  name: string;
  /** default portion quantity (in `unit`) */
  qty: number;
  unit: string; // "g" or an i18n key prefix, e.g. "food_slice"
  /** total grams of the default portion */
  grams: number;
  kcal: number;
  p: number;
  c: number;
  f: number;
  color: string;
  icon: LucideIcon;
}

const CATALOG: CatalogFood[] = [
  { id: "avocado-toast", name: "Avocado toast", qty: 1, unit: "food_slice", grams: 120, kcal: 270, p: 7.2, c: 24, f: 16, color: "#7FA43A", icon: Sandwich },
  { id: "boiled-eggs", name: "Boiled eggs", qty: 2, unit: "food_piece", grams: 100, kcal: 148, p: 13, c: 0.7, f: 10.5, color: "#D99A33", icon: Cookie },
  { id: "flat-white", name: "Flat white", qty: 1, unit: "food_cup", grams: 240, kcal: 120, p: 6.4, c: 9.4, f: 6.6, color: "#A9744B", icon: Coffee },
  { id: "salmon-bowl", name: "Grilled salmon bowl", qty: 1, unit: "food_bowl", grams: 450, kcal: 560, p: 50, c: 54, f: 18, color: "#E2774F", icon: Fish },
  { id: "apple", name: "Apple", qty: 1, unit: "food_piece", grams: 180, kcal: 90, p: 0.5, c: 25, f: 0.4, color: "#D6453D", icon: Apple },
  { id: "peanut-bar", name: "Peanut protein bar", qty: 1, unit: "food_bar", grams: 45, kcal: 222, p: 20, c: 23, f: 7.2, color: "#C68A3E", icon: Cookie },
  { id: "banana", name: "Banana", qty: 1, unit: "food_piece", grams: 120, kcal: 110, p: 1.4, c: 29, f: 0.4, color: "#CFA620", icon: Salad },
  { id: "quinoa-bowl", name: "Quinoa power bowl", qty: 1, unit: "food_bowl", grams: 400, kcal: 513, p: 16, c: 80, f: 15, color: "#6E9BD6", icon: Salad },
  { id: "baked-salmon", name: "Baked salmon", qty: 1, unit: "food_fillet", grams: 160, kcal: 309, p: 34, c: 0, f: 19, color: "#E2774F", icon: Fish },
  { id: "brown-rice", name: "Brown rice", qty: 1, unit: "food_cup", grams: 200, kcal: 218, p: 5, c: 45, f: 1.5, color: "#D99A33", icon: Soup },
  { id: "almonds", name: "Roasted almonds", qty: 30, unit: "g", grams: 30, kcal: 174, p: 6, c: 6, f: 15, color: "#A9744B", icon: Nut },
  { id: "fruit-salad", name: "Fruit salad", qty: 1, unit: "food_cup", grams: 150, kcal: 75, p: 1, c: 18, f: 0.5, color: "#CF6B7D", icon: Salad },
  { id: "pancakes", name: "Buttermilk pancakes", qty: 3, unit: "food_piece", grams: 180, kcal: 511, p: 14, c: 64, f: 24, color: "#C68A3E", icon: Cookie },
  { id: "whole-milk", name: "Whole milk", qty: 1, unit: "food_cup", grams: 244, kcal: 149, p: 8, c: 12, f: 7, color: "#A8C6DF", icon: Milk },
  { id: "risotto", name: "Mushroom risotto", qty: 1, unit: "food_bowl", grams: 350, kcal: 328, p: 7, c: 69, f: 1.3, color: "#A9744B", icon: Soup },
  { id: "greek-yoghurt", name: "Greek yoghurt", qty: 1, unit: "food_pot", grams: 170, kcal: 146, p: 15, c: 4, f: 4, color: "#B9C4D6", icon: Soup },
];

const foodById = (id: string) => CATALOG.find((f) => f.id === id)!;

/**
 * Catalogue match by title (case-insensitive). DB rows whose title matches a
 * catalogue food keep the tile colour/icon and re-derive their values from
 * grams (round 3 — the portion model is gone); everything else renders with
 * a neutral tile and is edited by name + grams (AI re-estimate).
 */
export function matchCatalog(title: string): CatalogFood | null {
  const q = title.trim().toLowerCase();
  if (!q) return null;
  return CATALOG.find((f) => f.name.toLowerCase() === q) ?? null;
}

/** A displayed food entry: values stored, time stamped, unique id. */
export interface FoodLogEntry {
  id: string;
  title: string;
  kcal: number;
  p: number;
  c: number;
  f: number;
  grams: number | null;
  /** "HH:MM" (24 h) — when it was logged */
  time: string;
  /** the catalogue food when the title matches (tile + portion model) */
  catalog: CatalogFood | null;
  /**
   * Optimistic row (stage 0008): added this session, still awaiting the AI
   * estimate. kcal/p/c/f are 0 placeholders — the row shows a spinner and
   * "Б – Ж – У –" until `onAdd` resolves. Never persisted.
   */
  pending?: boolean;
}

export interface DayData {
  iso: string;
  date: Date;
  /** chronological (oldest first) */
  entries: FoodLogEntry[];
}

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

/**
 * The real 7-day window: the six previous days + today (last).
 * All days start empty — the caller fills entries.
 */
export function buildWeek(now: Date = new Date()): DayData[] {
  const days: DayData[] = [];
  for (let i = 6; i >= 0; i--) {
    const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() - i);
    days.push({ iso: localIso(d), date: d, entries: [] });
  }
  return days;
}

/** Daily kcal budget ("наш максимум за день", stage 0024 wording). Exported
 *  so the Food charts page draws its dashed limit line at the same value. */
export const GOAL_KCAL = 2100;
/** Daily macro goals in grams. Exported for the Food charts page's dashed
 *  goal lines (stage 0024). */
export const GOALS = { p: 120, c: 230, f: 70 };

// ─── Sample data (standalone dev mode: no `data`/`on` props) ────────────────

let sampleSeq = 0;
function sEntry(foodId: string, time: string, k = 1): FoodLogEntry {
  const f = foodById(foodId);
  return {
    id: `sample-${(sampleSeq += 1)}`,
    title: f.name,
    kcal: Math.round(f.kcal * k),
    p: +(f.p * k).toFixed(1),
    c: +(f.c * k).toFixed(1),
    f: +(f.f * k).toFixed(1),
    grams: Math.round(f.grams * k),
    time,
    catalog: f,
  };
}

const SAMPLE: Data = (() => {
  const days = buildWeek();
  // today — logged (matches the stage-4 sample: eaten 1 520)
  days[6].entries = [
    sEntry("avocado-toast", "07:40"),
    sEntry("boiled-eggs", "07:45"),
    sEntry("flat-white", "07:50"),
    sEntry("salmon-bowl", "12:55"),
    sEntry("apple", "13:10"),
    sEntry("peanut-bar", "16:10"),
    sEntry("banana", "16:20"),
  ];
  // yesterday — logged
  days[5].entries = [
    sEntry("flat-white", "08:00"),
    sEntry("boiled-eggs", "08:05"),
    sEntry("salmon-bowl", "13:00"),
    sEntry("baked-salmon", "19:30"),
    sEntry("fruit-salad", "20:00"),
  ];
  // day 4 — logged
  days[4].entries = [
    sEntry("peanut-bar", "08:00"),
    sEntry("boiled-eggs", "08:10"),
    sEntry("salmon-bowl", "13:00"),
    sEntry("apple", "13:10"),
    sEntry("baked-salmon", "19:30"),
    sEntry("quinoa-bowl", "21:00"),
  ];
  // day 3 — logged (light)
  days[3].entries = [sEntry("avocado-toast", "08:30"), sEntry("flat-white", "08:35")];
  // day 2 — over budget (2 328)
  days[2].entries = [
    sEntry("pancakes", "09:00"),
    sEntry("whole-milk", "09:00"),
    sEntry("fruit-salad", "09:15"),
    sEntry("salmon-bowl", "13:00"),
    sEntry("baked-salmon", "19:30"),
    sEntry("risotto", "19:35"),
    sEntry("peanut-bar", "21:00"),
    sEntry("almonds", "21:05"),
  ];
  // day 1 — empty; day 0 — empty
  return { days, todayIndex: days.length - 1 };
})();

// ─── Derived values ─────────────────────────────────────────────────────────

function dayTotals(day: DayData) {
  let kcal = 0,
    p = 0,
    c = 0,
    f = 0,
    items = 0;
  for (const e of day.entries) {
    kcal += e.kcal;
    p += e.p;
    c += e.c;
    f += e.f;
    items++;
  }
  const budget = GOAL_KCAL;
  return {
    kcal,
    p,
    c,
    f,
    items,
    budget,
    remaining: budget - kcal,
    over: kcal - budget,
  };
}

function dayStatus(day: DayData): "logged" | "empty" | "over" {
  const t = dayTotals(day);
  if (t.items === 0) return "empty";
  if (t.kcal > t.budget) return "over";
  return "logged";
}

// ─── Formatting helpers ─────────────────────────────────────────────────────

function useFmt() {
  const { locale } = useLocale();
  const tag = locale === "ru" ? "ru-RU" : "en-US";
  return useMemo(
    () => ({
      num: (n: number) => Math.round(n).toLocaleString(tag),
      num1: (n: number) =>
        n.toLocaleString(tag, { maximumFractionDigits: 1 }),
      longDate: (d: Date) =>
        d.toLocaleDateString(tag, {
          weekday: "long",
          month: "long",
          day: "numeric",
        }),
      shortDay: (d: Date) => d.toLocaleDateString(tag, { weekday: "short" }),
      weekday: (d: Date) => d.toLocaleDateString(tag, { weekday: "long" }),
    }),
    [tag],
  );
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

/** Eased count-up for the ring, stat numbers and macro bars. */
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

// ─── Contract ───────────────────────────────────────────────────────────────
// What the screen shows (Data) and what it can do (Actions). On its own it
// runs on SAMPLE with local state; the real screen (route) maps the local
// `food_entries` DB into `Data` and writes back through `@/data/local`.

export type Data = {
  days: DayData[];
  /** index into `days` that is "today" */
  todayIndex: number;
};

export type FoodUpdatePatch = {
  /** the new title (every entry — round 3: the name field is on all
      forms; a rename out of the catalogue re-routes the save to the
      AI-estimated path) */
  title?: string;
  /** the new grams (all entries; null = unchanged/unknown) */
  grams?: number | null;
};

export type Actions = {
  /**
   * Manual add: name + grams. The implementation performs the server AI
   * estimate (async) and persists the entry when it resolves; reject on
   * failure. The pattern calls this WITHOUT awaiting (stage 0008
   * optimistic add): it renders a pending row (spinner + "Б – Ж – У –")
   * immediately, closes the sheet right away, then removes the pending
   * row once the promise settles — success toast on resolve, error toast
   * on reject.
   */
  onAdd?: (food: { title: string; grams: number }) => Promise<void>;
  /**
   * Edit: `title`/`grams` for every entry — portions are gone (round 3:
   * grams are the only quantity). Catalogue values re-derive from grams;
   * non-catalogue values re-estimate via AI (a rename changes what the
   * food is, so the stored values are stale). Async where a re-estimate is
   * needed; reject on failure (WITHOUT persisting anything — the local DB
   * keeps the last complete row until this resolves). The pattern calls
   * this WITHOUT awaiting (stage 0008 optimistic edit): the row
   * immediately shows the new title/grams + the kcal spinner, the form
   * collapses right away, then the marker is removed once the promise
   * settles — success toast on resolve, error toast on reject (the row
   * rolls back to its last complete values).
   */
  onUpdate?: (entry: FoodLogEntry, patch: FoodUpdatePatch) => Promise<void>;
  /** Delete by entry id (sync). */
  onDelete?: (entry: FoodLogEntry) => void;
  /**
   * Stage 0021: the top-right header button (a book icon) opens the
   * user's foods-library page ("Мои продукты") — the per-100 g reference
   * values behind the AI estimates, editable in place. Absent → the
   * button is not rendered (sample mode keeps its pre-0021 header).
   */
  onOpenFoods?: () => void;
  /**
   * Stage 0024: the header's chart button (a ChartLine icon, left of the
   * book) opens the Food charts page (kcal/day + macros/day with the
   * dashed limit/goal lines, 7/30/90-day window). Absent → the button is
   * not rendered (sample mode keeps its header as-is).
   */
  onOpenCharts?: () => void;
};

type Props = { data?: Data; on?: Actions };

/**
 * Maps local `food_entries` rows into the screen data: grouped by local
 * day across the 7-day window (older rows fall outside and are not shown),
 * times as local "HH:MM", catalogue matched by title.
 *
 * `now` is the window anchor (the route passes the stage-0012
 * `useToday()` local-midnight value). Stage 0018 clamps it so it can
 * never be OLDER than the real local day — if both of the hook's flip
 * paths are lost overnight (Android froze the process, the foreground
 * event never fired), a stale anchor would pin the window to yesterday
 * forever. The clamp self-heals on any re-render and equals the value
 * the hook converges to.
 */
export function rowsToData(rows: FoodEntry[], now: Date = new Date()): Data {
  // stage 0018: the window anchor can never be older than the real local day
  const fresh = localMidnight(new Date());
  const anchor = fresh.getTime() > now.getTime() ? fresh : now;
  const days = buildWeek(anchor);
  const byIso = new Map(days.map((d) => [d.iso, d]));
  for (const r of rows) {
    const d = new Date(r.eatenAt);
    if (Number.isNaN(d.getTime())) continue;
    const day = byIso.get(localIso(d));
    if (!day) continue;
    day.entries.push({
      id: r.id,
      title: r.title,
      kcal: r.kcal,
      p: r.protein ?? 0,
      c: r.carbs ?? 0,
      f: r.fat ?? 0,
      grams: r.grams,
      time: hm(d),
      catalog: matchCatalog(r.title),
    });
  }
  for (const d of days) d.entries.sort((a, b) => a.time.localeCompare(b.time));
  return { days, todayIndex: days.length - 1 };
}

// ─── Screen ─────────────────────────────────────────────────────────────────

export default function NutritionLogPattern({
  data = SAMPLE,
  on = {},
}: Props) {
  const pal = usePalette();
  const { t } = useLocale();
  const fmt = useFmt();
  const insets = useSafeAreaInsets();
  const toast = useGToast();

  // Local copy so standalone SAMPLE mode can mutate freely; when `data`
  // changes (route re-maps the DB after a mutation/sync) re-sync to it.
  // Adjusted during render (not an effect) — the same pattern the sheets
  // use for their session seeds.
  const [days, setDays] = useState(data.days);
  const [prevDataDays, setPrevDataDays] = useState(data.days);
  if (data.days !== prevDataDays) {
    setPrevDataDays(data.days);
    setDays(data.days);
  }
  const [selected, setSelected] = useState(data.todayIndex);
  // Stage 0018: same day-flip fix as the Health tab — `selected` is an
  // index into the sliding 7-day window, so when the window slides at
  // midnight the same index silently points at an OLDER calendar day
  // (the page shows yesterday's list instead of today's). The window's
  // last-day iso changes ONLY on the rollover → snap the selection to
  // the new "today". A same-day query refetch keeps the iso, so sync
  // cycles never move the user's selection.
  const windowTodayIso = data.days[data.todayIndex].iso;
  const prevWindowTodayIso = React.useRef(windowTodayIso);
  React.useEffect(() => {
    if (prevWindowTodayIso.current !== windowTodayIso) {
      prevWindowTodayIso.current = windowTodayIso;
      setSelected(data.todayIndex);
    }
  }, [windowTodayIso, data.todayIndex]);
  // stage 6 (pt 12/13): the row currently expanded for inline editing (no
  // popup block — the form renders inside the row, with its own Delete
  // button). Only one row is expanded at a time.
  const [editingId, setEditingId] = useState<string | null>(null);
  // stage 0008 (optimistic add): rows added this session that are still
  // awaiting the AI estimate. Pure UI state — the local DB only ever
  // receives COMPLETE rows (the screen's onAdd persists after the
  // estimate resolves). A pending row is removed from this list when the
  // promise settles (success → the real row arrives via the query
  // refetch; failure → the row simply goes away + error toast).
  const [pendingEntries, setPendingEntries] = useState<FoodLogEntry[]>([]);
  const pendingSeq = React.useRef(0);
  // stage 0008 (optimistic edit): rows whose values are being recomputed
  // after an edit (a rename and/or a grams change). Pure UI state, same
  // principle as pending adds — the local DB keeps the last COMPLETE row
  // until the estimate resolves (the screen's onUpdate persists the
  // complete row only after the estimate resolves; on a rejection it
  // never writes, so clearing the marker rolls the row back to its last
  // values). The marker holds the optimistic title/grams the row shows
  // meanwhile.
  const [recomputing, setRecomputing] = useState<
    { id: string; title: string; grams: number | null }[]
  >([]);
  const [addOpen, setAddOpen] = useState(false);
  // round 2.5: the window y of the keyboard top while the IME is open
  // (null when closed) — the add sheet grows to fill the space above it.
  const [kbTop, setKbTop] = useState<number | null>(null);

  // ── pt 13: keep the focused inline field above the keyboard ─────────────
  // Android 15+ (targetSdk 36) enforces edge-to-edge, so the window is NOT
  // resized by the IME — `adjustResize` is silently ignored. The list is
  // therefore wrapped in a KeyboardAvoidingView with behavior "height",
  // which shrinks the viewport so its bottom edge lands exactly on the
  // keyboard top: the KAV computes `bottom = frame.height − (screenY −
  // offset)` and `screenY` is the system's own report of the visible-window
  // bottom (it includes the bottom system bar, which the event's `height`
  // field does NOT — so `height` must not be used for the math). With
  // offset 0 the viewport bottom == real keyboard top, pixel-exact.
  // The KAV's live frame is tracked through the onLayout it forwards to us,
  // so the scroll target below is the shrunken height itself — no
  // re-derivation.
  // RN's built-in scroll-to-focused-input is unreliable, so the field
  // reports its window position on focus and we scroll the list ourselves
  // once the KAV height change has committed. `pendingField` is cleared
  // once consumed (a field focus that never triggers a keyboard — e.g. the
  // catalogue stepper has no text fields — is a no-op).
  const listRef = React.useRef<ScrollViewInstance>(null);
  const scrollYRef = React.useRef(0);
  // the KAV's live frame height (DIP): full height while the keyboard is
  // closed, the shrunken height while it is open — i.e. the window y of the
  // viewport's bottom edge, which is the keyboard top
  const kavLiveRef = React.useRef(0);
  // the KAV's full (keyboard-closed) height — lets the didShow handler tell
  // when the shrunken frame has committed
  const kavFullRef = React.useRef(0);
  const kbHeightRef = React.useRef(0);
  const pendingField = React.useRef<{ pageY: number; height: number } | null>(
    null,
  );
  const scrollFieldIntoView = useCallback((pageY: number, height: number) => {
    const list = listRef.current;
    const kavLive = kavLiveRef.current;
    if (!list || kavLive <= 0 || kbHeightRef.current <= 0) return;
    // the KAV is top-anchored (y = 0), so its live height is the window y of
    // the viewport's bottom edge — the "above the keyboard" line. On Android
    // the KAV's frame IS the shrunken viewport; on iOS ("padding") the frame
    // stays put and the content is pushed up by the keyboard height.
    const visibleBottom =
      kavLive - (Platform.OS === "ios" ? kbHeightRef.current : 0);
    // field bottom lands just above that line (12px breathing room)
    const desiredY = visibleBottom - height - 12;
    const delta = pageY - desiredY;
    if (delta > 0) {
      // new-arch ScrollViewInstance has no scrollBy — scrollTo from the
      // offset tracked in `onScroll`
      list.scrollTo({ y: scrollYRef.current + delta, animated: true });
    }
  }, []);
  const requestFieldVisible = useCallback(
    (pageY: number, height: number) => {
      if (Keyboard.isVisible() && kbHeightRef.current > 0) {
        // keyboard already open (switching fields) — scroll now
        scrollFieldIntoView(pageY, height);
      } else {
        // keyboard opens next — scroll once the KAV height change commits
        pendingField.current = { pageY, height };
      }
    },
    [scrollFieldIntoView],
  );
  React.useEffect(() => {
    // RN 0.88 on Android emits ONLY keyboardDidShow/DidHide (from the IME
    // insets, once the layout has applied) — keyboardWillShow does not
    // exist there, so the height is recorded on didShow.
    const didShow = Keyboard.addListener("keyboardDidShow", (e) => {
      kbHeightRef.current = e.endCoordinates.height;
      // `screenY` is the system's visible-window bottom = the keyboard top
      // (window y, DIPs) — the line the add sheet fills down to.
      setKbTop(e.endCoordinates.screenY);
      const field = pendingField.current;
      if (!field) return;
      pendingField.current = null;
      // wait for the KAV's shrunken frame to commit (its onLayout updates
      // kavLiveRef) — otherwise scrollTo clamps to the old (too small) max
      // scroll. Give up after a few frames and scroll anyway.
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
      setKbTop(null);
    });
    return () => {
      didShow.remove();
      hide.remove();
    };
  }, [scrollFieldIntoView]);

  // stage 0008: pending rows (awaiting the AI estimate) merge into TODAY's
  // list only — they were just added. They contribute 0 kcal/macros until
  // they resolve, so the day totals pick the values up via the query
  // refetch once the real row lands.
  const baseDay =
    selected === data.todayIndex && pendingEntries.length > 0
      ? {
          ...days[selected],
          entries: [...days[selected].entries, ...pendingEntries],
        }
      : days[selected];
  // stage 0008 (optimistic edit): a row under recomputation displays the
  // new title/grams IMMEDIATELY and switches to the pending rendering
  // (spinner + "Б – Ж – У –") until the estimate settles. Unlike pending
  // adds it can live on ANY day (edits happen on past days too), so it is
  // a transform of the selected day's entries rather than a merge. The
  // values are zeroed while unknown — the row contributes 0 to the day
  // totals, like a pending add.
  const day =
    recomputing.length > 0
      ? {
          ...baseDay,
          entries: baseDay.entries.map((e) => {
            const r = recomputing.find((x) => x.id === e.id);
            return r
              ? {
                  ...e,
                  title: r.title,
                  grams: r.grams,
                  catalog: matchCatalog(r.title),
                  kcal: 0,
                  p: 0,
                  c: 0,
                  f: 0,
                  pending: true,
                }
              : e;
          }),
        }
      : baseDay;
  const totals = dayTotals(day);
  const isToday = selected === data.todayIndex;

  const notify = useCallback(
    (node: React.ReactNode, duration = 2600) => {
      // stage 6: toasts at the top of the screen (default is bottom).
      toast.show({ placement: "top", render: () => node, duration });
    },
    [toast],
  );

  const toastCard = useMemo(
    () => ({
      backgroundColor: pal.card,
      borderColor: pal.hairline,
      borderWidth: 1,
      // keep the top toast clear of the status bar
      marginTop: insets.top + 4,
    }),
    [pal, insets.top],
  );

  const addedToast = useCallback(
    (title: string) => (
      <GToast style={toastCard}>
        <GToastTitle style={{ color: pal.strong }}>
          {t("food_toast_added")}: {title}
        </GToastTitle>
        <GToastDescription style={{ color: pal.muted }}>
          {hm(new Date())}
        </GToastDescription>
      </GToast>
    ),
    [toastCard, pal, t],
  );

  // stage 0008 (optimistic edit): fires when the recomputed values land
  // (the row's promise resolved) — mirrors `addedToast`.
  const updatedToast = useCallback(
    (title: string) => (
      <GToast style={toastCard}>
        <GToastTitle style={{ color: pal.strong }}>
          {t("food_toast_updated")}: {title}
        </GToastTitle>
        <GToastDescription style={{ color: pal.muted }}>
          {hm(new Date())}
        </GToastDescription>
      </GToast>
    ),
    [toastCard, pal, t],
  );

  // ── actions (route-provided, or SAMPLE-mode local fallback) ──

  const addLocal = useCallback(
    (entry: FoodLogEntry) => {
      setDays((prev) =>
        prev.map((d, i) =>
          i !== selected
            ? d
            : {
                ...d,
                entries: [...d.entries, entry].sort((a, b) =>
                  a.time.localeCompare(b.time),
                ),
              },
        ),
      );
    },
    [selected],
  );

  const handleAdd = useCallback(
    (food: { title: string; grams: number }) => {
      if (on.onAdd) {
        // stage 0008 (optimistic add): the pending row (spinner + "Б – Ж –
        // У –") appears in the list IMMEDIATELY and the sheet closes
        // without waiting for the AI estimate. onAdd resolves in the
        // background (screen: estimate → persist → refetch); on settle the
        // pending row is removed and the toast fires — success on resolve,
        // error on reject.
        const pendingEntry: FoodLogEntry = {
          id: `pending-${(pendingSeq.current += 1)}`,
          title: food.title,
          kcal: 0,
          p: 0,
          c: 0,
          f: 0,
          grams: food.grams,
          time: hm(new Date()),
          catalog: matchCatalog(food.title),
          pending: true,
        };
        setPendingEntries((prev) => [...prev, pendingEntry]);
        on.onAdd(food)
          .then(() => {
            setPendingEntries((prev) =>
              prev.filter((x) => x.id !== pendingEntry.id),
            );
            notify(addedToast(food.title));
          })
          .catch(() => {
            setPendingEntries((prev) =>
              prev.filter((x) => x.id !== pendingEntry.id),
            );
            notify(
              <GToast style={toastCard}>
                <GToastTitle style={{ color: pal.danger }}>
                  {t("food_ai_failed")}
                </GToastTitle>
              </GToast>,
            );
          });
        return;
      }
      // sample mode: catalogue foods only
      const f = matchCatalog(food.title);
      if (!f) {
        Alert.alert(t("app_name"), t("coming_soon"));
        return;
      }
      const k = f.grams > 0 ? food.grams / f.grams : 1;
      addLocal(sEntry(f.id, hm(new Date()), k));
      notify(addedToast(f.name));
    },
    [on, addLocal, notify, addedToast, t, toastCard, pal],
  );

  const handleUpdate = useCallback(
    (entry: FoodLogEntry, patch: FoodUpdatePatch) => {
      if (on.onUpdate) {
        // stage 0008 (optimistic edit): the row takes the new
        // title/grams IMMEDIATELY and switches its values to the pending
        // rendering (spinner + "Б – Ж – У –"); the form collapses without
        // waiting for anything. on.onUpdate settles in the background
        // (screen: re-estimate when the values are unknown → persist the
        // complete row → refetch); on settle the marker clears and the
        // toast fires — success on resolve (the new values arrive via the
        // query refetch), error on reject (the DB never received the
        // incomplete change, so clearing the marker rolls the row back to
        // its last complete values).
        const title = patch.title ?? entry.title;
        const grams = patch.grams ?? entry.grams;
        setRecomputing((prev) => [
          ...prev.filter((x) => x.id !== entry.id),
          { id: entry.id, title, grams },
        ]);
        setEditingId(null);
        on.onUpdate(entry, patch)
          .then(() => {
            setRecomputing((prev) =>
              prev.filter((x) => x.id !== entry.id),
            );
            notify(updatedToast(title));
          })
          .catch(() => {
            setRecomputing((prev) =>
              prev.filter((x) => x.id !== entry.id),
            );
            notify(
              <GToast style={toastCard}>
                <GToastTitle style={{ color: pal.danger }}>
                  {t("food_ai_failed")}
                </GToastTitle>
              </GToast>,
            );
          });
        return;
      }
      // sample mode: everything is local catalogue math — synchronous.
      const title = patch.title ?? entry.title;
      const f = matchCatalog(title);
      if (f) {
        // round 3: catalogue entries edit grams only — values re-derive
        // from the grams (canonical kcal model).
        const g = patch.grams ?? entry.grams ?? f.grams;
        const k = f.grams > 0 ? g / f.grams : 1;
        const next = {
          ...entry,
          title,
          kcal: Math.round(f.kcal * k),
          p: +(f.p * k).toFixed(1),
          c: +(f.c * k).toFixed(1),
          f: +(f.f * k).toFixed(1),
          grams: Math.round(g),
        };
        setDays((prev) =>
          prev.map((d) => ({
            ...d,
            entries: d.entries.map((e) => (e.id === entry.id ? next : e)),
          })),
        );
      } else if (patch.title !== undefined || patch.grams !== undefined) {
        const next = {
          ...entry,
          title: patch.title ?? entry.title,
          grams: patch.grams ?? entry.grams,
        };
        setDays((prev) =>
          prev.map((d) => ({
            ...d,
            entries: d.entries.map((e) => (e.id === entry.id ? next : e)),
          })),
        );
      }
      // collapse the inline editing (the row re-renders with the new values)
      setEditingId(null);
      notify(
        <GToast style={toastCard}>
          <GToastTitle style={{ color: pal.strong }}>
            {t("food_toast_saved")}
          </GToastTitle>
        </GToast>,
      );
    },
    [on, notify, toastCard, pal, t, updatedToast],
  );

  // pt 12/13: tap toggles inline editing for a row (opening one closes any
  // other expanded row).
  const handleEditingToggle = useCallback((entry: FoodLogEntry) => {
    setEditingId((cur) => (cur === entry.id ? null : entry.id));
  }, []);

  const handleDelete = useCallback(
    (entry: FoodLogEntry) => {
      // stage 6: delete by the entry's unique id — the stage-4 bug
      // (deleting by food name hit the first same-named entry in an
      // earlier section) is gone by construction.
      if (on.onDelete) {
        on.onDelete(entry);
      } else {
        setDays((prev) =>
          prev.map((d) => ({
            ...d,
            entries: d.entries.filter((e) => e.id !== entry.id),
          })),
        );
      }
      setEditingId(null);
      notify(
        <GToast style={toastCard}>
          <GToastTitle style={{ color: pal.strong }}>
            {t("food_toast_removed")}: {entry.title}
          </GToastTitle>
        </GToast>,
      );
    },
    [on, notify, toastCard, pal, t],
  );

  return (
    <View className="flex-1" style={{ backgroundColor: pal.pageBg }}>
      {/* pt 13: on Android 15+ the IME does not resize the window
          (edge-to-edge is enforced for targetSdk 36) — the KAV (behavior
          "height") shrinks the viewport instead, so the list gains scroll
          room equal to the keyboard height. It wraps the list only: the add
          sheet keeps its own (unchanged) keyboard behaviour. Its onLayout is
          forwarded to us and feeds `kavLiveRef` (the shrunken height = the
          keyboard-top line). */}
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
            paddingTop: insets.top + 8,
            paddingBottom: insets.bottom + 24,
            paddingHorizontal: 16,
            gap: 14,
          }}
          showsVerticalScrollIndicator={false}
          // pt 13: keep taps on the inline form's buttons working while a field
          // is focused (and let RN scroll a focused field above the keyboard).
          keyboardShouldPersistTaps="handled"
        >
          {/* header (stage 6: no profile circle; stage 0021: the
              top-right book button opens the foods-library page;
              stage 0024: the chart button opens the Food charts page) */}
          <View className="flex-row items-end" style={{ marginTop: 4, gap: 8 }}>
            <View className="flex-1">
              <RNText
                style={{ color: pal.muted, fontSize: 13, fontWeight: "500" }}
              >
                {fmt.longDate(day.date)}
              </RNText>
              <RNText
                style={{
                  color: pal.strong,
                  fontSize: 29,
                  fontWeight: "800",
                  marginTop: 2,
                }}
              >
                {isToday ? t("today") : fmt.weekday(day.date)}
              </RNText>
            </View>
            {on.onOpenCharts ? (
              // Stage 0024: the same 32 dp chip idiom as the book next
              // to it (the Health tab's ChartLine button, stage 0017).
              <GPressable
                onPress={() => on.onOpenCharts?.()}
                accessibilityLabel={t("food_chart")}
                className="items-center justify-center rounded-full"
                style={{
                  width: 32,
                  height: 32,
                  backgroundColor: pal.nested,
                  borderWidth: 1,
                  borderColor: pal.hairline,
                  marginBottom: 5,
                }}
              >
                <ChartLine size={16} color={pal.muted} strokeWidth={2.2} />
              </GPressable>
            ) : null}
            {on.onOpenFoods ? (
              // The Health tab's header-button idiom (stage 0017): a
              // 32 dp rounded chip with a 16 dp lucide icon.
              <GPressable
                onPress={() => on.onOpenFoods?.()}
                accessibilityLabel={t("foods_title")}
                className="items-center justify-center rounded-full"
                style={{
                  width: 32,
                  height: 32,
                  backgroundColor: pal.nested,
                  borderWidth: 1,
                  borderColor: pal.hairline,
                  marginBottom: 5,
                }}
              >
                <BookOpen size={16} color={pal.muted} strokeWidth={2.2} />
              </GPressable>
            ) : null}
          </View>
  
          <WeekStrip
            pal={pal}
            days={days}
            selected={selected}
            onSelect={(i) => {
              setSelected(i);
              setEditingId(null);
            }}
          />
  
          {/* everything below re-mounts on day switch → count-ups and the ring
              sweep replay, like the reference */}
          <Animated.View
            key={selected}
            entering={FadeInDown.duration(240)}
            className="gap-[14px]"
          >
            <SummaryCard pal={pal} totals={totals} />
  
            <FoodSection
              pal={pal}
              day={day}
              totals={totals}
              isToday={isToday}
              editingId={editingId}
              onEditingToggle={handleEditingToggle}
              onAdd={() => setAddOpen(true)}
              onUpdate={handleUpdate}
              onFieldFocus={requestFieldVisible}
              onDelete={handleDelete}
            />
          </Animated.View>
        </ScrollView>
      </KeyboardAvoidingView>

      <AddFoodSheet
        open={addOpen}
        remaining={totals.remaining}
        days={days}
        pal={pal}
        keyboardTop={kbTop}
        topInset={insets.top}
        onClose={() => setAddOpen(false)}
        onAdd={handleAdd}
      />
    </View>
  );
}

// ─── Week strip ─────────────────────────────────────────────────────────────

function WeekStrip({
  pal,
  days,
  selected,
  onSelect,
}: {
  pal: Palette;
  days: DayData[];
  selected: number;
  onSelect: (i: number) => void;
}) {
  const fmt = useFmt();
  return (
    <View className="flex-row gap-1">
      {days.map((d, i) => {
        const status = dayStatus(d);
        const active = i === selected;
        const dot =
          status === "over" ? pal.danger : status === "empty" ? pal.faint : pal.brand;
        return (
          <DayTab
            key={d.iso}
            active={active}
            pal={pal}
            labelTop={fmt.shortDay(d.date)}
            labelBottom={String(d.date.getDate())}
            dot={dot}
            accessibilityLabel={fmt.longDate(d.date)}
            onPress={() => onSelect(i)}
          />
        );
      })}
    </View>
  );
}

function DayTab({
  active,
  pal,
  labelTop,
  labelBottom,
  dot,
  onPress,
  accessibilityLabel,
}: {
  active: boolean;
  pal: Palette;
  labelTop: string;
  labelBottom: string;
  dot: string;
  onPress: () => void;
  accessibilityLabel: string;
}) {
  return (
    <GButton
      size="icon"
      onPress={onPress}
      accessibilityLabel={accessibilityLabel}
      className="h-[58px] flex-1 flex-col gap-0 rounded-xl items-center justify-center"
      style={{
        backgroundColor: active ? pal.brandTint : "transparent",
        borderWidth: 1,
        borderColor: active ? pal.brandTint : "transparent",
      }}
    >
      <RNText
        style={{
          fontSize: 11,
          fontWeight: "500",
          color: active ? pal.strong : pal.muted,
        }}
      >
        {labelTop}
      </RNText>
      <RNText
        style={{
          fontSize: 16,
          fontWeight: "700",
          color: active ? pal.strong : pal.muted,
          marginTop: 1,
        }}
      >
        {labelBottom}
      </RNText>
      <View
        style={{
          width: 5,
          height: 5,
          borderRadius: 3,
          backgroundColor: dot,
          marginTop: 4,
        }}
      />
    </GButton>
  );
}

// ─── Summary card ───────────────────────────────────────────────────────────

function SummaryCard({
  pal,
  totals,
}: {
  pal: Palette;
  totals: ReturnType<typeof dayTotals>;
}) {
  const { t } = useLocale();
  const fmt = useFmt();
  const eatenAnim = useCountUp(totals.kcal);
  const remainingAnim = useCountUp(Math.max(0, totals.remaining));
  const overAnim = useCountUp(Math.max(0, totals.over));
  const pAnim = useCountUp(totals.p);
  const cAnim = useCountUp(totals.c);
  const fAnim = useCountUp(totals.f);

  const centerLabel = totals.over > 0 ? t("food_over") : t("food_remaining");
  const centerValue = totals.over > 0 ? overAnim : remainingAnim;

  return (
    <View
      className="rounded-3xl p-4"
      style={{ backgroundColor: pal.card, borderWidth: 1, borderColor: pal.hairline }}
    >
      <View className="flex-row" style={{ gap: 16 }}>
        <CalorieRing
          pal={pal}
          eaten={eatenAnim}
          budget={totals.budget}
          over={totals.over > 0}
          label={centerLabel}
          value={fmt.num(centerValue)}
        />
        <View className="flex-1 justify-center" style={{ gap: 8 }}>
          <StatRow label={t("food_goal")} value={fmt.num(GOAL_KCAL)} unit={t("kcal")} pal={pal} />
          <StatRow label={t("food_eaten")} value={fmt.num(eatenAnim)} unit={t("kcal")} pal={pal} />
        </View>
      </View>

      <View className="flex-row" style={{ gap: 12, marginTop: 16 }}>
        <MacroBar pal={pal} label={t("protein")} color={pal.protein} now={Math.floor(pAnim)} goal={GOALS.p} fmt={fmt} />
        <MacroBar pal={pal} label={t("carbs")} color={pal.carbs} now={Math.floor(cAnim)} goal={GOALS.c} fmt={fmt} />
        <MacroBar pal={pal} label={t("fat")} color={pal.fat} now={Math.floor(fAnim)} goal={GOALS.f} fmt={fmt} />
      </View>
    </View>
  );
}

function StatRow({
  label,
  value,
  unit,
  pal,
}: {
  label: string;
  value: string;
  unit: string;
  pal: Palette;
}) {
  return (
    <View className="flex-row items-center justify-between">
      <RNText style={{ color: pal.muted, fontSize: 12.5, fontWeight: "500" }}>
        {label}
      </RNText>
      <RNText style={{ color: pal.strong, fontSize: 15, fontWeight: "700" }}>
        {value}{" "}
        <RNText style={{ color: pal.muted, fontSize: 11, fontWeight: "500" }}>
          {unit}
        </RNText>
      </RNText>
    </View>
  );
}

const RING_SIZE = 136;
const RING_R = 62;
const RING_C = 2 * Math.PI * RING_R;

function CalorieRing({
  pal,
  eaten,
  budget,
  over,
  label,
  value,
}: {
  pal: Palette;
  eaten: number;
  budget: number;
  over: boolean;
  label: string;
  value: string;
}) {
  const { t } = useLocale();
  const frac = Math.min(1, budget > 0 ? eaten / budget : 0);
  const arc = RING_C * frac;
  return (
    <View
      style={{ width: RING_SIZE, height: RING_SIZE }}
      accessibilityRole="img"
      accessibilityLabel={`${value} ${t("kcal")} ${over ? t("food_over") : t("food_remaining")}`}
    >
      <Svg width={RING_SIZE} height={RING_SIZE}>
        <Defs>
          <LinearGradient id="nlArc" x1="0" y1="0" x2="1" y2="1">
            <Stop offset="0" stopColor={pal.brandSoft} />
            <Stop offset="1" stopColor={pal.brand} />
          </LinearGradient>
        </Defs>
        <Circle cx={RING_SIZE / 2} cy={RING_SIZE / 2} r={RING_R} stroke={pal.track} strokeWidth={12} fill="none" />
        {over && (
          <Circle cx={RING_SIZE / 2} cy={RING_SIZE / 2} r={RING_R} stroke={pal.overArc} strokeWidth={12} fill="none" />
        )}
        {arc > 0 && (
          <Circle
            cx={RING_SIZE / 2}
            cy={RING_SIZE / 2}
            r={RING_R}
            stroke="url(#nlArc)"
            strokeWidth={12}
            strokeLinecap="round"
            fill="none"
            strokeDasharray={`${arc} ${RING_C - arc}`}
            transform={`rotate(-90 ${RING_SIZE / 2} ${RING_SIZE / 2})`}
          />
        )}
      </Svg>
      <View className="absolute inset-0 items-center justify-center" pointerEvents="none">
        <RNText style={{ color: pal.muted, fontSize: 10.5, fontWeight: "600" }}>
          {label}
        </RNText>
        <RNText
          style={{ color: pal.strong, fontSize: 22, fontWeight: "800", marginTop: 1 }}
        >
          {value}
        </RNText>
        <RNText style={{ color: pal.muted, fontSize: 11, fontWeight: "500" }}>
          {t("kcal")}
        </RNText>
      </View>
    </View>
  );
}

function MacroBar({
  pal,
  label,
  color,
  now,
  goal,
  fmt,
}: {
  pal: Palette;
  label: string;
  color: string;
  now: number;
  goal: number;
  fmt: ReturnType<typeof useFmt>;
}) {
  const { t } = useLocale();
  const pct = Math.min(100, (now / goal) * 100);
  return (
    <View className="flex-1">
      <GProgress
        value={pct}
        min={0}
        max={100}
        style={{ backgroundColor: pal.track }}
      >
        <GProgressFilledTrack style={{ backgroundColor: color }} />
      </GProgress>
      <View className="flex-row items-center justify-between" style={{ marginTop: 6 }}>
        <RNText style={{ color: pal.muted, fontSize: 11.5, fontWeight: "500" }}>
          {label}
        </RNText>
        <RNText style={{ color, fontSize: 11.5, fontWeight: "700" }}>
          {fmt.num(now)} / {goal} {t("grams")}
        </RNText>
      </View>
    </View>
  );
}

// ─── Food section (single chronological list, stage 6) ──────────────────────

function FoodSection({
  pal,
  day,
  totals,
  isToday,
  editingId,
  onEditingToggle,
  onAdd,
  onUpdate,
  onFieldFocus,
  onDelete,
}: {
  pal: Palette;
  day: DayData;
  totals: ReturnType<typeof dayTotals>;
  isToday: boolean;
  /** the row currently expanded for inline editing. */
  editingId: string | null;
  onEditingToggle: (entry: FoodLogEntry) => void;
  onAdd: () => void;
  // stage 0008 (optimistic edit): synchronous from the form's point of
  // view — the row updates + collapses immediately, the re-estimate
  // settles in the background (success/error toasts are screen-level).
  onUpdate: (entry: FoodLogEntry, patch: FoodUpdatePatch) => void;
  /** a text field focused (its window `pageY` + height) — scroll it above the
      keyboard when the IME shows. */
  onFieldFocus: (pageY: number, height: number) => void;
  onDelete: (entry: FoodLogEntry) => void;
}) {
  const { t } = useLocale();
  const fmt = useFmt();
  const plural = usePlural();

  const entries = day.entries;

  return (
    <View>
      <View className="flex-row items-center justify-between">
        <View className="flex-1 pr-2">
          <RNText style={{ color: pal.strong, fontSize: 16.5, fontWeight: "700" }}>
            {t("food_log")}
          </RNText>
          {entries.length > 0 && (
            <RNText style={{ color: pal.muted, fontSize: 12.5, marginTop: 1 }}>
              {entries.length}{" "}
              {plural(entries.length, t("food_item_one"), t("food_item_few"), t("food_item_many"))}
            </RNText>
          )}
        </View>
        {entries.length > 0 && (
          <RNText style={{ color: pal.strong, fontSize: 14, fontWeight: "700" }}>
            {fmt.num(totals.kcal)}{" "}
            <RNText style={{ color: pal.muted, fontSize: 11, fontWeight: "500" }}>
              {t("kcal")}
            </RNText>
          </RNText>
        )}
        {isToday && (
          <GButton
            size="pill"
            onPress={onAdd}
            accessibilityLabel={t("food_add_food")}
            className="ml-2"
            style={{ backgroundColor: pal.brandTint }}
          >
            <Plus size={13} color={pal.brand} strokeWidth={2.6} />
            <GButtonText style={{ color: pal.brand, fontWeight: "700" }}>
              {t("add")}
            </GButtonText>
          </GButton>
        )}
      </View>

      <View style={{ marginTop: 10, gap: 8 }}>
        {entries.length === 0 ? (
          <View>
            <RNText
              style={{ color: pal.strong, fontSize: 14, fontWeight: "600" }}
            >
              {t("food_nothing")}
            </RNText>
            <RNText style={{ color: pal.muted, fontSize: 12.5, marginTop: 2 }}>
              {t("food_empty_hint")}
            </RNText>
            {isToday && (
              <GButton
                size="lg"
                onPress={onAdd}
                accessibilityLabel={t("food_add_food")}
                className="w-full mt-3"
                style={{ backgroundColor: pal.brandTint }}
              >
                <Plus size={15} color={pal.brand} strokeWidth={2.6} />
                <GButtonText
                  style={{ color: pal.brand, fontWeight: "700", fontSize: 13 }}
                >
                  {t("food_add_food")}
                </GButtonText>
              </GButton>
            )}
          </View>
        ) : (
          entries.map((e) => (
            <FoodRow
              key={e.id}
              entry={e}
              pal={pal}
              expanded={editingId === e.id}
              onExpandToggle={() => onEditingToggle(e)}
              onSave={(patch) => onUpdate(e, patch)}
              onFieldFocus={onFieldFocus}
              onDelete={() => onDelete(e)}
              fmt={fmt}
            />
          ))
        )}
      </View>
    </View>
  );
}

function FoodRow({
  entry,
  pal,
  expanded,
  onExpandToggle,
  onSave,
  onFieldFocus,
  onDelete,
  fmt,
}: {
  entry: FoodLogEntry;
  pal: Palette;
  /** inline-edit state — the row is expanded with its form (pt 12/13). */
  expanded: boolean;
  onExpandToggle: () => void;
  onSave: (patch: FoodUpdatePatch) => void;
  onFieldFocus: (pageY: number, height: number) => void;
  onDelete: () => void;
  fmt: ReturnType<typeof useFmt>;
}) {
  const { t } = useLocale();
  // grams column: always grams (round 3 — portions/units are gone);
  // nothing for entries stored without grams (the header shows "–").
  const portion =
    entry.grams != null ? `${entry.grams} ${t("grams")}` : "";

  // ── pt 12/13: expanded = inline editing (no popup block), animated ──────
  // The card is always one container: the header line (tap toggles) + the
  // form under it. The form sits in a clip wrapper whose height animates
  // 0 ⇄ its measured content height (content fades with it), so the row
  // grows/shrinks smoothly — accordion style. While closing, the form stays
  // mounted until the spring has landed, then unmounts (state resets; it
  // mounts fresh on every expand). Delete lives in the form's footer.
  // Because the form lives in the page ScrollView, a focused field is
  // scrolled above the keyboard by the page (see the KAV block).
  const progress = useSharedValue(0); // 0 = collapsed, 1 = expanded
  const formH = useSharedValue(0); // measured form content height
  const [renderForm, setRenderForm] = React.useState(expanded);
  // render-phase adjustment: expanding mounts the form immediately (before
  // the first effect runs); collapsing never unmounts here — the form stays
  // until the closing spring has landed (callback below)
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
        borderRadius: 16,
        overflow: "hidden",
        backgroundColor: pal.card,
        borderWidth: 1,
        borderColor: pal.hairline,
      }}
    >
      <GButton
        size="icon"
        // tap opens inline editing (or closes it); delete lives in the form.
        // stage 0008: pending rows have no values yet — the tap is a no-op
        // (there is nothing to edit or delete).
        onPress={entry.pending ? () => {} : onExpandToggle}
        accessibilityLabel={
          entry.pending
            ? `${entry.title}, ${entry.time}, ${t("food_ai_estimating")}`
            : `${entry.title}, ${entry.time}, ${entry.kcal} ${t("kcal")}`
        }
        accessibilityState={{ expanded }}
        className="h-[56px] w-full px-3"
        style={{ backgroundColor: "transparent" }}
      >
        <RowHeader
          entry={entry}
          pal={pal}
          portion={portion}
          fmt={fmt}
        />
      </GButton>
      {renderForm && (
        <Animated.View style={[{ overflow: "hidden" }, formClip]}>
          {/* Content is absolutely positioned so its intrinsic height is
              measured independently of the clip's animated height — a plain
              child of a height-0 overflow-hidden box is measured at 0, which
              would pin the animation target at 0. The clip still reveals/hides
              it via overflow: hidden. */}
          <Animated.View
            style={[
              { position: "absolute", top: 0, left: 0, right: 0 },
              formFade,
            ]}
            onLayout={(e) => {
              formH.value = e.nativeEvent.layout.height;
            }}
          >
            <FoodRowEditForm
              entry={entry}
              pal={pal}
              onSave={onSave}
              onDelete={onDelete}
              onFieldFocus={onFieldFocus}
              onCancel={onExpandToggle}
            />
          </Animated.View>
        </Animated.View>
      )}
    </View>
  );
}

/**
 * The row's display line — round 5: the food tile is GONE, the TIME takes
 * its place (left column, highlighted in the brand/lime color — the user's
 * choice) and the GRAMS move out of the sub-line into their own right-hand
 * column before the kcal value. Title + macros (Б/Ж/У) stay in the middle.
 * It is the header of every row (collapsed and expanded inline-editing), so
 * the two states never drift apart.
 */
function RowHeader({
  entry,
  pal,
  portion,
  fmt,
}: {
  entry: FoodLogEntry;
  pal: Palette;
  portion: string;
  fmt: ReturnType<typeof useFmt>;
}) {
  const { t } = useLocale();
  // stage 0008: an optimistic row awaiting the AI estimate — the kcal slot
  // shows a spinner and the macro sub-line shows dashes ("Б – Ж – У –").
  const pending = entry.pending === true;
  return (
    <View className="flex-row items-center w-full">
      {/* time replaces the food tile: fixed-width column, brand lime */}
      <RNText
        style={{
          color: pal.brand,
          fontSize: 12.5,
          fontWeight: "700",
          width: 42,
        }}
      >
        {entry.time}
      </RNText>
      <View className="flex-1" style={{ marginLeft: 6 }}>
        <RNText
          numberOfLines={1}
          style={{ color: pal.strong, fontSize: 14, fontWeight: "600" }}
        >
          {entry.title}
        </RNText>
        <View
          className="flex-row items-center"
          style={{ marginTop: 2, gap: 4 }}
        >
          <RNText
            style={{
              color: pal.protein,
              fontSize: 11.5,
              fontWeight: "600",
            }}
          >
            {pending ? "Б –" : `Б ${fmt.num1(entry.p)}`}
          </RNText>
          <RNText style={{ color: pal.fat, fontSize: 11.5, fontWeight: "600" }}>
            {pending ? "Ж –" : `Ж ${fmt.num1(entry.f)}`}
          </RNText>
          <RNText
            style={{ color: pal.carbs, fontSize: 11.5, fontWeight: "600" }}
          >
            {pending ? "У –" : `У ${fmt.num1(entry.c)}`}
          </RNText>
        </View>
      </View>
      {/* grams — their own column (user): right-aligned, fixed width so
          the kcal column stays aligned; legacy rows without grams show "–" */}
      <RNText
        numberOfLines={1}
        style={{
          width: 56,
          textAlign: "right",
          color: portion ? pal.muted : pal.faint,
          fontSize: 12.5,
        }}
      >
        {portion || "–"}
      </RNText>
      {pending ? (
        <EstimatingSpinner pal={pal} />
      ) : (
        <RNText
          style={{
            color: pal.strong,
            fontSize: 14,
            fontWeight: "700",
            marginLeft: 8,
          }}
        >
          {fmt.num(entry.kcal)}
          <RNText
            style={{ color: pal.muted, fontSize: 11, fontWeight: "500" }}
          >{" "}
            {t("kcal")}
          </RNText>
        </RNText>
      )}
    </View>
  );
}

/**
 * stage 0008: the "estimating" spinner on an optimistic row — replaces the
 * kcal value until the AI estimate lands. The same Reanimated ring idiom
 * as the auth-pattern spinners (sign-in / sign-up / forgot-password),
 * sized down for the row: muted base ring + brand arc.
 */
function EstimatingSpinner({ pal }: { pal: Palette }) {
  const { t } = useLocale();
  const r = useSharedValue(0);
  useEffect(() => {
    r.value = withRepeat(
      withTiming(360, { duration: 800, easing: Easing.linear }),
      -1,
    );
  }, [r]);
  const style = useAnimatedStyle(() => ({
    transform: [{ rotate: `${r.value}deg` }],
  }));
  return (
    <Animated.View
      accessibilityLabel={t("food_ai_estimating")}
      style={[
        {
          width: 14,
          height: 14,
          borderRadius: 7,
          borderWidth: 2,
          borderColor: pal.muted,
          borderTopColor: pal.brand,
          marginLeft: 8,
        },
        style,
      ]}
    />
  );
}

/**
 * Inline editing form (pt 13) — the content the edit sheet used to hold,
 * now mounted inside the expanded row. Round 3: grams are the only
 * quantity and the name is editable for **every** entry (catalogue and
 * non-catalogue alike); the kcal/100 g line follows the live name — a name
 * that still matches the catalogue re-derives values from grams, a renamed
 * entry leaves the catalogue and re-estimates via AI when the grams
 * change. A focused field scrolls the whole form above the keyboard (the
 * page's KAV logic targets the footer — round 2).
 */
function FoodRowEditForm({
  entry,
  pal,
  onSave,
  onDelete,
  onFieldFocus,
  onCancel,
}: {
  entry: FoodLogEntry;
  pal: Palette;
  // stage 0008 (optimistic edit): synchronous — the pattern applies the
  // patch to the row (new title/grams + the kcal spinner) and collapses
  // the form immediately; the re-estimate settles in the background.
  onSave: (patch: FoodUpdatePatch) => void;
  /** the page's per-id delete — the in-form Delete button (pt 12). */
  onDelete: () => void;
  onFieldFocus: (pageY: number, height: number) => void;
  onCancel: () => void;
}) {
  const { t } = useLocale();
  const food = entry.catalog ?? null;

  // Delete confirmation (pt 12): the small square Delete button arms a
  // confirm state; the footer switches to Отмена / "Удалить точно?" and the
  // second tap deletes. It disarms itself after 3 s.
  const [confirmingDelete, setConfirmingDelete] = React.useState(false);
  React.useEffect(() => {
    if (!confirmingDelete) return;
    const tmo = setTimeout(() => setConfirmingDelete(false), 3000);
    return () => clearTimeout(tmo);
  }, [confirmingDelete]);

  // On focus, report the FOOTER's window position (the form's bottom) so the
  // page scrolls the whole form — header + fields + buttons — above the
  // keyboard (pt 13). With the focused field as the target, the footer sat
  // below it, i.e. behind the IME, and the buttons were untappable.
  const focusField = () => {
    footerRef.current?.measureInWindow((_x, y, _width, height) => {
      onFieldFocus(y, height);
    });
  };

  // The form mounts fresh on every expansion, so seeding once from `entry`
  // is the whole session — no last-target tracking like the old sheet needed.
  // Round 3: grams are the only quantity — one grams field for catalogue
  // and non-catalogue entries alike (the unit/portion mode is gone). The
  // name field is on EVERY entry (round 3 follow-up): renaming an entry
  // out of the catalogue turns it into an AI-estimated one.
  const [title, setTitle] = useState(entry.title);
  const [gramsStr, setGramsStr] = useState(
    entry.grams != null
      ? String(entry.grams)
      : food
        ? String(food.grams)
        : "",
  );

  // Double-submit guard (stage 0008, same as AddFoodSheet): state updates
  // are async, so a second tap landing before the re-render would pass
  // `noChange` again and submit twice (two re-estimates, two DB writes).
  // The ref is checked + set SYNCHRONOUSLY inside save. The form mounts
  // fresh on every expansion, so the ref starts false — no reset needed
  // (unlike the sheet, which stays mounted across sessions).
  const submittedRef = React.useRef(false);

  // the form's footer (the scroll target above the keyboard — the whole
  // form, not just the focused field; round-2 fix).
  const footerRef = React.useRef<ViewInstance>(null);

  // "changed" only when the user typed a non-empty value that differs from
  // the stored one — an empty grams field means "keep the original grams".
  // Applies to every entry (round 3: grams are the only quantity).
  const gramsNum =
    gramsStr.trim() === ""
      ? null
      : Math.max(
          1,
          Math.round(Number.parseFloat(gramsStr.replace(",", ".")) || 0),
        );
  const gramsChanged = gramsNum != null && gramsNum !== entry.grams;
  const titleChanged = title.trim() !== "" && title.trim() !== entry.title;
  const noChange = !gramsChanged && !titleChanged;
  // live catalogue match against the (editable) name — the kcal/100 g
  // line follows the current text; renaming away from the catalogue makes
  // it disappear (the entry becomes AI-estimated on save).
  const matched = matchCatalog(title);
  const per100 = matched
    ? Math.round((matched.kcal / matched.grams) * 100)
    : null;

  // stage 0008 (optimistic edit): SYNCHRONOUS — hand the patch to the
  // pattern, which updates the row immediately (new title/grams + the
  // kcal spinner) and collapses the form without waiting for anything.
  // The re-estimate (when the values are unknown) settles in the
  // background; its success/error toasts are screen-level, so the form
  // has no busy state and no error path anymore ("Рассчитываем…" moved to
  // the row itself via the pending rendering).
  const save = () => {
    if (noChange || submittedRef.current) return;
    submittedRef.current = true;
    onSave({
      title: title.trim() || entry.title,
      grams: gramsNum ?? entry.grams,
    });
  };

  const inputStyle = {
    backgroundColor: pal.nested,
    borderWidth: 1,
    borderColor: pal.hairline,
  } as const;

  return (
    <View className="px-3" style={{ paddingTop: 10, paddingBottom: 14 }}>
      <Eyebrow text={t("food_name_ph")} pal={pal} />
      <View>
        <GInput className="mt-2" style={inputStyle}>
          <GInputField
            placeholder={t("food_name_ph")}
            placeholderTextColor={pal.faint}
            style={{ color: pal.strong }}
            value={title}
            onChangeText={setTitle}
            onFocus={focusField}
          />
        </GInput>
      </View>
      <Eyebrow text={t("food_grams_label")} pal={pal} />
      <View>
        <GInput className="mt-2" style={inputStyle}>
          <GInputField
            placeholder={t("food_grams_ph")}
            placeholderTextColor={pal.faint}
            keyboardType="numeric"
            style={{ color: pal.strong }}
            value={gramsStr}
            onChangeText={setGramsStr}
            onFocus={focusField}
          />
        </GInput>
      </View>
      {per100 != null && (
        <RNText
          style={{
            color: pal.muted,
            fontSize: 12,
            marginTop: 6,
            textAlign: "center",
          }}
        >
          {per100} {t("food_per100g")}
        </RNText>
      )}

      {confirmingDelete ? (
        // armed by the small Delete icon: "Отмена" drops back to the normal
        // footer, the danger button confirms (second tap) the delete.
        <View className="flex-row" style={{ marginTop: 14, gap: 10 }}>
          <GButton
            size="lg"
            onPress={() => setConfirmingDelete(false)}
            accessibilityLabel={t("cancel")}
            className="flex-1"
            style={{ backgroundColor: pal.nested }}
          >
            <GButtonText style={{ color: pal.strong, fontWeight: "700" }}>
              {t("cancel")}
            </GButtonText>
          </GButton>
          <GButton
            size="lg"
            onPress={onDelete}
            accessibilityLabel={`${t("food_delete_confirm")} ${entry.title}`}
            className="flex-[2]"
            style={{ backgroundColor: pal.danger }}
          >
            <GButtonText style={{ color: "#FFFFFF", fontWeight: "700" }}>
              {t("food_delete_confirm")}
            </GButtonText>
          </GButton>
        </View>
      ) : (
        <View
          ref={footerRef}
          className="flex-row items-center"
          style={{ marginTop: 14, gap: 10 }}
        >
          <GButton
            size="lg"
            onPress={onCancel}
            accessibilityLabel={t("cancel")}
            className="flex-1"
            style={{ backgroundColor: pal.nested }}
          >
            <GButtonText style={{ color: pal.strong, fontWeight: "700" }}>
              {t("cancel")}
            </GButtonText>
          </GButton>
          <GButton
            size="lg"
            onPress={save}
            disabled={noChange}
            accessibilityLabel={t("food_save")}
            className="flex-1"
            style={{ backgroundColor: pal.brand }}
          >
            <GButtonText
              style={{
                color: pal.dark ? "#141710" : "#FFFFFF",
                fontWeight: "800",
              }}
            >
              {t("save")}
            </GButtonText>
          </GButton>
          {/* small square delete (icon only) — arms the confirm state */}
          <GButton
            size="icon"
            onPress={() => setConfirmingDelete(true)}
            accessibilityLabel={`${t("delete")} ${entry.title}`}
            className="h-11 w-11 shrink-0 rounded-xl"
            style={{ backgroundColor: pal.danger }}
          >
            <Trash2 size={17} color="#FFFFFF" />
          </GButton>
        </View>
      )}
    </View>
  );
}

// ─── Sheet shell (gluestack Overlay + Reanimated motion) ────────────────────
// The gluestack BottomSheet build requires @gorhom/bottom-sheet (a native
// module, not installed here) — a full native rebuild. The sheet shell
// (spring + drag + backdrop) is custom; the overlay primitive it sits on is
// gluestack's `Overlay` (the provider is mounted at the root). Sheets stay
// mounted through their close animation, so the parent keeps them rendered
// and toggles `open`.

function Sheet({
  open,
  onClose,
  pal,
  header,
  children,
  height,
  bottom,
  hideGrabber,
}: {
  open: boolean;
  onClose: () => void;
  pal: Palette;
  header: React.ReactNode;
  children: React.ReactNode;
  /** optional fixed content height — children may then use flex-1 */
  height?: number;
  /**
   * offset from the screen bottom (the gluestack Overlay is full-screen
   * absolute, so screen coordinates). Round 3: while the IME is up the add
   * sheet lifts its bottom edge to the keyboard top — then its inner
   * ScrollView ends exactly at the keyboard and the recent list can
   * actually scroll (a full-screen sheet hid ~1000 px of its viewport
   * behind the IME, so a short list was judged "not scrollable").
   */
  bottom?: number;
  /**
   * round 4: hide the grabber handle — when the sheet reaches the screen
   * top the handle would sit under the status bar (next to the punch-hole
   * camera) where it is meaningless and collides with the clock/icons.
   */
  hideGrabber?: boolean;
}) {
  const [mounted, setMounted] = useState(open);
  const heightRef = useSharedValue(640);
  const offset = useSharedValue(760); // 0 = fully open
  const backdrop = useSharedValue(0);
  const drag = useSharedValue(0);

  // Mount on open, adjusted during render (the close path unmounts from the
  // timer below, after the exit animation finishes).
  if (open && !mounted) {
    setMounted(true);
  }

  const closeRef = React.useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);
  const jsClose = React.useCallback(() => {
    closeRef.current();
  }, []);

  useEffect(() => {
    if (open) {
      const id = requestAnimationFrame(() => {
        offset.value = withSpring(0, SPRING);
        backdrop.value = withTiming(1, {
          duration: 220,
          easing: Easing.out(Easing.quad),
        });
      });
      return () => cancelAnimationFrame(id);
    }
    if (!mounted) return;
    offset.value = withSpring(heightRef.value, SPRING);
    backdrop.value = withTiming(0, {
      duration: 200,
      easing: Easing.in(Easing.quad),
    });
    const id = setTimeout(() => setMounted(false), 420);
    return () => clearTimeout(id);
  }, [open, mounted, offset, backdrop, heightRef]);

  const gesture = usePanGesture({
    onActivate: () => {
      "worklet";
      drag.value = 0;
    },
    onUpdate: (e) => {
      "worklet";
      drag.value = Math.max(0, e.translationY);
    },
    onFinalize: () => {
      "worklet";
      const dy = drag.value;
      drag.value = 0;
      if (dy > 110) runOnJS(jsClose)();
    },
  });

  const contentStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: Math.max(0, offset.value + drag.value) }],
  }));
  const backdropStyle = useAnimatedStyle(() => ({ opacity: backdrop.value }));

  if (!mounted) return null;

  return (
    <Overlay isOpen isKeyboardDismissable={false}>
      <Animated.View
        className="absolute inset-0"
        style={[{ backgroundColor: "rgba(0,0,0,0.55)" }, backdropStyle]}
      />
      <Animated.View
        className="absolute left-0 right-0 bottom-0"
        style={[
          {
            backgroundColor: pal.card,
            borderTopLeftRadius: 24,
            borderTopRightRadius: 24,
            ...(height != null ? { height } : null),
            ...(bottom != null ? { bottom } : null),
          },
          contentStyle,
        ]}
        onLayout={(e) => {
          heightRef.value = e.nativeEvent.layout.height;
        }}
      >
        <GestureDetector gesture={gesture}>
          <Animated.View>
            {!hideGrabber && (
              <View className="items-center" style={{ paddingTop: 8, paddingBottom: 2 }}>
                <View
                  style={{
                    width: 36,
                    height: 4,
                    borderRadius: 2,
                    backgroundColor: pal.track,
                  }}
                />
              </View>
            )}
            {header}
          </Animated.View>
        </GestureDetector>
        {children}
      </Animated.View>
    </Overlay>
  );
}

// ─── Add-food sheet (stage 6: name + grams → AI; recent list; no barcode,
//     no tabs. Round 3: a recent-item tap PREFILLS the name field (no
//     instant add); with the keyboard open the sheet spans exactly the
//     space above it. Round 4: the header inputs (name + grams + Add) sit
//     on ONE row to save vertical space; "recent" is a wrapping TAG CLOUD
//     (name + kcal/100 g, no scroll); in top mode the header pads to just
//     below the status bar (safe-area top inset) + no grabber.) ─────────

function AddFoodSheet({
  open,
  remaining,
  days,
  pal,
  keyboardTop,
  topInset,
  onClose,
  onAdd,
}: {
  open: boolean;
  remaining: number;
  days: DayData[];
  pal: Palette;
  /**
   * window y of the keyboard top (DIPs) while the IME is open, null when it
   * is closed — while the IME is up the sheet goes full-height, so the
   * bottom-anchored sheet occupies the whole space above the keyboard
   * (title, both inputs, Add button and the recent list all stay visible);
   * closed it is the default 62 % bottom sheet.
   */
  keyboardTop: number | null;
  /**
   * safe-area top inset (status bar + camera cutout height, DIPs). In top
   * mode the sheet starts at the screen top — the header pads itself down
   * to just below the status bar with this value (a fixed 24 pt sat
   * "flush against the camera", a 140 pt pad was "too low" — user reports).
   */
  topInset: number;
  onClose: () => void;
  /**
   * stage 0008: called WITHOUT awaiting — the screen renders the
   * optimistic pending row immediately; the sheet closes right away and
   * the AI estimate settles in the background (success/error toasts are
   * fired by the screen, not the sheet).
   */
  onAdd: (food: { title: string; grams: number }) => void;
}) {
  const { t } = useLocale();
  const fmt = useFmt();
  const [query, setQuery] = useState("");
  const [grams, setGrams] = useState("");

  // Double-submit guard (stage 0008 device pass): state updates are async,
  // so a second tap landing before the re-render would pass `canSubmit`
  // again and submit twice (two pending rows, two AI calls). The ref is
  // checked + set SYNCHRONOUSLY inside submit, so same-frame double-taps
  // are caught. Reset when a new session opens (effect below).
  const submittedRef = React.useRef(false);

  // Reset the form when a new session opens (the sheet stays mounted across
  // close animations, so `open` is the session boundary). Adjusting state
  // during render — not an effect — keeps it out of the commit phase.
  // (stage 0008 removed the `busy` state — submit is synchronous, the AI
  // wait moved to the pending row in the list.)
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setQuery("");
      setGrams("");
    }
  }
  // Refs must not be touched during render (eslint), so the guard reset
  // lives in an effect — it runs well before any tap could land.
  React.useEffect(() => {
    if (open) submittedRef.current = false;
  }, [open]);

  // Most-recently logged first (across the week), deduped by title; falls
  // back to the catalogue defaults when nothing is logged yet.
  const recent = useMemo<FoodLogEntry[]>(() => {
    const seen = new Map<string, FoodLogEntry>();
    for (let i = days.length - 1; i >= 0; i--) {
      const es = days[i].entries;
      for (let j = es.length - 1; j >= 0; j--) {
        const e = es[j];
        const k = e.title.toLowerCase();
        if (!seen.has(k)) seen.set(k, e);
      }
    }
    if (seen.size > 0) return [...seen.values()].slice(0, 40);
    return CATALOG.map((f) => ({
      id: `cat-${f.id}`,
      title: f.name,
      kcal: f.kcal,
      p: f.p,
      c: f.c,
      f: f.f,
      grams: f.grams,
      time: "",
      catalog: f,
    }));
  }, [days]);

  const q = query.trim().toLowerCase();
  const rows = q
    ? recent.filter((e) => e.title.toLowerCase().includes(q))
    : recent;

  const gramsNum = Number.parseFloat(grams.replace(",", "."));
  const canSubmit =
    query.trim().length > 0 && Number.isFinite(gramsNum) && gramsNum > 0;

  // stage 0008: submit is SYNCHRONOUS — the screen renders the optimistic
  // pending row (spinner + "Б – Ж – У –") immediately and the sheet closes
  // without waiting for the AI estimate; onAdd's promise settles in the
  // background. So there is no busy state here, and the sheet no longer
  // shows the failure toast itself — failures surface on the screen (the
  // pending row goes away + the screen-level error toast).
  const submit = () => {
    if (!canSubmit || submittedRef.current) return;
    submittedRef.current = true;
    onAdd({ title: query.trim(), grams: gramsNum });
    setQuery("");
    setGrams("");
    onClose();
  };

  const inputStyle = {
    backgroundColor: pal.nested,
    borderWidth: 1,
    borderColor: pal.hairline,
  } as const;

  // Keyboard open → the sheet spans exactly the space the keyboard left
  // (screen top → keyboard top): `height = keyboardTop` and lifted off the
  // screen bottom by the keyboard height. Crucially its bottom edge sits ON
  // the keyboard top, so the inner recent-list ScrollView ends there too —
  // a full-screen sheet instead hid ~1000 px of the ScrollView behind the
  // IME and a short list then "had nothing to scroll" (round 3 follow-up:
  // the user could not scroll the recent list with the keyboard up).
  // Closed → the default 62 % bottom sheet.
  const screenH = Dimensions.get("screen").height;
  const kbOpen = keyboardTop != null && keyboardTop > 400;
  const sheetHeight = kbOpen ? Math.round(keyboardTop) : Math.round(screenH * 0.62);
  const sheetBottom = kbOpen ? Math.round(screenH - keyboardTop) : 0;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      pal={pal}
      height={sheetHeight}
      bottom={sheetBottom}
      hideGrabber={kbOpen}
      header={
        open ? (
          // round 4 (revised twice): in top mode the grabber is hidden and
          // the header pads itself down to just below the status bar /
          // camera cutout — paddingTop = the safe-area top inset (the page
          // passes `insets.top`). Fixed offsets were rejected twice: 24 pt
          // sat "flush against the camera", 140 pt was "too low"; the inset
          // is "a little below the camera" on any device. In 62 % mode the
          // header is at its natural 24 pt from the sheet top (grabber + 10).
          <View
            className="px-4"
            style={{ marginTop: 10, ...(kbOpen ? { paddingTop: topInset } : null) }}
          >
            <View className="flex-row items-center justify-between">
              <View className="flex-1 pr-2">
                <RNText
                  style={{ color: pal.strong, fontSize: 17, fontWeight: "800" }}
                >
                  {t("food_add_food")}
                </RNText>
                <RNText style={{ color: pal.muted, fontSize: 12.5, marginTop: 1 }}>
                  {fmt.num(Math.max(0, remaining))} {t("kcal")}{" "}
                  {t("food_left_today")}
                </RNText>
              </View>
              <GButton
                size="icon"
                onPress={onClose}
                accessibilityLabel={t("food_close")}
                className="h-9 w-9 rounded-full"
                style={{ backgroundColor: pal.nested }}
              >
                <X size={16} color={pal.muted} />
              </GButton>
            </View>

            {/* round 4 (revised three times): row 1 = the name input on its
                own, full width; row 2 = the grams input stretches (flex-1,
                so the pair fills the whole row — the user wanted THE GRAMS
                input stretched, not the button) + the Add button with the
                "+" icon, fit-content width, h-10 = the GInput's height. */}
            <GInput className="mt-3" style={inputStyle}>
              <GInputSlot>
                <Search size={15} color={pal.muted} />
              </GInputSlot>
              <GInputField
                placeholder={t("food_name_ph")}
                placeholderTextColor={pal.faint}
                style={{ color: pal.strong }}
                value={query}
                onChangeText={setQuery}
              />
            </GInput>
            <View className="flex-row items-center mt-2" style={{ gap: 8 }}>
              {/* the grams input stretches — together with the fit-content
                  Add button it fills the whole row (user: "надо наоборот
                  растянуть 'граммы'"). */}
              <GInput className="flex-1" style={inputStyle}>
                <GInputField
                  placeholder={t("food_grams_ph")}
                  placeholderTextColor={pal.faint}
                  keyboardType="numeric"
                  style={{ color: pal.strong, textAlign: "center" }}
                  value={grams}
                  onChangeText={setGrams}
                />
              </GInput>
              <GButton
                size="lg"
                onPress={submit}
                disabled={!canSubmit}
                accessibilityLabel={t("food_add_food")}
                // h-10 = the GInput's height (the lg variant is h-11): the
                // button and the grams input are the same height; w-fit —
                // the GRAMS input is the stretchy one, the button is
                // fit-content.
                className="h-10 w-fit rounded-xl"
                style={{ backgroundColor: pal.brand }}
              >
                <Plus
                  size={15}
                  color={pal.dark ? "#141710" : "#FFFFFF"}
                  strokeWidth={2.6}
                />
                <GButtonText
                  style={{
                    color: pal.dark ? "#141710" : "#FFFFFF",
                    fontWeight: "800",
                  }}
                >
                  {t("add")}
                </GButtonText>
              </GButton>
            </View>
          </View>
        ) : null
      }
    >
      {open ? (
        // round 4 (revised): a tag cloud, not a list — each tag is the name
        // + the kcal-per-100 g number (no captions, no icons, no extra
        // labels); tags wrap, so the block never needs to scroll. A tag tap
        // PREFILLS the name field (round 3 behaviour, unchanged).
        // flex: 1 — the cloud block is the STRETCHY part of the sheet: in
        // top mode it fills everything down to the keyboard top, while the
        // header keeps a fixed distance from the sheet top (user: "тянуться
        // должен блок с облаком тегов").
        <View
          className="px-4 flex-1"
          style={{ paddingTop: 14, paddingBottom: 24 }}
        >
          <RNText
            style={{
              color: pal.muted,
              fontSize: 11,
              fontWeight: "700",
              textTransform: "uppercase",
              letterSpacing: 0.6,
              paddingVertical: 4,
            }}
          >
            {t("food_recent")}
          </RNText>
          <View
            style={{ flexDirection: "row", flexWrap: "wrap", gap: 8, marginTop: 6 }}
          >
            {rows.map((e) => {
              // kcal per 100 g for the tag number: from the entry's stored
              // values when it has grams, else the catalogue portion;
              // entries with neither show the stored total kcal.
              const per100 = e.grams
                ? Math.round((e.kcal / e.grams) * 100)
                : e.catalog
                  ? Math.round((e.catalog.kcal / e.catalog.grams) * 100)
                  : null;
              // The number is the kcal-per-100 g value ONLY: legacy rows
              // with neither grams nor a catalogue match would otherwise
              // show their raw total kcal as if it were per 100 g (the
              // user called those "непонятные цифры") — such tags show
              // the name alone.
              return (
                <GButton
                  key={e.id}
                  size="pill"
                  onPress={() => setQuery(e.title)}
                  accessibilityLabel={
                    per100 != null ? `${e.title}, ${per100} ${t("food_per100g")}` : e.title
                  }
                  style={{ backgroundColor: pal.brandTint }}
                >
                  <GButtonText
                    numberOfLines={1}
                    style={{
                      color: pal.strong,
                      fontSize: 13,
                      fontWeight: "600",
                    }}
                  >
                    {e.title}
                  </GButtonText>
                  {per100 != null && (
                    <GButtonText
                      style={{ color: pal.brand, fontSize: 13, fontWeight: "800" }}
                    >
                      {per100}
                    </GButtonText>
                  )}
                </GButton>
              );
            })}
            {rows.length === 0 && (
              <RNText
                style={{
                  color: pal.muted,
                  fontSize: 13,
                  textAlign: "center",
                  padding: 16,
                }}
              >
                {t("food_nothing")}
              </RNText>
            )}
          </View>
        </View>
      ) : null}
    </Sheet>
  );
}

function Eyebrow({ text, pal }: { text: string; pal: Palette }) {
  return (
    <RNText
      style={{
        color: pal.muted,
        fontSize: 11,
        fontWeight: "700",
        textTransform: "uppercase",
        letterSpacing: 0.6,
        marginTop: 16,
      }}
    >
      {text}
    </RNText>
  );
}

