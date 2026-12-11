/**
 * "Nutrition log" — the gluestack pattern screen (https://gluestack.io/preview/nutrition-log)
 * rebuilt for the Food tab.
 *
 * The original is a Pro pattern (code unavailable on this gluestack plan), so
 * the screen is reconstructed from the live preview: the recorded structure,
 * palettes, sample data and interaction states live in
 * `docs/stages/0004-food-nutrition-pattern/log.md`.
 *
 * gluestack-ui v5 components where they can express the reference
 * (Button, Input, Progress, Radio, Tabs, Toast, Overlay, Avatar — see
 * `@/components/ui/gluestack`); plain RN + Reanimated where gluestack cannot
 * (the gradient calorie ring, the water glasses, and the sheet shell —
 * gluestack's BottomSheet build needs @gorhom/bottom-sheet, a native module
 * not installed here: this stage keeps the JS-only rebuild).
 *
 * No photos: each food keeps its tinted tile + icon in place of the
 * reference's Unsplash photos.
 *
 * Contract: same Data/Actions convention as `settings.tsx` — on its own it
 * runs on SAMPLE data with local state; a later stage wires real data.
 */
import {
  GAvatar,
  GAvatarFallbackText,
  GButton,
  GButtonText,
  GInput,
  GInputField,
  GInputSlot,
  GProgress,
  GProgressFilledTrack,
  GRadio,
  GRadioGroup,
  GRadioIndicator,
  GRadioLabel,
  GTabs,
  GTabsIndicator,
  GTabsList,
  GTabsTrigger,
  GTabsTriggerText,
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
import { Alert, ScrollView, Text as RNText, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  Apple,
  Coffee,
  Cookie,
  Fish,
  Milk,
  Minus,
  Nut,
  Pencil,
  Plus,
  type LucideIcon,
  Salad,
  ScanBarcode,
  Sandwich,
  Search,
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
  withSpring,
  withTiming,
  type WithSpringConfig,
} from "react-native-reanimated";
import { GestureDetector, usePanGesture } from "react-native-gesture-handler";
import { Circle, Defs, LinearGradient, Stop, Svg } from "react-native-svg";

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
    water: dark ? "#3CC4E0" : "#1EA9C6",
    danger: dark ? "#FF6369" : "#E5484D",
    overArc: "rgba(255,142,79,0.35)",
  };
}

