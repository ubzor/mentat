/**
 * "Transaction history" — the gluestack pattern screen
 * (https://gluestack.io/preview/transaction-history) rebuilt for the Money
 * tab.
 *
 * Stage 0005 reconstructed the screen from the live preview (recorded
 * structure, palettes, sample data and interaction states live in
 * `docs/stages/0005-money-transaction-pattern/log.md`). Stage 0014 wires it
 * to REAL data:
 *
 *  - the user's `money_entries` rows are mapped into month blocks
 *    (`rowsToData`); Money in / Money out, the month-over-month delta and
 *    the category totals are computed from the rows.
 *  - the month stepper navigates calendar months (±1; "next" disabled on
 *    the current month); month labels are dynamic locale month-year —
 *    no more sample "November 2026".
 *  - row tiles are derived from the data: the category icon (food →
 *    UtensilsCrossed, transport → Bus, shopping → ShoppingCart, bills →
 *    Zap, other → Receipt) over a deterministic colour from the entry
 *    title (replaces the hardcoded merchant-name tiles; no person-tile).
 *  - the row meta line is "category · HH:MM"; the time is the LOCAL clock
 *    time of `createdAt`, shown only when the entry was created on its
 *    own date (backdated rows show the category only — no invented time).
 *  - the expanded card = date + category + note (when set) + **Edit**
 *    (the add sheet, prefilled) + **Delete** (two-tap confirm, Food
 *    convention).
 *  - a circular "+" button (bottom-right) opens the add sheet: name /
 *    amount / expense-income / category / note; date = today.
 *
 * Fields the reference showed that have no data model behind them are
 * gone: the payment-instrument / "reference" detail lines, the pending /
 * refund badges, the fake everyday-card string, and the Split / Repeat /
 * Report actions. The header export button stays a "coming soon" stub.
 *
 * gluestack-ui v5 components where they can express the reference
 * (Tabs with the sliding pill indicator, Input, Pressable/Button — see
 * `@/components/ui/gluestack`; the add sheet sits on gluestack's
 * `Overlay`); plain RN + Reanimated where gluestack cannot (sticky
 * day-group headers, count-up stat numbers, row expansion, sheet shell).
 *
 * Note on sticky headers: RN 0.88 (Expo SDK 58) moved `stickyHeaderIndices`
 * from FlatList to ScrollView, and it docks *whole direct children*. The
 * list is therefore a ScrollView with static children
 * [top block, day-header₀, rows₀, day-header₁, rows₁, …] where each
 * day-header child is one of the sticky indices (opaque page-bg, 40 px),
 * matching the reference's `position: sticky` 40-px group headers.
 *
 * Contract: `data` is REQUIRED (stage 0014 removed the sample mode); the
 * route (`money.tsx`) maps the local `money_entries` rows via
 * `rowsToData` and writes back through `@/data/local` via `Actions`.
 */
import {
  GButton,
  GButtonText,
  GInput,
  GInputField,
  GInputSlot,
  GPressable,
  GTabs,
  GTabsIndicator,
  GTabsList,
  GTabsTrigger,
  GTabsTriggerText,
  Overlay,
} from "@/components/ui/gluestack";
import type { MoneyEntry } from "@mentat/db";
import { useLocale } from "@/i18n";
import { useAppScheme } from "@/store/theme";
import {
  CURRENCY_SYMBOLS,
  placeMoney,
  useCurrency,
  type Currency,
} from "@/store/currency";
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
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ArrowLeft,
  ArrowUpRight,
  Bus,
  ChevronLeft,
  ChevronRight,
  Download,
  Plus,
  Receipt,
  Search,
  ShoppingCart,
  TrendingDown,
  TrendingUp,
  type LucideIcon,
  UtensilsCrossed,
  X,
  Zap,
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

// ─── Palette ────────────────────────────────────────────────────────────────
// The reference screen ships its own iOS-system-style identity (stage
// 0005 decision 1) — it is not the app's blue primary. Every colour below
// derives from this palette; the screen themes itself for both app themes.

type Palette = ReturnType<typeof usePalette>;

function usePalette() {
  const dark = useAppScheme() === "dark";
  return {
    dark,
    // surfaces
    pageBg: dark ? "#000000" : "#F5F5F5",
    card: dark ? "#171717" : "#FFFFFF",
    nested: dark ? "#222225" : "#F4F4F5",
    tabBar: dark ? "#141416" : "#E6E6E9",
    tabPill: dark ? "#2E2E33" : "#FFFFFF",
    hairline: dark ? "#29292D" : "rgba(0,0,0,0.06)",
    // text
    strong: dark ? "#FAFAFA" : "#0A0A0A",
    muted: dark ? "#8A8A8F" : "#7A7A80",
    faint: dark ? "#48484D" : "#C2C2C8",
    // values
    green: dark ? "#34D399" : "#059669",
    red: dark ? "#FF6B6B" : "#E5484D",
    greenTint: dark ? "rgba(52,211,153,0.15)" : "rgba(5,150,105,0.14)",
    redTint: dark ? "rgba(255,107,107,0.15)" : "rgba(229,72,77,0.14)",
  };
}

// ─── Motion ─────────────────────────────────────────────────────────────────

const SPRING: WithSpringConfig = { damping: 18, stiffness: 220, mass: 0.8 };

// ─── Formatting helpers ─────────────────────────────────────────────────────
// Money formatting is currency-aware (stage 0015): the symbol + placement
// come from `@/store/currency` (`placeMoney` / `CURRENCY_SYMBOLS`). The
// stored cents are never converted — the currency only relabels the
// formatting.