/** `hex` at `alpha` opacity, as rgba(). */
function tint(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

// ─── Motion ─────────────────────────────────────────────────────────────────

const SPRING: WithSpringConfig = { damping: 18, stiffness: 220, mass: 0.8 };

// ─── Types & sample data ────────────────────────────────────────────────────

export type MealId = "breakfast" | "lunch" | "dinner" | "snacks";
const MEALS: MealId[] = ["breakfast", "lunch", "dinner", "snacks"];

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

export interface DayEntry {
  foodId: string;
  qty: number; // in the food's unit
}

export interface DayData {
  iso: string;
  date: Date;
  burned: number;
  water: number; // litres, step 0.25
  meals: Record<MealId, DayEntry[]>;
}

function mkEntries(...ids: string[]): DayEntry[] {
  return ids.map((foodId) => ({ foodId, qty: foodById(foodId).qty }));
}

/** The reference week: Wed 2026-11-25 → Tue 2026-12-01 ("today"). */
function D(iso: string): Date {
  return new Date(`${iso}T12:00:00`);
}

const GOAL_KCAL = 2100;
const GOALS = { p: 120, c: 230, f: 70 };
const WATER_GOAL = 2; // litres
const GLASS = 0.25; // litres

const SAMPLE_DAYS: DayData[] = [
  {
    iso: "2026-11-25",
    date: D("2026-11-25"),
    burned: 320,
    water: 1.0,
    meals: {
      breakfast: mkEntries("flat-white", "apple"),
      lunch: mkEntries("quinoa-bowl"),
      dinner: mkEntries("baked-salmon", "brown-rice"),
      snacks: [],
    },
  },
  {
    iso: "2026-11-26",
    date: D("2026-11-26"),
    burned: 260,
    water: 1.5,
    meals: {
      breakfast: mkEntries("flat-white", "boiled-eggs"),
      lunch: mkEntries("salmon-bowl"),
      dinner: mkEntries("baked-salmon"),
      snacks: mkEntries("fruit-salad"),
    },
  },
  {
    iso: "2026-11-27",
    date: D("2026-11-27"),
    burned: 390,
    water: 0.25,
    meals: {
      breakfast: mkEntries("peanut-bar", "boiled-eggs"),
      lunch: mkEntries("salmon-bowl", "apple"),
      dinner: mkEntries("baked-salmon"),
      snacks: mkEntries("quinoa-bowl"),
    },
  },
  {
    iso: "2026-11-28",
    date: D("2026-11-28"),
    burned: 0,
    water: 0.75,
    meals: { breakfast: [], lunch: [], dinner: [], snacks: [] },
  },
  {
    iso: "2026-11-29",
    date: D("2026-11-29"),
    burned: 150,
    water: 0.5,
    meals: {
      breakfast: mkEntries("pancakes", "whole-milk", "fruit-salad"),
      lunch: mkEntries("salmon-bowl"),
      dinner: mkEntries("baked-salmon", "risotto"),
      snacks: mkEntries("peanut-bar", "almonds"),
    },
  },
  {
    iso: "2026-11-30",
    date: D("2026-11-30"),
    burned: 350,
    water: 2.0,
    meals: {
      breakfast: mkEntries("avocado-toast", "flat-white"),
      lunch: mkEntries("quinoa-bowl"),
      dinner: mkEntries("salmon-bowl"),
      snacks: [],
    },
  },
  {
    iso: "2026-12-01",
    date: D("2026-12-01"),
    burned: 380,
    water: 1.25,
    meals: {
      breakfast: mkEntries("avocado-toast", "boiled-eggs", "flat-white"),
      lunch: mkEntries("salmon-bowl", "apple"),
      dinner: [],
      snacks: mkEntries("peanut-bar", "banana"),
    },
  },
];

// ─── Derived values ─────────────────────────────────────────────────────────

interface FoodValues {
  kcal: number;
  p: number;
  c: number;
  f: number;
  grams: number;
}

function entryValues(e: DayEntry): FoodValues {
  const food = foodById(e.foodId);
  const k = e.qty / food.qty; // portion multiplier
  return {
    kcal: Math.round(food.kcal * k),
    p: +(food.p * k).toFixed(1),
    c: +(food.c * k).toFixed(1),
    f: +(food.f * k).toFixed(1),
    grams: Math.round(food.grams * k),
  };
}

function dayTotals(day: DayData) {
  let kcal = 0,
    p = 0,
    c = 0,
    f = 0,
    items = 0;
  for (const m of MEALS) {
    for (const e of day.meals[m]) {
      const v = entryValues(e);
      kcal += v.kcal;
      p += v.p;
      c += v.c;
      f += v.f;
      items++;
    }
  }
  const budget = GOAL_KCAL + day.burned;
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

function mealTotal(day: DayData, meal: MealId): number {
  return day.meals[meal].reduce((s, e) => s + entryValues(e).kcal, 0);
}

// ─── Formatting helpers ─────────────────────────────────────────────────────

function d12(h: number, m: number): string {
  const ampm = h >= 12 ? "PM" : "AM";
  const hh = h % 12 === 0 ? 12 : h % 12;
  return `${hh}:${String(m).padStart(2, "0")} ${ampm}`;
}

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

/** Human unit word for a food quantity ("1 pc", "2 pcs", "30 g"). */
function useUnitWord() {
  const { t } = useLocale();
  const plural = usePlural();
  return useCallback(
    (n: number, label: string) =>
      label === "g"
        ? t("grams")
        : plural(n, t(`${label}_one`), t(`${label}_few`), t(`${label}_many`)),
    [t, plural],
  );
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

// Meal meta-times: the reference shows the logged time, or "usually around".
const USUAL_TIMES: Record<MealId, string> = {
  breakfast: d12(7, 40),
  lunch: d12(12, 55),
  dinner: d12(19, 30),
  snacks: d12(16, 10),
};
const LOGGED_TIMES: Record<MealId, string> = {
  breakfast: d12(7, 40),
  lunch: d12(12, 55),
  dinner: d12(19, 30),
  snacks: d12(16, 10),
};

// ─── Contract ───────────────────────────────────────────────────────────────
// What the screen shows (Data) and what it can do (Actions). On its own it
// runs on SAMPLE with local state; a later stage plugs in real data and
// handlers (profile, barcode). Unwired actions answer with "coming soon".

export type Data = {
  days: DayData[];
  /** index into `days` that is "today" */
  todayIndex: number;
};
export type Actions = {
  /** The profile circle (a no-op in the reference too). */
  onProfile?: () => void;
  /** The "Scan a barcode" row (no camera module in this stage). */
  onScan?: () => void;
};
type Props = { data?: Data; on?: Actions };

const SAMPLE: Data = { days: SAMPLE_DAYS, todayIndex: 6 };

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

  const [days, setDays] = useState(data.days);
  const [selected, setSelected] = useState(data.todayIndex);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [addMeal, setAddMeal] = useState<MealId | null>(null);
  const [editTarget, setEditTarget] = useState<{
    entry: DayEntry;
    meal: MealId;
  } | null>(null);

  const day = days[selected];
  const totals = dayTotals(day);
  const isToday = selected === data.todayIndex;

  const notify = useCallback(
    (node: React.ReactNode, duration = 2600) => {
      toast.show({ render: () => node, duration });
    },
    [toast],
  );

  const toastCard = useMemo(
    () => ({ backgroundColor: pal.card, borderColor: pal.hairline, borderWidth: 1 }),
    [pal],
  );

  // ── actions ──

  const addFood = useCallback(
    (meal: MealId, foodId: string) => {
      const food = foodById(foodId);
      setDays((prev) =>
        prev.map((d, i) =>
          i !== selected
            ? d
            : {
                ...d,
                meals: {
                  ...d.meals,
                  [meal]: [...d.meals[meal], { foodId, qty: food.qty }],
                },
              },
        ),
      );
      notify(
        <GToast style={toastCard}>
          <GToastTitle style={{ color: pal.strong }}>
            {t("food_toast_added")}: {food.name}
          </GToastTitle>
          <GToastDescription style={{ color: pal.muted }}>
            {t(`food_${meal}`)}
          </GToastDescription>
        </GToast>,
      );
    },
    [selected, pal, t, toastCard, notify],
  );

  const deleteEntry = useCallback(
    (foodId: string) => {
      const food = foodById(foodId);
      setDays((prev) =>
        prev.map((d, i) => {
          if (i !== selected) return d;
          const meals = { ...d.meals };
          for (const m of MEALS) {
            const idx = meals[m].findIndex((e) => e.foodId === foodId);
            if (idx >= 0) {
              meals[m] = meals[m].filter((_, j) => j !== idx);
              break;
            }
          }
          return { ...d, meals };
        }),
      );
      setExpandedId(null);
      notify(
        <GToast style={toastCard}>
          <GToastTitle style={{ color: pal.strong }}>
            {t("food_toast_removed")}: {food.name}
          </GToastTitle>
        </GToast>,
      );
    },
    [selected, pal, t, toastCard, notify],
  );

  const updateEntry = useCallback(
    (sourceMeal: MealId, foodId: string, patch: { qty: number; meal: MealId }) => {
      setDays((prev) =>
        prev.map((d, i) => {
          if (i !== selected) return d;
          const idx = d.meals[sourceMeal].findIndex((e) => e.foodId === foodId);
          if (idx < 0) return d;
          const meals = { ...d.meals };
          const updated: DayEntry = { ...meals[sourceMeal][idx], qty: patch.qty };
          if (patch.meal !== sourceMeal) {
            meals[sourceMeal] = meals[sourceMeal].filter((_, j) => j !== idx);
            meals[patch.meal] = [...meals[patch.meal], updated];
          } else {
            meals[sourceMeal] = meals[sourceMeal].map((e, j) =>
              j === idx ? updated : e,
            );
          }
          return { ...d, meals };
        }),
      );
      setEditTarget(null);
      notify(
        <GToast style={toastCard}>
          <GToastTitle style={{ color: pal.strong }}>
            {t("food_toast_saved")}
          </GToastTitle>
        </GToast>,
      );
    },
    [selected, pal, t, toastCard, notify],
  );

  const setWater = useCallback(
    (litres: number) => {
      setDays((prev) =>
        prev.map((d, i) => (i === selected ? { ...d, water: litres } : d)),
      );
    },
    [selected],
  );

  const tapGlass = (i: number) => {
    const target = +(i * GLASS).toFixed(2);
    setWater(day.water === target ? 0 : target);
  };

  const onProfileTap = () => {
    if (on.onProfile) on.onProfile();
    else Alert.alert(t("app_name"), t("coming_soon"));
  };

  const onScanTap = () => {
    if (on.onScan) on.onScan();
    else Alert.alert(t("app_name"), t("coming_soon"));
  };

  // ── insight ──

  const insight = useMemo(() => {
    if (totals.items === 0) {
      return {
        text: t("food_insight_empty").replace(
          "{day}",
          fmt.weekday(day.date),
        ),
        cta: null as null | { label: string; kcal: number; action: () => void },
      };
    }
    if (totals.over > 0) {
      return {
        text: t("food_insight_over").replace("{n}", fmt.num(totals.over)),
        cta: null,
      };
    }
    const pct = Math.floor((totals.p / GOALS.p) * 100);
    if (pct < 95) {
      return {
        text: t("food_insight_protein").replace("{pct}", String(pct)),
        cta: {
          label: t("food_add_yoghurt"),
          kcal: foodById("greek-yoghurt").kcal,
          action: () => addFood("snacks", "greek-yoghurt"),
        },
      };
    }
    return { text: t("food_insight_ok"), cta: null };
  }, [totals, day, t, fmt, addFood]);

  return (
    <View className="flex-1" style={{ backgroundColor: pal.pageBg }}>
      <ScrollView
        contentContainerStyle={{
          paddingTop: insets.top + 8,
          paddingBottom: insets.bottom + 24,
          paddingHorizontal: 16,
          gap: 14,
        }}
        showsVerticalScrollIndicator={false}
      >
        {/* header */}
        <View
          className="flex-row items-center justify-between"
          style={{ marginTop: 4 }}
        >
          <View className="flex-1 pr-3">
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
          <ProfileCircle pal={pal} onPress={onProfileTap} label={t("food_profile")} />
        </View>

        <WeekStrip
          pal={pal}
          days={days}
          selected={selected}
          onSelect={(i) => {
            setSelected(i);
            setExpandedId(null);
          }}
        />

        {/* everything below re-mounts on day switch → count-ups and the ring
            sweep replay, like the reference */}
        <Animated.View
          key={selected}
          entering={FadeInDown.duration(240)}
          className="gap-[14px]"
        >
          <SummaryCard pal={pal} day={day} totals={totals} />

          {MEALS.map((m) => (
            <MealSection
              key={m}
              pal={pal}
              meal={m}
              day={day}
              total={mealTotal(day, m)}
              expandedId={expandedId}
              onToggle={(foodId) =>
                setExpandedId((cur) => (cur === foodId ? null : foodId))
              }
              onAdd={() => setAddMeal(m)}
              onEdit={(entry) => setEditTarget({ entry, meal: m })}
              onDelete={deleteEntry}
              isToday={isToday}
              remaining={totals.remaining}
            />
          ))}

          <WaterCard
            pal={pal}
            water={day.water}
            onGlass={tapGlass}
          />

          <InsightCard pal={pal} eyebrow={t("food_ripe")} text={insight.text} cta={insight.cta} />
        </Animated.View>
      </ScrollView>

      <AddFoodSheet
        open={addMeal !== null}
        meal={addMeal}
        remaining={totals.remaining}
        days={days}
        pal={pal}
        onClose={() => setAddMeal(null)}
        onQuickAdd={(foodId) => {
          if (addMeal) {
            addFood(addMeal, foodId);
            setAddMeal(null);
          }
        }}
        onScan={onScanTap}
      />

      <EditEntrySheet
        open={editTarget !== null}
        target={editTarget}
        pal={pal}
        onClose={() => setEditTarget(null)}
        onSave={(sourceMeal, foodId, qty, meal) =>
          updateEntry(sourceMeal, foodId, { qty, meal })
        }
      />
    </View>
  );
}

// ─── Profile circle ─────────────────────────────────────────────────────────

function ProfileCircle({
  pal,
  onPress,
  label,
}: {
  pal: Palette;
  onPress: () => void;
  label: string;
}) {
  return (
    <GButton
      size="icon"
      onPress={onPress}
      accessibilityLabel={label}
      className="h-[42px] w-[42px] rounded-full"
      style={{ backgroundColor: pal.brandTint }}
    >
      <GAvatar
        className="h-10 w-10 rounded-full"
        style={{ backgroundColor: pal.brand }}
      >
        <GAvatarFallbackText
          style={{ color: pal.dark ? "#141710" : "#FFFFFF", fontSize: 14 }}
        >
          M
        </GAvatarFallbackText>
      </GAvatar>
    </GButton>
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
  day,
  totals,
}: {
  pal: Palette;
  day: DayData;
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
          <StatRow label={t("food_burned")} value={fmt.num(day.burned)} unit={t("kcal")} pal={pal} />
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

// ─── Meal section ───────────────────────────────────────────────────────────

function MealSection({
  pal,
  meal,
  day,
  total,
  expandedId,
  onToggle,
  onAdd,
  onEdit,
  onDelete,
  isToday,
  remaining,
}: {
  pal: Palette;
  meal: MealId;
  day: DayData;
  total: number;
  expandedId: string | null;
  onToggle: (foodId: string) => void;
  onAdd: () => void;
  onEdit: (entry: DayEntry) => void;
  onDelete: (foodId: string) => void;
  isToday: boolean;
  remaining: number;
}) {
  const { t } = useLocale();
  const fmt = useFmt();
  const plural = usePlural();
  const unitWord = useUnitWord();

  const entries = day.meals[meal];
  const name = t(`food_${meal}`);
  const meta =
    entries.length > 0
      ? `${LOGGED_TIMES[meal]} · ${entries.length} ${plural(
          entries.length,
          t("food_item_one"),
          t("food_item_few"),
          t("food_item_many"),
        )}`
      : `${t("food_usually")} ${USUAL_TIMES[meal]}`;

  const hint =
    meal === "dinner" && isToday && remaining > 0
      ? t("food_hint_dinner_left").replace("{n}", fmt.num(remaining))
      : t(`food_hint_${meal}`);

  return (
    <View>
      <View className="flex-row items-center justify-between">
        <View className="flex-1 pr-2">
          <RNText style={{ color: pal.strong, fontSize: 16.5, fontWeight: "700" }}>
            {name}
          </RNText>
          <RNText style={{ color: pal.muted, fontSize: 12.5, marginTop: 1 }}>
            {meta}
          </RNText>
        </View>
        {entries.length > 0 && (
          <RNText style={{ color: pal.strong, fontSize: 14, fontWeight: "700" }}>
            {fmt.num(total)}{" "}
            <RNText style={{ color: pal.muted, fontSize: 11, fontWeight: "500" }}>
              {t("kcal")}
            </RNText>
          </RNText>
        )}
        <GButton
          size="pill"
          onPress={onAdd}
          accessibilityLabel={`${t("food_add_food_to")} ${name}`}
          className="ml-2"
          style={{ backgroundColor: pal.brandTint }}
        >
          <Plus size={13} color={pal.brand} strokeWidth={2.6} />
          <GButtonText style={{ color: pal.brand, fontWeight: "700" }}>
            {t("add")}
          </GButtonText>
        </GButton>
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
              {hint}
            </RNText>
            <GButton
              size="lg"
              onPress={onAdd}
              accessibilityLabel={`${t("food_add_food_to")} ${name}`}
              className="w-full mt-3"
              style={{ backgroundColor: pal.brandTint }}
            >
              <Plus size={15} color={pal.brand} strokeWidth={2.6} />
              <GButtonText
                style={{ color: pal.brand, fontWeight: "700", fontSize: 13 }}
              >
                {t("food_add_food_to")} {name}
              </GButtonText>
            </GButton>
          </View>
        ) : (
          entries.map((e) => {
            const food = foodById(e.foodId);
            const v = entryValues(e);
            const expanded = expandedId === `${meal}:${e.foodId}`;
            const Icon = food.icon;
            const word = unitWord(e.qty, food.unit);
            return (
              <View key={e.foodId} className="overflow-hidden rounded-2xl">
                <GButton
                  size="icon"
                  onPress={() => onToggle(`${meal}:${e.foodId}`)}
                  accessibilityLabel={`${food.name}, ${e.qty} ${word}, ${v.kcal} ${t("kcal")}`}
                  className="h-[56px] w-full rounded-2xl"
                  style={{
                    backgroundColor: pal.card,
                    borderWidth: 1,
                    borderColor: pal.hairline,
                  }}
                >
                  <FoodTile color={food.color} pal={pal}>
                    <Icon size={18} color={food.color} strokeWidth={2.1} />
                  </FoodTile>
                  <View className="flex-1" style={{ marginLeft: 10 }}>
                    <RNText
                      style={{
                        color: pal.strong,
                        fontSize: 14,
                        fontWeight: "600",
                      }}
                    >
                      {food.name}
                    </RNText>
                    <View
                      className="flex-row items-center"
                      style={{ marginTop: 2, gap: 4 }}
                    >
                      <RNText style={{ color: pal.muted, fontSize: 12.5 }}>
                        {fmt.num1(e.qty)} {word}
                      </RNText>
                      <RNText style={{ color: pal.faint, fontSize: 10 }}>
                        ·
                      </RNText>
                      <RNText
                        style={{
                          color: pal.protein,
                          fontSize: 11.5,
                          fontWeight: "600",
                        }}
                      >
                        P {fmt.num1(v.p)}
                      </RNText>
                      <RNText
                        style={{
                          color: pal.carbs,
                          fontSize: 11.5,
                          fontWeight: "600",
                        }}
                      >
                        C {fmt.num1(v.c)}
                      </RNText>
                      <RNText
                        style={{
                          color: pal.fat,
                          fontSize: 11.5,
                          fontWeight: "600",
                        }}
                      >
                        F {fmt.num1(v.f)}
                      </RNText>
                    </View>
                  </View>
                  {expanded ? (
                    <View className="flex-row" style={{ gap: 6 }}>
                      <GButton
                        size="sm"
                        onPress={() => onEdit(e)}
                        accessibilityLabel={`${t("edit")} ${food.name}`}
                        style={{ backgroundColor: pal.nested }}
                      >
                        <Pencil size={13} color={pal.strong} />
                        <GButtonText style={{ color: pal.strong, fontWeight: "600" }}>
                          {t("edit")}
                        </GButtonText>
                      </GButton>
                      <GButton
                        size="sm"
                        onPress={() => onDelete(e.foodId)}
                        accessibilityLabel={`${t("delete")} ${food.name}`}
                        style={{
                          backgroundColor: "transparent",
                          borderColor: pal.danger,
                          borderWidth: 1,
                        }}
                      >
                        <Trash2 size={13} color={pal.danger} />
                        <GButtonText style={{ color: pal.danger, fontWeight: "600" }}>
                          {t("delete")}
                        </GButtonText>
                      </GButton>
                    </View>
                  ) : (
                    <RNText
                      style={{ color: pal.strong, fontSize: 14, fontWeight: "700" }}
                    >
                      {v.kcal}
                      <RNText
                        style={{ color: pal.muted, fontSize: 11, fontWeight: "500" }}
                      >{" "}
                        {t("kcal")}
                      </RNText>
                    </RNText>
                  )}
                </GButton>
              </View>
            );
          })
        )}
      </View>
    </View>
  );
}

function FoodTile({
  color,
  pal,
  children,
}: {
  color: string;
  pal: Palette;
  children: React.ReactNode;
}) {
  return (
    <View
      className="items-center justify-center rounded-xl"
      style={{
        width: 40,
        height: 40,
        backgroundColor: tint(color, pal.dark ? 0.2 : 0.15),
      }}
    >
      {children}
    </View>
  );
}

// ─── Water card ─────────────────────────────────────────────────────────────

function WaterCard({
  pal,
  water,
  onGlass,
}: {
  pal: Palette;
  water: number;
  onGlass: (i: number) => void;
}) {
  const { t } = useLocale();
  const plural = usePlural();
  const glasses = Math.round(water / GLASS);
  const left = 8 - glasses;
  const litres = water.toLocaleString("en-US", {
    minimumFractionDigits: 2,
    maximumFractionDigits: 2,
  });
  return (
    <View
      className="rounded-3xl p-4"
      style={{ backgroundColor: pal.card, borderWidth: 1, borderColor: pal.hairline }}
    >
      <View className="flex-row items-center justify-between">
        <RNText style={{ color: pal.strong, fontSize: 16.5, fontWeight: "700" }}>
          {t("food_water")}
        </RNText>
        <RNText style={{ color: pal.muted, fontSize: 12.5 }}>
          <RNText style={{ color: pal.strong, fontWeight: "700" }}>
            {litres}
          </RNText>{" "}
          {t("storage_of")} {WATER_GOAL} L
        </RNText>
      </View>
      <RNText style={{ color: pal.muted, fontSize: 12.5, marginTop: 2 }}>
        {left > 0
          ? `${left} ${plural(
              left,
              t("food_glass_one"),
              t("food_glass_few"),
              t("food_glass_many"),
            )} ${t("food_glasses_left")}`
          : t("food_water_done")}
      </RNText>
      <View
        className="flex-row items-center justify-center"
        style={{ marginTop: 14, gap: 8 }}
      >
        {Array.from({ length: 8 }, (_, i) => (
          <WaterGlass
            key={i}
            full={i < glasses}
            pal={pal}
            onPress={() => onGlass(i + 1)}
            label={`${t("food_glass_one")} ${i + 1}`}
          />
        ))}
      </View>
    </View>
  );
}

function WaterGlass({
  full,
  pal,
  onPress,
  label,
}: {
  full: boolean;
  pal: Palette;
  onPress: () => void;
  label: string;
}) {
  const fill = useSharedValue(full ? 1 : 0);
  useEffect(() => {
    fill.value = withSpring(full ? 1 : 0, SPRING);
  }, [full, fill]);
  const fillStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: (1 - fill.value) * 38 }],
  }));
  return (
    <GButton
      size="icon"
      onPress={onPress}
      accessibilityLabel={`${label}, ${full ? "full" : "empty"}`}
      className="h-[38px] w-7 overflow-hidden rounded-lg"
      style={{
        borderWidth: 1.5,
        borderColor: full ? pal.water : pal.track,
        backgroundColor: "transparent",
      }}
    >
      <Animated.View
        style={[
          {
            position: "absolute",
            top: 0,
            left: 0,
            width: 28,
            height: 38,
            backgroundColor: pal.water,
          },
          fillStyle,
        ]}
      />
    </GButton>
  );
}

// ─── Insight card ───────────────────────────────────────────────────────────

function InsightCard({
  pal,
  eyebrow,
  text,
  cta,
}: {
  pal: Palette;
  eyebrow: string;
  text: string;
  cta: { label: string; kcal: number; action: () => void } | null;
}) {
  const { t } = useLocale();
  return (
    <View
      className="rounded-[22px] p-4"
      style={{ backgroundColor: pal.card, borderWidth: 1, borderColor: pal.hairline }}
    >
      <RNText
        style={{
          color: pal.brand,
          fontSize: 11,
          fontWeight: "700",
          textTransform: "uppercase",
          letterSpacing: 0.6,
        }}
      >
        {eyebrow}
      </RNText>
      <RNText
        style={{ color: pal.strong, fontSize: 13.5, marginTop: 6, lineHeight: 19 }}
      >
        {text}
      </RNText>
      {cta && (
        <GButton
          size="pill"
          onPress={cta.action}
          accessibilityLabel={`${cta.label}, ${cta.kcal} ${t("kcal")}`}
          className="self-start mt-3"
          style={{ backgroundColor: pal.brandTint }}
        >
          <Plus size={13} color={pal.brand} strokeWidth={2.6} />
          <GButtonText style={{ color: pal.brand, fontWeight: "700" }}>
            {cta.label}
          </GButtonText>
          <GButtonText style={{ color: pal.muted, fontWeight: "600" }}>
            {cta.kcal} {t("kcal")}
          </GButtonText>
        </GButton>
      )}
    </View>
  );
}