function useFmt() {
  const { locale } = useLocale();
  const { currency } = useCurrency();
  const tag = locale === "ru" ? "ru-RU" : "en-US";
  return useMemo(
    () => ({
      tag,
      currency,
      /** bare symbol for the add-sheet amount field */
      currencySymbol: CURRENCY_SYMBOLS[currency],
      /** "$4,676.00" (en) / "4 676,00 $" (ru) — currency-aware */
      money: (cents: number) => {
        const abs = (Math.abs(cents) / 100).toLocaleString(tag, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
        return placeMoney(tag, currency, abs);
      },
      /** "$272" (en) / "272 $" (ru) — category chip values */
      moneyInt: (dollars: number) =>
        placeMoney(tag, currency, dollars.toLocaleString(tag)),
      pct: (p: number) =>
        `${p.toLocaleString(tag, { maximumFractionDigits: 1 })}%`,
      /** "Wed, Nov 25" (en) / "ср, 25 ноя" (ru) */
      dayLabel: (d: Date) =>
        d.toLocaleDateString(tag, {
          weekday: "short",
          month: "short",
          day: "numeric",
        }),
      /** "December 2026" (en) / "декабрь 2026" (ru) — month stepper label.
          Assembled from parts instead of one toLocaleDateString call: ru's
          full pattern appends " г.", and Android's ICU writes it after a
          no-break space (Node's ICU uses a regular one), so stripping the
          suffix by regex is locale-engine dependent. Month name + year is
          deterministic in both locales. */
      monthLabel: (id: string) => {
        const [y, m] = id.split("-").map(Number);
        const month = new Date(y, m - 1, 1).toLocaleDateString(tag, {
          month: "long",
        });
        return `${month} ${y}`;
      },
      /** "Nov" (en) / "нояб." (ru) — the "vs prev month" caption */
      monthShort: (id: string) => {
        const [y, m] = id.split("-").map(Number);
        return new Date(y, m - 1, 1).toLocaleDateString(tag, { month: "short" });
      },
      /** local "HH:MM" (ru 24 h / en 12 h — locale-driven) */
      time: (ms: number) =>
        new Date(ms).toLocaleTimeString(tag, {
          hour: "2-digit",
          minute: "2-digit",
        }),
    }),
    [tag, currency],
  );
}

// The signed formatter above is fiddly — keep one implementation.
function makeSigned(tag: string, currency: Currency) {
  return (cents: number) => {
    const num = (Math.abs(cents) / 100).toLocaleString(tag, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const money = placeMoney(tag, currency, num);
    return `${cents >= 0 ? "+" : "\u2212"}${money}`;
  };
}

/** Eased count-up for the stat numbers (replays on month switch). */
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

// ─── Types & mapping ────────────────────────────────────────────────────────

export type Category = "food" | "transport" | "shopping" | "bills" | "other";
export type Tab = "all" | "income" | "expenses";

export const CATEGORIES: Category[] = [
  "food",
  "transport",
  "shopping",
  "bills",
  "other",
];

const CAT_LABEL: Record<Category, string> = {
  food: "money_cat_food",
  transport: "money_cat_transport",
  shopping: "money_cat_shopping",
  bills: "money_cat_bills",
  other: "money_cat_other",
};

const CAT_ICON: Record<Category, LucideIcon> = {
  food: UtensilsCrossed,
  transport: Bus,
  shopping: ShoppingCart,
  bills: Zap,
  other: Receipt,
};

/** The reference's merchant-tile palette — now keyed by a title hash. */
const TILE_COLORS = [
  "#A8623A",
  "#2F6BFF",
  "#D9463E",
  "#2E9E5B",
  "#0E8F9E",
  "#7C3AED",
  "#F59E0B",
  "#EC4899",
];

/**
 * Deterministic tile colour from the entry title: the same title always
 * gets the same colour (like the reference's per-merchant tiles),
 * different titles spread over the palette.
 */
function tileColor(name: string): string {
  let h = 0;
  for (let i = 0; i < name.length; i++) h = (h * 31 + name.charCodeAt(i)) >>> 0;
  return TILE_COLORS[h % TILE_COLORS.length];
}

/**
 * A list row. `amountCents` is SIGNED in the reference's convention
 * (+ income / − expense); `createdMs` feeds the "created on its own date"
 * time rule below.
 */
export interface Tx {
  id: string;
  /** the entry's date column, "YYYY-MM-DD" */
  iso: string;
  name: string;
  category: Category;
  amountCents: number;
  note: string | null;
  createdMs: number;
}

export interface MonthData {
  id: string;
  moneyInCents: number;
  moneyOutCents: number;
  /** % change vs the previous calendar month; null = nothing to compare */
  moneyInPct: number | null;
  moneyOutPct: number | null;
  cats: { id: Category; totalCents: number }[];
  /** date desc, createdAt desc */
  txs: Tx[];
  /** "today" in this month (null for non-current months) */
  todayIso: string | null;
  /** the current real month — Next is disabled on it */
  current: boolean;
}

/** What the add/edit sheet collects. */
export interface MoneyDraft {
  title: string;
  /** positive magnitude in cents (the sign lives in `type`) */
  amountCents: number;
  type: "expense" | "income";
  category: Category;
  note: string | null;
  /** "YYYY-MM-DD" (add: today; edit: the entry's date, unchanged) */
  date: string;
}

export type Data = {
  /** every month with ≥ 1 entry, newest first */
  months: MonthData[];
  /** "YYYY-MM" of the current month — where the list starts */
  currentMonthId: string;
  /** local "YYYY-MM-DD" of today — the "today" day-group label anchor */
  todayIso: string;
};

export type Actions = {
  onBack?: () => void;
  onExport?: (month: MonthData) => void;
  onAdd?: (draft: MoneyDraft) => void;
  onUpdate?: (tx: Tx, draft: MoneyDraft) => void;
  onDelete?: (tx: Tx) => void;
};

type Props = { data: Data; on?: Actions };

// ─── Mapping helpers ────────────────────────────────────────────────────────

/** Local-time "YYYY-MM-DD" (same convention as the Food/Health patterns). */
function localIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(
    d.getDate(),
  ).padStart(2, "0")}`;
}

/**
 * `createdAt` arrives in two shapes: client rows are ISO-8601
 * ("2026-12-11T12:21:19.646Z"); server-created rows are SQLite's
 * `datetime('now')` = "2026-12-10 22:12:48" (UTC, no marker). Both are
 * UTC instants.
 */
function parseDbDate(s: string): Date {
  const d = s.includes("T") ? new Date(s) : new Date(s.replace(" ", "T") + "Z");
  return Number.isNaN(d.getTime()) ? new Date(0) : d;
}

/** "YYYY-MM" of the previous calendar month. */
function prevMonthId(id: string): string {
  const [y, m] = id.split("-").map(Number);
  return m === 1 ? `${y - 1}-12` : `${y}-${String(m - 1).padStart(2, "0")}`;
}

/** "YYYY-MM" of the next calendar month. */
function nextMonthId(id: string): string {
  const [y, m] = id.split("-").map(Number);
  return m === 12 ? `${y + 1}-01` : `${y}-${String(m + 1).padStart(2, "0")}`;
}

/**
 * Maps local `money_entries` rows into month blocks (newest first).
 * `today` is the local-midnight `Date` from `useToday()` (stage 0012):
 * the current-month id and the "today" day-group label derive from it, so
 * the month view follows the day rollover without a restart.
 */
export function rowsToData(entries: MoneyEntry[], today: Date): Data {
  const todayIso = localIso(today);
  const currentMonthId = `${today.getFullYear()}-${String(
    today.getMonth() + 1,
  ).padStart(2, "0")}`;

  const byMonth = new Map<string, MoneyEntry[]>();
  for (const r of entries) {
    const id = r.date.slice(0, 7); // "YYYY-MM"
    const arr = byMonth.get(id);
    if (arr) arr.push(r);
    else byMonth.set(id, [r]);
  }

  const monthIds = [...byMonth.keys()].sort((a, b) => (a < b ? 1 : -1));

  const sum = (rows: MoneyEntry[], kind: "in" | "out"): number =>
    rows.reduce((s, r) => {
      const isIncome = r.type === "income";
      if (kind === "in") return s + (isIncome ? r.amountCents : 0);
      return s + (isIncome ? 0 : r.amountCents);
    }, 0);

  const pct = (cur: number, prev: number): number | null =>
    prev > 0 ? +(((cur - prev) / prev) * 100).toFixed(1) : null;

  const months = monthIds.map((id) => {
    const rows = byMonth.get(id)!;
    const txs: Tx[] = rows.map((r) => ({
      id: r.id,
      iso: r.date,
      name: r.title,
      category: r.category,
      amountCents: r.type === "income" ? r.amountCents : -r.amountCents,
      note: r.note,
      createdMs: parseDbDate(r.createdAt).getTime(),
    }));
    txs.sort((a, b) =>
      a.iso === b.iso ? b.createdMs - a.createdMs : a.iso < b.iso ? 1 : -1,
    );

    const moneyInCents = sum(rows, "in");
    const moneyOutCents = sum(rows, "out");
    const prevRows = byMonth.get(prevMonthId(id)) ?? [];

    const isCurrent = id === currentMonthId;
    return {
      id,
      moneyInCents,
      moneyOutCents,
      moneyInPct: pct(moneyInCents, sum(prevRows, "in")),
      moneyOutPct: pct(moneyOutCents, sum(prevRows, "out")),
      cats: CATEGORIES.map((c) => ({
        id: c,
        totalCents: rows.reduce(
          (s, r) =>
            s + (r.type !== "income" && r.category === c ? r.amountCents : 0),
          0,
        ),
      })),
      txs,
      todayIso: isCurrent ? todayIso : null,
      current: isCurrent,
    };
  });

  return { months, currentMonthId, todayIso };
}

/** Zero block for a month with no rows (the stepper can walk into it). */
function emptyMonth(
  id: string,
  currentMonthId: string,
  todayIso: string,
): MonthData {
  const isCurrent = id === currentMonthId;
  return {
    id,
    moneyInCents: 0,
    moneyOutCents: 0,
    moneyInPct: null,
    moneyOutPct: null,
    cats: CATEGORIES.map((c) => ({ id: c, totalCents: 0 })),
    txs: [],
    todayIso: isCurrent ? todayIso : null,
    current: isCurrent,
  };
}

// ─── Derived data ───────────────────────────────────────────────────────────

interface DayGroup {
  key: string;
  label: string;
  total: number;
  txs: Tx[];
}

function dayLabelFor(
  iso: string,
  month: MonthData,
  fmt: ReturnType<typeof useFmt>,
  t: (k: string) => string,
): string {
  if (month.todayIso && iso === month.todayIso) return t("today");
  if (month.todayIso) {
    const y = new Date(`${month.todayIso}T12:00:00`);
    y.setDate(y.getDate() - 1);
    const yIso = localIso(y);
    if (iso === yIso) return t("money_yesterday");
  }
  return fmt.dayLabel(new Date(`${iso}T12:00:00`));
}

// ─── Screen ─────────────────────────────────────────────────────────────────

export default function TransactionHistoryPattern({ data, on = {} }: Props) {
  const pal = usePalette();
  const { t } = useLocale();
  const fmt = useFmt();
  const signed = useMemo(
    () => makeSigned(fmt.tag, fmt.currency),
    [fmt.tag, fmt.currency],
  );
  const insets = useSafeAreaInsets();

  const [cursorId, setCursorId] = useState(data.currentMonthId);
  const [tab, setTab] = useState<Tab>("all");
  const [catSel, setCatSel] = useState<Category | null>(null);
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [sheet, setSheet] = useState<
    { mode: "add" } | { mode: "edit"; tx: Tx } | null
  >(null);

  // The month block under the stepper: a data month, or a zero block for
  // an empty calendar month the user walked into.
  const month = useMemo<MonthData>(() => {
    const m = data.months.find((x) => x.id === cursorId);
    return m ?? emptyMonth(cursorId, data.currentMonthId, data.todayIso);
  }, [data, cursorId]);

  const canNext = cursorId < data.currentMonthId;

  const switchMonth = useCallback((id: string | null) => {
    if (!id) return;
    setCursorId(id);
    setTab("all");
    setCatSel(null);
    setQuery("");
    setExpandedId(null);
    setSheet(null);
  }, []);

  const { onBack, onExport, onAdd, onUpdate, onDelete } = on;

  // Stubbed reference actions (no-ops in the preview too): wired actions
  // are called, otherwise the app's "coming soon" alert.
  const onBackTap = () => {
    if (onBack) onBack();
    else Alert.alert(t("app_name"), t("coming_soon"));
  };
  const onExportTap = () => {
    if (onExport) onExport(month);
    else Alert.alert(t("app_name"), t("coming_soon"));
  };

  // ── add / edit / delete (route-provided, local-first) ──

  const openAdd = useCallback(() => setSheet({ mode: "add" }), []);

  const openEdit = useCallback((tx: Tx) => setSheet({ mode: "edit", tx }), []);

  const handleDelete = useCallback(
    (tx: Tx) => {
      if (onDelete) onDelete(tx);
      setExpandedId(null);
      setSheet(null);
    },
    [onDelete],
  );

  // ── keyboard tracking (the add sheet lifts above the IME) ──

  const [kbTop, setKbTop] = useState<number | null>(null);
  useEffect(() => {
    // RN 0.88 on Android emits keyboardDidShow from the IME insets once the
    // layout has applied; `screenY` = the system's visible-window bottom =
    // the keyboard top (window y, DIPs) — the line the sheet fills down to
    // (stage-0006 convention from nutrition-log.tsx).
    const show = Keyboard.addListener("keyboardDidShow", (e) =>
      setKbTop(e.endCoordinates.screenY),
    );
    const hide = Keyboard.addListener("keyboardDidHide", () => setKbTop(null));
    return () => {
      show.remove();
      hide.remove();
    };
  }, []);

  // ── filtering & grouping ──

  const groups = useMemo<DayGroup[]>(() => {
    const q = query.trim().toLowerCase();
    const out: DayGroup[] = [];
    const byKey = new Map<string, DayGroup>();
    for (const tx of month.txs) {
      if (tab === "income" && tx.amountCents <= 0) continue;
      if (tab === "expenses" && tx.amountCents >= 0) continue;
      if (catSel && tx.category !== catSel) continue;
      if (q) {
        const meta = t(CAT_LABEL[tx.category]).toLowerCase();
        if (
          !tx.name.toLowerCase().includes(q) &&
          !meta.includes(q) &&
          !(tx.note ?? "").toLowerCase().includes(q)
        )
          continue;
      }
      let g = byKey.get(tx.iso);
      if (!g) {
        g = {
          key: tx.iso,
          label: dayLabelFor(tx.iso, month, fmt, t),
          total: 0,
          txs: [],
        };
        byKey.set(tx.iso, g);
        out.push(g);
      }
      g.total += tx.amountCents;
      g.txs.push(tx);
    }
    return out;
  }, [month, tab, catSel, query, t, fmt]);

  const stickyIndices = useMemo(
    () =>
      groups.map((_, i) => 1 + i * 2), // children: [top, h0, rows0, h1, rows1, …]
    [groups],
  );

  const children = useMemo(() => {
    const list: React.ReactNode[] = [
      <TopBlock
        key="top"
        month={month}
        tab={tab}
        catSel={catSel}
        query={query}
        pal={pal}
        onTab={setTab}
        onCat={setCatSel}
        onQuery={setQuery}
        empty={groups.length === 0}
      />,
    ];
    for (const g of groups) {
      list.push(
        <DayHeader key={`${g.key}-h`} group={g} pal={pal} signed={signed} />,
        <DayCard
          key={g.key}
          group={g}
          pal={pal}
          signed={signed}
          expandedId={expandedId}
          onToggle={(id) => setExpandedId((cur) => (cur === id ? null : id))}
          onEdit={openEdit}
          onDelete={handleDelete}
        />,
      );
    }
    return list;
  }, [
    groups,
    month,
    tab,
    catSel,
    query,
    pal,
    expandedId,
    signed,
    openEdit,
    handleDelete,
  ]);

  return (
    <View className="flex-1" style={{ backgroundColor: pal.pageBg }}>
      {/* fixed header */}
      <View
        style={{
          backgroundColor: pal.pageBg,
          paddingTop: insets.top,
        }}
      >
        <View
          className="flex-row items-center justify-between px-4"
          style={{ height: 48 }}
        >
          <GButton
            size="icon"
            onPress={onBackTap}
            accessibilityLabel={t("money_back")}
            className="h-10 w-10 rounded-full"
            style={{ backgroundColor: pal.card }}
          >
            <ArrowLeft size={21} color={pal.strong} />
          </GButton>
          <RNText
            className="flex-1 text-center"
            style={{ color: pal.strong, fontSize: 17, fontWeight: "600" }}
          >
            {t("money_activity")}
          </RNText>
          <GButton
            size="icon"
            onPress={onExportTap}
            accessibilityLabel={t("money_export").replace(
              "{month}",
              fmt.monthLabel(month.id),
            )}
            className="h-10 w-10 rounded-full"
            style={{ backgroundColor: pal.card }}
          >
            <Download size={18} color={pal.strong} />
          </GButton>
        </View>
        <View
          className="flex-row items-center justify-center"
          style={{ height: 48, gap: 28 }}
        >
          <GButton
            size="icon"
            onPress={() => switchMonth(prevMonthId(cursorId))}
            accessibilityLabel={t("money_prev_month")}
            className="h-[34px] w-[34px] rounded-full"
          >
            <ChevronLeft size={22} color={pal.strong} />
          </GButton>
          <RNText
            style={{ color: pal.strong, fontSize: 16, fontWeight: "700" }}
          >
            {fmt.monthLabel(month.id)}
          </RNText>
          <GButton
            size="icon"
            disabled={!canNext}
            onPress={() => switchMonth(nextMonthId(cursorId))}
            accessibilityLabel={t("money_next_month")}
            className="h-[34px] w-[34px] rounded-full"
          >
            <ChevronRight
              size={22}
              color={canNext ? pal.strong : pal.faint}
            />
          </GButton>
        </View>
        <View style={{ height: 1, backgroundColor: pal.hairline }} />
      </View>

      {/*
        key on the month id: switching months re-mounts the whole body
        (scroll resets to the top, stat count-ups replay) — like the
        reference. Android 15+ (targetSdk 36) does not resize the window
        for the IME — the KAV (behavior "height") shrinks the viewport
        instead, so the search field and the day list keep working while
        the keyboard is up.
      */}
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          key={month.id}
          className="flex-1"
          contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
          stickyHeaderIndices={stickyIndices}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          {children}
        </ScrollView>
      </KeyboardAvoidingView>

      {/* add button (stage 0014) */}
      <GButton
        size="icon"
        onPress={openAdd}
        accessibilityLabel={t("money_add")}
        className="absolute h-14 w-14 items-center justify-center rounded-full"
        style={{
          right: 20,
          bottom: 24,
          backgroundColor: pal.card,
          borderWidth: 1,
          borderColor: pal.hairline,
        }}
      >
        <Plus size={24} color={pal.strong} strokeWidth={2.4} />
      </GButton>

      <MoneySheet
        open={sheet != null}
        pal={pal}
        topInset={insets.top}
        kbTop={kbTop}
        editing={sheet?.mode === "edit" ? sheet.tx : null}
        onClose={() => setSheet(null)}
        onSubmit={(draft) => {
          if (sheet?.mode === "edit") onUpdate?.(sheet.tx, draft);
          else onAdd?.(draft);
          setSheet(null);
        }}
      />
    </View>
  );
}

// ─── Top block: stat cards + category card + search + tabs ──────────────────

function TopBlock({
  month,
  tab,
  catSel,
  query,
  pal,
  onTab,
  onCat,
  onQuery,
  empty,
}: {
  month: MonthData;
  tab: Tab;
  catSel: Category | null;
  query: string;
  pal: Palette;
  onTab: (t: Tab) => void;
  onCat: (c: Category | null) => void;
  onQuery: (q: string) => void;
  empty: boolean;
}) {
  const { t } = useLocale();
  const fmt = useFmt();

  // "к нояб." / "vs Nov" — the previous calendar month's short name.
  const vsLabel = t("money_vs_prev").replace(
    "{m}",
    fmt.monthShort(prevMonthId(month.id)),
  );

  return (
    <View style={{ marginBottom: 4 }}>
      <View className="flex-row px-5" style={{ marginTop: 4, gap: 12 }}>
        <StatCard
          label={t("money_in")}
          cents={month.moneyInCents}
          pct={month.moneyInPct}
          vsLabel={vsLabel}
          pal={pal}
          kind="in"
        />
        <StatCard
          label={t("money_out")}
          cents={month.moneyOutCents}
          pct={month.moneyOutPct}
          vsLabel={vsLabel}
          pal={pal}
          kind="out"
        />
      </View>

      {/* category card — the five chips share ONE row (flex: 1 each, user
          feedback post-device-pass: the 62 dp fixed width wrapped the fifth
          chip on ~360 dp screens) */}
      <View className="px-5" style={{ marginTop: 12 }}>
        <View
          className="rounded-[22px]"
          style={{
            backgroundColor: pal.card,
            padding: 16,
          }}
        >
          <View className="flex-row items-center justify-between">
            <RNText
              style={{ color: pal.muted, fontSize: 13.5, fontWeight: "500" }}
            >
              {t("money_cat_spend")}
            </RNText>
            {catSel ? (
              <CatHint month={month} cat={catSel} pal={pal} />
            ) : (
              <RNText style={{ color: pal.faint, fontSize: 12.5 }}>
                {t("money_tap_filter")}
              </RNText>
            )}
          </View>
          <View className="flex-row mt-3" style={{ gap: 4 }}>
            {month.cats.map((c) => (
              <CategoryChip
                key={c.id}
                cat={c}
                valueLabel={fmt.moneyInt(Math.round(c.totalCents / 100))}
                selected={catSel === c.id}
                pal={pal}
                onPress={() => onCat(catSel === c.id ? null : c.id)}
              />
            ))}
          </View>
        </View>
      </View>

      {/* search */}
      <View className="px-5" style={{ marginTop: 12 }}>
        <GInput
          className="h-[46px] rounded-[15px] px-[14px]"
          style={{ backgroundColor: pal.card }}
        >
          <GInputSlot>
            <Search size={18} color={pal.strong} />
          </GInputSlot>
          <GInputField
            className="text-base"
            style={{ color: pal.strong }}
            placeholder={t("money_search")}
            placeholderTextColor={pal.muted}
            accessibilityLabel={t("money_search")}
            value={query}
            onChangeText={onQuery}
          />
        </GInput>
      </View>

      {/* tabs */}
      <View className="px-5" style={{ marginTop: 10 }}>
        <GTabs
          value={tab}
          onValueChange={(v: string) => onTab(v as Tab)}
          orientation="horizontal"
        >
          <GTabsList
            className="h-[42px] rounded-[15px] p-1"
            style={{ backgroundColor: pal.tabBar }}
          >
            <GTabsIndicator
              className="rounded-[11px]"
              style={{ backgroundColor: pal.tabPill }}
            />
            {(["all", "income", "expenses"] as Tab[]).map((k) => (
              <GTabsTrigger
                key={k}
                value={k}
                className="flex-1 rounded-[11px]"
              >
                <GTabsTriggerText
                  style={{
                    color: tab === k ? pal.strong : pal.muted,
                    fontSize: 14,
                    fontWeight: "600",
                  }}
                >
                  {t(`money_tab_${k}`)}
                </GTabsTriggerText>
              </GTabsTrigger>
            ))}
          </GTabsList>
        </GTabs>
      </View>

      {empty ? (
        <View style={{ paddingVertical: 48 }} className="items-center">
          <RNText style={{ color: pal.muted, fontSize: 14 }}>{t("empty")}</RNText>
        </View>
      ) : null}
    </View>
  );
}

function CatHint({
  month,
  cat,
  pal,
}: {
  month: MonthData;
  cat: Category;
  pal: Palette;
}) {
  const { t } = useLocale();
  const c = month.cats.find((x) => x.id === cat);
  const pct =
    c && month.moneyOutCents > 0
      ? Math.round((c.totalCents / month.moneyOutCents) * 100)
      : 0;
  return (
    <RNText style={{ color: pal.strong, fontSize: 12.5, fontWeight: "600" }}>
      {t(CAT_LABEL[cat])} · {pct}%
    </RNText>
  );
}

function CategoryChip({
  cat,
  valueLabel,
  selected,
  pal,
  onPress,
}: {
  cat: { id: Category; totalCents: number };
  valueLabel: string;
  selected: boolean;
  pal: Palette;
  onPress: () => void;
}) {
  const { t } = useLocale();
  return (
    <GPressable
      onPress={onPress}
      accessibilityLabel={`${t(CAT_LABEL[cat.id])} ${valueLabel}`}
      style={{
        flex: 1,
        height: 43,
        borderRadius: 12,
        backgroundColor: selected ? pal.nested : "transparent",
        alignItems: "center",
        justifyContent: "center",
      }}
    >
      <RNText
        numberOfLines={1}
        style={{
          color: pal.strong,
          fontSize: 13.5,
          fontWeight: "700",
          letterSpacing: -0.2,
        }}
      >
        {valueLabel}
      </RNText>
      <RNText
        numberOfLines={1}
        style={{
          color: selected ? pal.strong : pal.muted,
          fontSize: 11.5,
          fontWeight: selected ? "600" : "400",
          marginTop: 1,
        }}
      >
        {t(CAT_LABEL[cat.id])}
      </RNText>
    </GPressable>
  );
}

// ─── Stat card ──────────────────────────────────────────────────────────────

function StatCard({
  label,
  cents,
  pct,
  vsLabel,
  pal,
  kind,
}: {
  label: string;
  cents: number;
  pct: number | null;
  vsLabel: string;
  pal: Palette;
  kind: "in" | "out";
}) {
  const fmt = useFmt();
  const animated = useCountUp(cents);
  const color = kind === "in" ? pal.green : pal.red;
  const tint = kind === "in" ? pal.greenTint : pal.redTint;
  const Icon = kind === "in" ? TrendingUp : TrendingDown;

  return (
    <View
      className="flex-1 rounded-[22px]"
      style={{ height: 110, backgroundColor: pal.card, padding: 14 }}
    >
      <View className="flex-row items-center" style={{ gap: 8 }}>
        <View
          className="items-center justify-center rounded-full"
          style={{ width: 26, height: 26, backgroundColor: tint }}
        >
          <Icon size={15} color={color} />
        </View>
        <RNText
          numberOfLines={1}
          style={{ color: pal.muted, fontSize: 13.5, fontWeight: "500" }}
        >
          {label}
        </RNText>
      </View>
      <RNText
        numberOfLines={1}
        style={{
          color: pal.strong,
          fontSize: 23,
          fontWeight: "700",
          letterSpacing: -0.7,
          marginTop: 10,
        }}
      >
        {fmt.money(Math.round(animated))}
      </RNText>
      {/* the delta is hidden when the previous month has no data of this
          kind (nothing to compare) — stage 0014 */}
      {pct != null ? (
        <View className="flex-row items-center" style={{ marginTop: 4, gap: 3 }}>
          <ArrowUpRight size={13} color={color} />
          <RNText style={{ color, fontSize: 12.5, fontWeight: "700" }}>
            {fmt.pct(pct)}
          </RNText>
          <RNText style={{ color: pal.muted, fontSize: 12.5 }}>{vsLabel}</RNText>
        </View>
      ) : null}
    </View>
  );
}

// ─── Day list ───────────────────────────────────────────────────────────────

function DayHeader({
  group,
  pal,
  signed,
}: {
  group: DayGroup;
  pal: Palette;
  signed: (cents: number) => string;
}) {
  return (
    <View
      className="flex-row items-center justify-between"
      style={{
        height: 40,
        paddingHorizontal: 24,
        backgroundColor: pal.pageBg,
      }}
    >
      <RNText
        style={{ color: pal.strong, fontSize: 13.5, fontWeight: "700" }}
      >
        {group.label}
      </RNText>
      <RNText style={{ color: pal.muted, fontSize: 13, fontWeight: "500" }}>
        {signed(group.total)}
      </RNText>
    </View>
  );
}

function DayCard({
  group,
  pal,
  signed,
  expandedId,
  onToggle,
  onEdit,
  onDelete,
}: {
  group: DayGroup;
  pal: Palette;
  signed: (cents: number) => string;
  expandedId: string | null;
  onToggle: (id: string) => void;
  onEdit: (tx: Tx) => void;
  onDelete: (tx: Tx) => void;
}) {
  return (
    <View
      className="mx-5 overflow-hidden rounded-[22px]"
      style={{ backgroundColor: pal.card, marginTop: 4 }}
    >
      {group.txs.map((tx) => (
        <TxRow
          key={tx.id}
          tx={tx}
          pal={pal}
          signed={signed}
          expanded={expandedId === tx.id}
          onToggle={() => onToggle(tx.id)}
          onEdit={onEdit}
          onDelete={onDelete}
        />
      ))}
    </View>
  );
}

function TxRow({
  tx,
  pal,
  signed,
  expanded,
  onToggle,
  onEdit,
  onDelete,
}: {
  tx: Tx;
  pal: Palette;
  signed: (cents: number) => string;
  expanded: boolean;
  onToggle: () => void;
  onEdit: (tx: Tx) => void;
  onDelete: (tx: Tx) => void;
}) {
  const { t } = useLocale();
  const fmt = useFmt();
  const income = tx.amountCents > 0;
  const Icon = CAT_ICON[tx.category];

  // The time is the LOCAL clock time of `createdAt` — shown only when the
  // entry was created on its own date. Backdated rows (created via the web
  // with a past date, or parsed from a phrase with an explicit date) show
  // the category only: their createdAt is "when it was logged", not "when
  // it happened".
  const time =
    localIso(new Date(tx.createdMs)) === tx.iso ? fmt.time(tx.createdMs) : null;

  const meta = time ? `${t(CAT_LABEL[tx.category])} · ${time}` : t(CAT_LABEL[tx.category]);

  return (
    <>
      <GPressable
        className="flex-row items-center"
        style={{ height: 68, paddingHorizontal: 14 }}
        accessibilityLabel={`${tx.name}, ${signed(tx.amountCents)}, ${meta}`}
        accessibilityState={{ expanded }}
        onPress={onToggle}
      >
        <View
          className="items-center justify-center"
          style={{
            width: 44,
            height: 44,
            borderRadius: 14,
            backgroundColor: tileColor(tx.name),
          }}
        >
          <Icon size={20} color="#FFFFFF" />
        </View>
        <View className="flex-1" style={{ marginLeft: 12, marginRight: 8 }}>
          <RNText
            numberOfLines={1}
            style={{
              color: pal.strong,
              fontSize: 15.5,
              fontWeight: "600",
              letterSpacing: -0.2,
            }}
          >
            {tx.name}
          </RNText>
          <RNText
            numberOfLines={1}
            style={{ color: pal.muted, fontSize: 13, marginTop: 2 }}
          >
            {meta}
          </RNText>
        </View>
        <View className="items-end justify-center">
          <RNText
            style={{
              color: income ? pal.green : pal.strong,
              fontSize: 15.5,
              fontWeight: "600",
              letterSpacing: -0.2,
            }}
          >
            {signed(tx.amountCents)}
          </RNText>
        </View>
      </GPressable>
      {expanded ? (
        <TxDetail tx={tx} pal={pal} onEdit={() => onEdit(tx)} onDelete={() => onDelete(tx)} />
      ) : null}
    </>
  );
}

// ─── Expanded detail (stage 0014: date + category + note + edit/delete) ────

function TxDetail({
  tx,
  pal,
  onEdit,
  onDelete,
}: {
  tx: Tx;
  pal: Palette;
  onEdit: () => void;
  onDelete: () => void;
}) {
  const { t } = useLocale();
  const fmt = useFmt();
  // two-tap confirm (Food convention): the first tap arms the delete, the
  // second fires. The component unmounts when the card collapses, which
  // disarms the state automatically.
  const [confirming, setConfirming] = useState(false);

  const time =
    localIso(new Date(tx.createdMs)) === tx.iso ? fmt.time(tx.createdMs) : null;
  const baseDate = fmt.dayLabel(new Date(`${tx.iso}T12:00:00`));

  const rows: [string, string][] = [
    [t("date"), time ? `${baseDate} · ${time}` : baseDate],
    [t("money_category"), t(CAT_LABEL[tx.category])],
  ];
  if (tx.note) rows.push([t("note"), tx.note]);

  return (
    <Animated.View
      entering={FadeInDown.duration(180)}
      className="gap-2"
      style={{ marginHorizontal: 14, marginBottom: 12 }}
    >
      <View
        style={{
          borderRadius: 16,
          backgroundColor: pal.nested,
          padding: 14,
          gap: 17,
        }}
      >
        {rows.map(([label, value]) => (
          <View key={label} className="flex-row items-center">
            <RNText style={{ color: pal.muted, fontSize: 13.5 }}>{label}</RNText>
            <View className="flex-1" />
            <RNText
              numberOfLines={1}
              style={{
                color: pal.strong,
                fontSize: 13.5,
                fontWeight: "600",
              }}
            >
              {value}
            </RNText>
          </View>
        ))}
      </View>
      <View className="flex-row gap-2">
        <GButton
          size="icon"
          onPress={onEdit}
          accessibilityLabel={t("edit")}
          className="flex-1 h-[40px] rounded-[14px]"
          style={{ backgroundColor: pal.nested }}
        >
          <GButtonText
            style={{ color: pal.strong, fontSize: 14, fontWeight: "600" }}
          >
            {t("edit")}
          </GButtonText>
        </GButton>
        <GButton
          size="icon"
          onPress={() => (confirming ? onDelete() : setConfirming(true))}
          accessibilityLabel={
            confirming ? t("money_delete_confirm") : t("delete")
          }
          className="flex-1 h-[40px] rounded-[14px]"
          style={{
            backgroundColor: confirming ? pal.red : pal.nested,
          }}
        >
          <GButtonText
            style={{
              color: confirming ? "#FFFFFF" : pal.strong,
              fontSize: 14,
              fontWeight: "600",
            }}
          >
            {confirming ? t("money_delete_confirm") : t("delete")}
          </GButtonText>
        </GButton>
      </View>
    </Animated.View>
  );
}

// ─── Sheet shell (gluestack Overlay + Reanimated motion) ────────────────────
// The gluestack BottomSheet build requires @gorhom/bottom-sheet (a native
// module, not installed here). The sheet shell (spring + drag + backdrop)
// is custom — the same idiom as the Food pattern's sheet; the overlay
// primitive it sits on is gluestack's `Overlay` (mounted at the root).
// Sheets stay mounted through their close animation, so the parent keeps
// them rendered and toggles `open`.

function Sheet({
  open,
  onClose,
  pal,
  header,
  children,
  bottom,
}: {
  open: boolean;
  onClose: () => void;
  pal: Palette;
  header: React.ReactNode;
  children: React.ReactNode;
  /**
   * offset from the screen bottom (the gluestack Overlay is full-screen
   * absolute, so screen coordinates). While the IME is up the sheet lifts
   * its bottom edge to the keyboard top, so the form stays visible.
   */
  bottom?: number;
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
            <View className="items-center" style={{ paddingTop: 8, paddingBottom: 2 }}>
              <View
                style={{
                  width: 36,
                  height: 4,
                  borderRadius: 2,
                  backgroundColor: pal.faint,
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

// ─── Add/edit operation sheet (stage 0014) ─────────────────────────────────
// Name + amount + expense/income + category + optional note. Date = today
// (add) / the entry's own date (edit): backdating is done via voice input,
// which parses explicit dates. Submit is synchronous — the local-first
// write happens in the route's action, the sheet just hands over the draft.

function MoneySheet({
  open,
  pal,
  topInset,
  kbTop,
  editing,
  onClose,
  onSubmit,
}: {
  open: boolean;
  pal: Palette;
  /** safe-area top inset — the header pads to just below the status bar */
  topInset: number;
  /** window y of the keyboard top while the IME is open (null = closed) */
  kbTop: number | null;
  /** when editing: the row being edited (prefills the form) */
  editing: Tx | null;
  onClose: () => void;
  onSubmit: (draft: MoneyDraft) => void;
}) {
  const { t } = useLocale();
  const fmt = useFmt();
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [type, setType] = useState<"expense" | "income">("expense");
  const [category, setCategory] = useState<Category>("other");
  const [note, setNote] = useState("");

  // Reset / prefill when a new session opens (the sheet stays mounted
  // across close animations, so `open` is the session boundary).
  // Adjusting state during render — not an effect — keeps it out of the
  // commit phase (stage-0008 convention from AddFoodSheet).
  const [prevOpen, setPrevOpen] = useState(open);
  if (open !== prevOpen) {
    setPrevOpen(open);
    if (open) {
      setTitle(editing ? editing.name : "");
      setAmount(editing ? String(Math.abs(editing.amountCents) / 100) : "");
      setType(editing ? (editing.amountCents > 0 ? "income" : "expense") : "expense");
      setCategory(editing ? editing.category : "other");
      setNote(editing?.note ?? "");
    }
  }

  // Double-submit guard (stage-0008 device pass): state updates are async,
  // so a second tap landing before the re-render would pass `canSubmit`
  // again and submit twice. The ref is checked + set SYNCHRONOUSLY inside
  // submit, so same-frame double-taps are caught. Reset when a new session
  // opens. Refs must not be touched during render (eslint), so the reset
  // lives in an effect — it runs well before any tap could land.
  const submittedRef = React.useRef(false);
  React.useEffect(() => {
    if (open) submittedRef.current = false;
  }, [open]);

  // Accept both "." and "," as the decimal separator (ru keyboards).
  const amountNum = Number.parseFloat(amount.replace(",", "."));
  const canSubmit =
    title.trim().length > 0 && Number.isFinite(amountNum) && amountNum > 0;

  const submit = () => {
    if (!canSubmit || submittedRef.current) return;
    submittedRef.current = true;
    onSubmit({
      title: title.trim(),
      amountCents: Math.round(amountNum * 100),
      type,
      category,
      note: note.trim() ? note.trim() : null,
      // add: today (local); edit: the entry's own date, unchanged
      date: editing ? editing.iso : localIso(new Date()),
    });
  };

  const inputStyle = {
    backgroundColor: pal.nested,
    borderWidth: 1,
    borderColor: pal.hairline,
  } as const;

  // Keyboard open → the sheet's bottom edge sits ON the keyboard top, so
  // the whole form stays above the IME (the screen does not resize on
  // Android 15+). Closed → the content-sized sheet at the screen bottom.
  const screenH = Dimensions.get("screen").height;
  const kbOpen = kbTop != null && kbTop > 100;
  const sheetBottom = kbOpen ? Math.round(screenH - kbTop) : 0;

  return (
    <Sheet
      open={open}
      onClose={onClose}
      pal={pal}
      bottom={sheetBottom}
      header={
        <View
          className="px-4"
          style={{ marginTop: 10, ...(kbOpen ? { paddingTop: topInset } : null) }}
        >
            <View className="flex-row items-center justify-between">
              <RNText
                style={{ color: pal.strong, fontSize: 17, fontWeight: "800" }}
              >
                {editing ? t("money_edit_title") : t("money_add")}
              </RNText>
              <GButton
                size="icon"
                onPress={onClose}
                accessibilityLabel={t("cancel")}
                className="h-9 w-9 rounded-full"
                style={{ backgroundColor: pal.nested }}
              >
                <X size={16} color={pal.muted} />
              </GButton>
            </View>

            {/* expense / income toggle */}
            <View className="flex-row mt-3" style={{ gap: 8 }}>
              <GPressable
                onPress={() => setType("expense")}
                accessibilityLabel={t("expense")}
                style={{
                  flex: 1,
                  height: 42,
                  borderRadius: 14,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor:
                    type === "expense" ? pal.redTint : "transparent",
                  borderWidth: 1,
                  borderColor:
                    type === "expense" ? pal.red : "transparent",
                }}
              >
                <RNText
                  style={{
                    color: type === "expense" ? pal.red : pal.muted,
                    fontSize: 14,
                    fontWeight: "700",
                  }}
                >
                  {t("expense")}
                </RNText>
              </GPressable>
              <GPressable
                onPress={() => setType("income")}
                accessibilityLabel={t("income")}
                style={{
                  flex: 1,
                  height: 42,
                  borderRadius: 14,
                  alignItems: "center",
                  justifyContent: "center",
                  backgroundColor:
                    type === "income" ? pal.greenTint : "transparent",
                  borderWidth: 1,
                  borderColor:
                    type === "income" ? pal.green : "transparent",
                }}
              >
                <RNText
                  style={{
                    color: type === "income" ? pal.green : pal.muted,
                    fontSize: 14,
                    fontWeight: "700",
                  }}
                >
                  {t("income")}
                </RNText>
              </GPressable>
            </View>

            <GInput className="mt-2" style={inputStyle}>
              <GInputField
                placeholder={t("money_name_ph")}
                placeholderTextColor={pal.faint}
                style={{ color: pal.strong }}
                value={title}
                onChangeText={setTitle}
              />
            </GInput>
            <GInput className="mt-2" style={inputStyle}>
              <GInputSlot>
                <RNText style={{ color: pal.muted, fontSize: 15 }}>
                  {fmt.currencySymbol}
                </RNText>
              </GInputSlot>
              <GInputField
                placeholder="0.00"
                placeholderTextColor={pal.faint}
                keyboardType="decimal-pad"
                style={{ color: pal.strong }}
                value={amount}
                onChangeText={setAmount}
              />
            </GInput>

            {/* category chips */}
            <View className="flex-row flex-wrap mt-3" style={{ gap: 6 }}>
              {CATEGORIES.map((c) => (
                <GPressable
                  key={c}
                  onPress={() => setCategory(c)}
                  accessibilityLabel={t(CAT_LABEL[c])}
                  accessibilityState={{ selected: category === c }}
                  style={{
                    height: 34,
                    borderRadius: 12,
                    paddingHorizontal: 12,
                    alignItems: "center",
                    justifyContent: "center",
                    backgroundColor:
                      category === c ? pal.nested : "transparent",
                    borderWidth: 1,
                    borderColor:
                      category === c ? pal.strong : "transparent",
                  }}
                >
                  <RNText
                    style={{
                      color: category === c ? pal.strong : pal.muted,
                      fontSize: 13,
                      fontWeight: "600",
                    }}
                  >
                    {t(CAT_LABEL[c])}
                  </RNText>
                </GPressable>
              ))}
            </View>

            <GInput className="mt-2" style={inputStyle}>
              <GInputField
                placeholder={t("money_note_ph")}
                placeholderTextColor={pal.faint}
                style={{ color: pal.strong }}
                value={note}
                onChangeText={setNote}
                multiline
                maxLength={120}
              />
            </GInput>
          </View>
      }
    >
      <View className="px-4" style={{ paddingTop: 14, paddingBottom: 24 }}>
          <GButton
            onPress={submit}
            disabled={!canSubmit}
            accessibilityLabel={editing ? t("save") : t("add")}
            className="h-11 rounded-[14px]"
            style={{ backgroundColor: pal.strong }}
          >
            <GButtonText
              style={{ color: pal.pageBg, fontSize: 15, fontWeight: "700" }}
            >
              {editing ? t("save") : t("add")}
            </GButtonText>
          </GButton>
        </View>
    </Sheet>
  );
}