// ─── Sheet shell (gluestack Overlay + Reanimated motion) ────────────────────
// The gluestack BottomSheet build requires @gorhom/bottom-sheet (a native
// module, not installed here) — a full native rebuild. This stage keeps the
// JS-only rebuild, so the sheet shell (spring + drag + backdrop) is custom;
// the overlay primitive it sits on is gluestack's `Overlay` (the provider is
// mounted at the root). Sheets stay mounted through their close animation,
// so the parent keeps them rendered and toggles `open`.

function Sheet({
  open,
  onClose,
  pal,
  header,
  children,
}: {
  open: boolean;
  onClose: () => void;
  pal: Palette;
  header: React.ReactNode;
  children: React.ReactNode;
}) {
  const [mounted, setMounted] = useState(open);
  const height = useSharedValue(640);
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
    offset.value = withSpring(height.value, SPRING);
    backdrop.value = withTiming(0, {
      duration: 200,
      easing: Easing.in(Easing.quad),
    });
    const id = setTimeout(() => setMounted(false), 420);
    return () => clearTimeout(id);
  }, [open, mounted, offset, backdrop, height]);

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
          },
          contentStyle,
        ]}
        onLayout={(e) => {
          height.value = e.nativeEvent.layout.height;
        }}
      >
        <GestureDetector gesture={gesture}>
          <Animated.View>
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
            {header}
          </Animated.View>
        </GestureDetector>
        {children}
      </Animated.View>
    </Overlay>
  );
}

// ─── Add-food sheet ─────────────────────────────────────────────────────────

function AddFoodSheet({
  open,
  meal,
  remaining,
  days,
  pal,
  onClose,
  onQuickAdd,
  onScan,
}: {
  open: boolean;
  meal: MealId | null;
  remaining: number;
  days: DayData[];
  pal: Palette;
  onClose: () => void;
  onQuickAdd: (foodId: string) => void;
  onScan: () => void;
}) {
  const { t } = useLocale();
  const fmt = useFmt();
  const unitWord = useUnitWord();
  const [tab, setTab] = useState("recent");
  const [query, setQuery] = useState("");

  // The sheet stays mounted through its close animation — keep the last
  // non-null meal so the header does not flicker to a default while it
  // slides out. Adjusted during render, keyed on the prop change.
  const [lastMeal, setLastMeal] = useState<MealId>("breakfast");
  if (meal && meal !== lastMeal) {
    setLastMeal(meal);
  }
  const shownMeal = lastMeal;

  // Reset the form when a new session opens (the sheet stays mounted across
  // close animations, so `open` is the session boundary). Adjusting state
  // during render — not an effect — keeps it out of the commit phase.
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setTab("recent");
      setQuery("");
    }
  }

  // Most-recently logged first (across the week), deduped.
  const recent = useMemo(() => {
    const seen = new Set<string>();
    const out: string[] = [];
    for (let i = days.length - 1; i >= 0; i--) {
      for (const m of MEALS) {
        for (const e of days[i].meals[m]) {
          if (!seen.has(e.foodId)) {
            seen.add(e.foodId);
            out.push(e.foodId);
          }
        }
      }
    }
    return out.length ? out : CATALOG.map((f) => f.id);
  }, [days]);

  // Most-often logged across the week.
  const frequent = useMemo(() => {
    const counts = new Map<string, number>();
    for (const d of days) {
      for (const m of MEALS) {
        for (const e of d.meals[m]) {
          counts.set(e.foodId, (counts.get(e.foodId) ?? 0) + 1);
        }
      }
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1]).map(([id]) => id);
  }, [days]);

  const pool = tab === "recent" ? recent : frequent;
  const q = query.trim().toLowerCase();
  const rows = pool
    .map(foodById)
    .filter((f) => !q || f.name.toLowerCase().includes(q));

  return (
    <Sheet
      open={open}
      onClose={onClose}
      pal={pal}
      header={
        open ? (
          <View className="px-4" style={{ marginTop: 10 }}>
            <View className="flex-row items-center justify-between">
              <View className="flex-1 pr-2">
                <RNText
                  style={{ color: pal.strong, fontSize: 17, fontWeight: "800" }}
                >
                  {t("food_add_to")}
                  {t(`food_${shownMeal}`)}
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

            <GInput
              className="mt-3"
              style={{
                backgroundColor: pal.nested,
                borderWidth: 1,
                borderColor: pal.hairline,
              }}
            >
              <GInputSlot>
                <Search size={15} color={pal.muted} />
              </GInputSlot>
              <GInputField
                placeholder={t("food_search")}
                placeholderTextColor={pal.faint}
                style={{ color: pal.strong }}
                value={query}
                onChangeText={setQuery}
              />
            </GInput>

            <GButton
              size="md"
              onPress={onScan}
              accessibilityLabel={t("food_scan")}
              className="w-full mt-2"
              style={{ borderColor: pal.hairline, borderWidth: 1 }}
            >
              <ScanBarcode size={16} color={pal.muted} />
              <GButtonText style={{ color: pal.muted, fontWeight: "600" }}>
                {t("food_scan")}
              </GButtonText>
            </GButton>

            <GTabs
              value={tab}
              onValueChange={(v: string) => setTab(v)}
              orientation="horizontal"
              className="mt-3"
            >
              <GTabsList
                className="rounded-xl"
                style={{ backgroundColor: pal.nested }}
              >
                <GTabsIndicator style={{ backgroundColor: pal.card }} />
                <GTabsTrigger value="recent" className="flex-1 rounded-lg">
                  <GTabsTriggerText
                    style={{ color: tab === "recent" ? pal.strong : pal.muted }}
                  >
                    {t("food_recent")}
                  </GTabsTriggerText>
                </GTabsTrigger>
                <GTabsTrigger value="frequent" className="flex-1 rounded-lg">
                  <GTabsTriggerText
                    style={{
                      color: tab === "frequent" ? pal.strong : pal.muted,
                    }}
                  >
                    {t("food_frequent")}
                  </GTabsTriggerText>
                </GTabsTrigger>
              </GTabsList>
            </GTabs>
          </View>
        ) : null
      }
    >
      {open ? (
        <ScrollView
          className="px-4"
          style={{
            maxHeight: "52%",
            paddingTop: 12,
            paddingBottom: 24,
            gap: 4,
          }}
          showsVerticalScrollIndicator={false}
        >
          {rows.map((food) => {
            const Icon = food.icon;
            return (
              <View
                key={food.id}
                className="flex-row items-center rounded-xl"
                style={{ paddingVertical: 8, paddingHorizontal: 4 }}
              >
                <GButton
                  size="icon"
                  className="flex-1"
                  onPress={() => onQuickAdd(food.id)}
                  accessibilityLabel={`${food.name}, ${food.qty} · ${food.kcal} ${t("kcal")}`}
                >
                  <FoodTile color={food.color} pal={pal}>
                    <Icon size={18} color={food.color} strokeWidth={2.1} />
                  </FoodTile>
                  <View className="flex-1" style={{ marginLeft: 10 }}>
                    <RNText
                      style={{
                        color: pal.strong,
                        fontSize: 14,
                        fontWeight: "600",
                      }}
                    >
                      {food.name}
                    </RNText>
                    <RNText style={{ color: pal.muted, fontSize: 12, marginTop: 1 }}>
                      {food.qty} {unitWord(food.qty, food.unit)} ·{" "}
                      {food.kcal} {t("kcal")}
                    </RNText>
                  </View>
                </GButton>
                <GButton
                  size="pill"
                  onPress={() => onQuickAdd(food.id)}
                  accessibilityLabel={`${t("food_quick_add")} ${food.name} ${t("food_add_food_to")} ${t(`food_${shownMeal}`)}`}
                  className="h-8"
                  style={{ backgroundColor: pal.brandTint }}
                >
                  <Plus size={13} color={pal.brand} strokeWidth={2.6} />
                  <GButtonText style={{ color: pal.brand, fontWeight: "700" }}>
                    {food.kcal}
                  </GButtonText>
                </GButton>
              </View>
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
        </ScrollView>
      ) : null}
    </Sheet>
  );
}

// ─── Edit-entry sheet ───────────────────────────────────────────────────────

function EditEntrySheet({
  open,
  target,
  pal,
  onClose,
  onSave,
}: {
  open: boolean;
  target: { entry: DayEntry; meal: MealId } | null;
  pal: Palette;
  onClose: () => void;
  onSave: (
    sourceMeal: MealId,
    foodId: string,
    qty: number,
    meal: MealId,
  ) => void;
}) {
  const { t } = useLocale();
  const fmt = useFmt();
  const unitWord = useUnitWord();
  const [unitMode, setUnitMode] = useState<"unit" | "g">("unit");
  const [qty, setQty] = useState(1);
  const [grams, setGrams] = useState(100);
  const [meal, setMeal] = useState<MealId>("breakfast");

  // The sheet stays mounted through its close animation: `lastTarget` keeps
  // the last non-null target so content does not flicker while it slides
  // out. Identity change (a fresh object per open) is the session boundary —
  // the form is seeded from it during render.
  const [lastTarget, setLastTarget] = useState(target);
  if (target && target !== lastTarget) {
    setLastTarget(target);
    const food0 = foodById(target.entry.foodId);
    setUnitMode("unit");
    setQty(target.entry.qty);
    setGrams(Math.round(food0.grams * (target.entry.qty / food0.qty)));
    setMeal(target.meal);
  }

  const food = lastTarget ? foodById(lastTarget.entry.foodId) : null;
  const perUnitGrams = food ? food.grams / food.qty : 1;
  const gramsTotal = food
    ? unitMode === "unit"
      ? Math.round(qty * perUnitGrams)
      : grams
    : 0;
  const per100 = food ? Math.round((food.kcal / food.grams) * 100) : 0;
  const v = food
    ? {
        kcal: Math.round((gramsTotal / food.grams) * food.kcal),
        p: +(((gramsTotal / food.grams) * food.p) || 0).toFixed(1),
        c: +(((gramsTotal / food.grams) * food.c) || 0).toFixed(1),
        f: +(((gramsTotal / food.grams) * food.f) || 0).toFixed(1),
        grams: gramsTotal,
      }
    : null;

  const step = (dir: 1 | -1) => {
    if (unitMode === "unit") setQty((n) => Math.max(1, n + dir));
    else setGrams((n) => Math.max(10, n + dir * 10));
  };

  const word = food ? unitWord(qty, food.unit) : "";

  return (
    <Sheet
      open={open}
      onClose={onClose}
      pal={pal}
      header={
        open && food ? (
          <View className="px-4" style={{ marginTop: 10 }}>
            <View className="flex-row items-center justify-between">
              <RNText style={{ color: pal.strong, fontSize: 17, fontWeight: "800" }}>
                {t("food_edit_entry")}
              </RNText>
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

            <View className="flex-row items-center" style={{ marginTop: 12 }}>
              <FoodTile color={food.color} pal={pal}>
                <food.icon size={18} color={food.color} strokeWidth={2.1} />
              </FoodTile>
              <View className="flex-1" style={{ marginLeft: 10 }}>
                <RNText
                  style={{
                    color: pal.strong,
                    fontSize: 15,
                    fontWeight: "700",
                  }}
                >
                  {food.name}
                </RNText>
                <RNText style={{ color: pal.muted, fontSize: 12, marginTop: 1 }}>
                  {per100} {t("food_per100g")}
                </RNText>
              </View>
              {v && (
                <RNText
                  style={{ color: pal.strong, fontSize: 16, fontWeight: "800" }}
                >
                  {v.kcal}
                  <RNText
                    style={{ color: pal.muted, fontSize: 11, fontWeight: "500" }}
                  >{" "}
                    {t("kcal")}
                  </RNText>
                </RNText>
              )}
            </View>
          </View>
        ) : null
      }
    >
      {open && food && v ? (
        <ScrollView
          className="px-4"
          style={{ maxHeight: "62%", paddingBottom: 24 }}
          showsVerticalScrollIndicator={false}
        >
          <View className="flex-row" style={{ gap: 12, marginTop: 14 }}>
            <MacroStat label={t("protein")} value={v.p} color={pal.protein} pal={pal} t={t} fmt={fmt} />
            <MacroStat label={t("carbs")} value={v.c} color={pal.carbs} pal={pal} t={t} fmt={fmt} />
            <MacroStat label={t("fat")} value={v.f} color={pal.fat} pal={pal} t={t} fmt={fmt} />
          </View>

          <Eyebrow text={t("food_serving")} pal={pal} />
          <View className="flex-row items-center" style={{ marginTop: 8, gap: 10 }}>
            <GRadioGroup
              value={unitMode}
              onChange={(val) => {
                if (val === "unit") {
                  setQty(Math.max(1, Math.round(gramsTotal / perUnitGrams)));
                  setUnitMode("unit");
                } else {
                  setGrams(gramsTotal);
                  setUnitMode("g");
                }
              }}
            >
              <GRadio value="unit" className="flex-row">
                <GRadioIndicator
                  style={{
                    borderColor:
                      unitMode === "unit" ? pal.brand : pal.track,
                    borderWidth: 1.5,
                  }}
                >
                  <View
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: pal.brand,
                    }}
                  />
                </GRadioIndicator>
                <GRadioLabel
                  style={{ color: pal.strong, fontSize: 13 }}
                >
                  {food.unit === "g" ? t("grams") : word}
                </GRadioLabel>
              </GRadio>
              <GRadio value="g" className="flex-row">
                <GRadioIndicator
                  style={{
                    borderColor: unitMode === "g" ? pal.brand : pal.track,
                    borderWidth: 1.5,
                  }}
                >
                  <View
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: pal.brand,
                    }}
                  />
                </GRadioIndicator>
                <GRadioLabel style={{ color: pal.strong, fontSize: 13 }}>
                  {t("grams")}
                </GRadioLabel>
              </GRadio>
            </GRadioGroup>

            <View
              className="flex-row flex-1 items-center justify-center rounded-xl"
              style={{ height: 40, backgroundColor: pal.nested }}
            >
              <GButton
                size="icon"
                onPress={() => step(-1)}
                accessibilityLabel={t("food_less")}
                className="h-8 w-8 rounded-lg"
                style={{ backgroundColor: pal.card }}
              >
                <Minus size={15} color={pal.strong} />
              </GButton>
              <RNText
                style={{
                  color: pal.strong,
                  fontSize: 15,
                  fontWeight: "800",
                  marginHorizontal: 10,
                }}
              >
                {unitMode === "unit" ? qty : grams}
              </RNText>
              <GButton
                size="icon"
                onPress={() => step(1)}
                accessibilityLabel={t("food_more")}
                className="h-8 w-8 rounded-lg"
                style={{ backgroundColor: pal.card }}
              >
                <Plus size={15} color={pal.strong} />
              </GButton>
            </View>
          </View>
          <RNText
            style={{
              color: pal.muted,
              fontSize: 12,
              marginTop: 6,
              textAlign: "center",
            }}
          >
            {unitMode === "unit"
              ? `${qty} ${word} · ${gramsTotal} ${t("grams")}`
              : `${grams} ${t("grams")}`}
          </RNText>

          <Eyebrow text={t("food_meal_pick")} pal={pal} />
          <GRadioGroup
            value={meal}
            onChange={(val) => setMeal(val as MealId)}
            className="flex-row flex-wrap mt-2"
            style={{ gap: 8 }}
          >
            {MEALS.map((m) => (
              <GRadio key={m} value={m} className="flex-row">
                <GRadioIndicator
                  style={{
                    borderColor: meal === m ? pal.brand : pal.track,
                    borderWidth: 1.5,
                  }}
                >
                  <View
                    style={{
                      width: 8,
                      height: 8,
                      borderRadius: 4,
                      backgroundColor: pal.brand,
                    }}
                  />
                </GRadioIndicator>
                <GRadioLabel style={{ color: pal.strong, fontSize: 13 }}>
                  {t(`food_${m}`)}
                </GRadioLabel>
              </GRadio>
            ))}
          </GRadioGroup>

          <GButton
            size="lg"
            onPress={() =>
              onSave(
                lastTarget?.meal ?? meal,
                food.id,
                unitMode === "unit"
                  ? qty
                  : Math.max(1, Math.round(grams / perUnitGrams)),
                meal,
              )
            }
            className="w-full mt-5"
            style={{ backgroundColor: pal.brand }}
          >
            <GButtonText
              style={{
                color: pal.dark ? "#141710" : "#FFFFFF",
                fontWeight: "800",
              }}
            >
              {t("food_save")}, {v.kcal} {t("kcal")}
            </GButtonText>
          </GButton>
        </ScrollView>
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

function MacroStat({
  label,
  value,
  color,
  pal,
  t,
  fmt,
}: {
  label: string;
  value: number;
  color: string;
  pal: Palette;
  t: (k: string) => string;
  fmt: ReturnType<typeof useFmt>;
}) {
  return (
    <View
      className="flex-1 rounded-xl px-3 py-2"
      style={{ backgroundColor: pal.nested }}
    >
      <RNText style={{ color: pal.muted, fontSize: 11, fontWeight: "600" }}>
        {label}
      </RNText>
      <RNText style={{ color, fontSize: 14, fontWeight: "800", marginTop: 2 }}>
        {fmt.num1(value)}{" "}
        <RNText style={{ fontSize: 11, fontWeight: "600" }}>{t("grams")}</RNText>
      </RNText>
    </View>
  );
}
