/**
 * "Transaction history" — the gluestack pattern screen
 * (https://gluestack.io/preview/transaction-history) rebuilt for the Money
 * tab.
 *
 * The original is a Pro pattern (code unavailable on this gluestack plan),
 * so the screen is reconstructed from the live preview: the recorded
 * structure, palettes, sample data and interaction states live in
 * `docs/stages/0005-money-transaction-pattern/log.md` (appendix A in
 * `task.md`).
 *
 * gluestack-ui v5 components where they can express the reference
 * (Tabs with the sliding pill indicator, Input, Pressable/Button — see
 * `@/components/ui/gluestack`); plain RN + Reanimated where gluestack
 * cannot (sticky day-group headers, count-up stat numbers, row expansion).
 *
 * Note on sticky headers: RN 0.88 (Expo SDK 58) moved `stickyHeaderIndices`
 * from FlatList to ScrollView, and it docks *whole direct children*. The
 * list is therefore a ScrollView with static children
 * [top block, day-header₀, rows₀, day-header₁, rows₁, …] where each
 * day-header child is one of the sticky indices (opaque page-bg, 40 px),
 * matching the reference's `position: sticky` 40-px group headers.
 *
 * No network: everything is sample data.
 *
 * Contract: same Data/Actions convention as `nutrition-log.tsx` — on its
 * own it runs on SAMPLE data with local state; a later stage wires real
 * data. Unwired actions answer with "coming soon".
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
  ScrollView,
  Text as RNText,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  ArrowLeft,
  ArrowUpRight,
  Briefcase,
  Bus,
  Clapperboard,
  Coffee,
  Cross,
  Download,
  Landmark,
  MonitorSmartphone,
  Music,
  Plane,
  Search,
  Shirt,
  ShoppingCart,
  TrainFront,
  TrendingDown,
  TrendingUp,
  type LucideIcon,
  UtensilsCrossed,
  Wifi,
  Zap,
  ChevronLeft,
  ChevronRight,
} from "lucide-react-native";
import Animated, { FadeInDown } from "react-native-reanimated";

// ─── Palette ────────────────────────────────────────────────────────────────
// The reference screen ships its own iOS-system-style identity (stage
// decision 1) — it is not the app's blue primary. Every colour below derives
// from this palette; the screen themes itself for both app themes.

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
    personTile: dark ? "#222225" : "#F4F4F5",
    hairline: dark ? "#29292D" : "rgba(0,0,0,0.06)",
    // text
    strong: dark ? "#FAFAFA" : "#0A0A0A",
    muted: dark ? "#8A8A8F" : "#7A7A80",
    faint: dark ? "#48484D" : "#C2C2C8",
    // values
    green: dark ? "#34D399" : "#059669",
    red: dark ? "#FF6B6B" : "#E5484D",
    pendingText: dark ? "#FBBF24" : "#B45309",
    pendingBg: "rgba(245,158,11,0.16)",
    refundText: dark ? "#34D399" : "#059669",
    refundBg: dark ? "rgba(52,211,153,0.15)" : "rgba(16,185,129,0.14)",
    greenTint: dark ? "rgba(52,211,153,0.15)" : "rgba(5,150,105,0.14)",
    redTint: dark ? "rgba(255,107,107,0.15)" : "rgba(229,72,77,0.14)",
  };
}

// ─── Formatting helpers ─────────────────────────────────────────────────────

function useFmt() {
  const { locale } = useLocale();
  const tag = locale === "ru" ? "ru-RU" : "en-US";
  return useMemo(
    () => ({
      tag,
      /** "$4,676.00" (en) / "4 676,00 $" (ru) */
      money: (cents: number) => {
        const abs = (Math.abs(cents) / 100).toLocaleString(tag, {
          minimumFractionDigits: 2,
          maximumFractionDigits: 2,
        });
        return tag === "ru-RU" ? `${abs} $` : `$${abs}`;
      },
      /** "$272" (en) / "272 $" (ru) — category chip values */
      moneyInt: (dollars: number) =>
        tag === "ru-RU"
          ? `${dollars.toLocaleString(tag)} $`
          : `$${dollars.toLocaleString(tag)}`,
      pct: (p: number) =>
        `${p.toLocaleString(tag, { maximumFractionDigits: 1 })}%`,
      /** "Wed, Nov 25" (en) / "ср, 25 ноя" (ru) */
      dayLabel: (d: Date) =>
        d.toLocaleDateString(tag, {
          weekday: "short",
          month: "short",
          day: "numeric",
        }),
    }),
    [tag],
  );
}

// The signed formatter above is fiddly — keep one implementation.
function makeSigned(tag: string) {
  return (cents: number) => {
    const num = (Math.abs(cents) / 100).toLocaleString(tag, {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    });
    const money = tag === "ru-RU" ? `${num} $` : `$${num}`;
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

// ─── Types & sample data ────────────────────────────────────────────────────

export type Category = "food" | "transport" | "shopping" | "bills" | "other";
export type Tab = "all" | "income" | "expenses";

export interface Tx {
  id: string;
  /** ISO date, e.g. "2026-11-27" */
  iso: string;
  /** reference-style clock time, e.g. "1:24 PM" (kept in en form in both locales, stage-4 convention) */
  time: string;
  name: string;
  /** i18n key of the "meta · time" line (category word or status) */
  metaKey: string;
  /** signed cents: + income, − expense */
  amountCents: number;
  category: Category;
  person?: boolean;
  badge?: "pending" | "refund";
  detail: {
    /** i18n key of the payment instrument */
    paidWithKey: string;
    reference: string;
    /** i18n key of the optional note line */
    noteKey?: string;
  };
}

export interface MonthData {
  id: string;
  /** i18n key, e.g. "November 2026" */
  labelKey: string;
  /** i18n key, e.g. "vs Oct" */
  vsKey: string;
  moneyInCents: number;
  moneyInPct: number;
  moneyOutCents: number;
  moneyOutPct: number;
  cats: { id: Category; labelKey: string; totalDollars: number }[];
  txs: Tx[];
  /** "today" in this sample month (null for past months) */
  todayIso: string | null;
  /** the current real month — Next month is disabled on it */
  current: boolean;
}

/** Merchant tiles: colour + icon (people render as a grey circle + initials). */
const TILES: Record<string, { color: string; icon: LucideIcon }> = {
  "Corner Roastery": { color: "#A8623A", icon: Coffee },
  "Loop Transit": { color: "#2F6BFF", icon: Bus },
  "Metro Rides": { color: "#64748B", icon: TrainFront },
  "Osteria Lucca": { color: "#D9463E", icon: UtensilsCrossed },
  "Fieldnotes Market": { color: "#2E9E5B", icon: ShoppingCart },
  "Tidewater Studio": { color: "#0E8F9E", icon: Briefcase },
  "Bay Power & Light": { color: "#F59E0B", icon: Zap },
  "Harbor Lights Cinema": { color: "#7C3AED", icon: Clapperboard },
  "Linen & Loom": { color: "#7C8F4E", icon: Shirt },
  Soundwave: { color: "#EC4899", icon: Music },
  "Blue Door Cafe": { color: "#3B7DD8", icon: Coffee },
  "Skyline Air": { color: "#0EA5E9", icon: Plane },
  "Revenue Office": { color: "#6B7280", icon: Landmark },
  "Pixel & Post": { color: "#4F46E5", icon: MonitorSmartphone },
  "Fibernet Home": { color: "#F43F5E", icon: Wifi },
  "Greenhouse Pharmacy": { color: "#0EA5A0", icon: Cross },
};

const CARD = { paidWithKey: "money_card_everyday" };
const CASH = { paidWithKey: "money_cash" };

/** November 2026 — "today" is Fri Nov 27 (per the reference's detail card). */
const NOV_TXS: Tx[] = [
  {
    id: "nov-maya",
    iso: "2026-11-27",
    time: "1:24 PM",
    name: "Maya Chen",
    metaKey: "money_sent",
    amountCents: -4850,
    category: "other",
    person: true,
    detail: { ...CARD, reference: "WL-1127-6729", noteKey: "money_note_dinner_split" },
  },
  {
    id: "nov-corner",
    iso: "2026-11-27",
    time: "8:12 AM",
    name: "Corner Roastery",
    metaKey: "money_meta_coffee",
    amountCents: -640,
    category: "food",
    detail: { ...CASH, reference: "WL-1128-4410" },
  },
  {
    id: "nov-loop",
    iso: "2026-11-27",
    time: "7:46 AM",
    name: "Loop Transit",
    metaKey: "money_meta_transit",
    amountCents: -290,
    category: "transport",
    badge: "pending",
    detail: { ...CASH, reference: "WL-1129-2288" },
  },
  {
    id: "nov-metro1",
    iso: "2026-11-26",
    time: "11:42 PM",
    name: "Metro Rides",
    metaKey: "money_meta_ride",
    amountCents: -1875,
    category: "transport",
    detail: { ...CASH, reference: "WL-1130-7714" },
  },
  {
    id: "nov-osteria",
    iso: "2026-11-26",
    time: "8:30 PM",
    name: "Osteria Lucca",
    metaKey: "money_meta_restaurant",
    amountCents: -9240,
    category: "food",
    detail: { ...CARD, reference: "WL-1131-9052" },
  },
  {
    id: "nov-market1",
    iso: "2026-11-26",
    time: "5:16 PM",
    name: "Fieldnotes Market",
    metaKey: "money_meta_groceries",
    amountCents: -8624,
    category: "food",
    detail: { ...CARD, reference: "WL-1132-3345" },
  },
  {
    id: "nov-liam",
    iso: "2026-11-26",
    time: "10:05 AM",
    name: "Liam Novak",
    metaKey: "money_received",
    amountCents: 6400,
    category: "other",
    person: true,
    detail: { ...CASH, reference: "RC-1133-6120" },
  },
  {
    id: "nov-tidewater",
    iso: "2026-11-25",
    time: "9:00 AM",
    name: "Tidewater Studio",
    metaKey: "money_meta_salary",
    amountCents: 425000,
    category: "other",
    detail: { ...CARD, reference: "RC-1134-0091" },
  },
  {
    id: "nov-baypower",
    iso: "2026-11-25",
    time: "6:30 AM",
    name: "Bay Power & Light",
    metaKey: "money_meta_utilities",
    amountCents: -7420,
    category: "bills",
    detail: { ...CARD, reference: "WL-1135-8874" },
  },
  {
    id: "nov-harbor",
    iso: "2026-11-24",
    time: "7:10 PM",
    name: "Harbor Lights Cinema",
    metaKey: "money_meta_movies",
    amountCents: -3100,
    category: "other",
    detail: { ...CARD, reference: "WL-1136-2246" },
  },
  {
    id: "nov-linen1",
    iso: "2026-11-24",
    time: "3:20 PM",
    name: "Linen & Loom",
    metaKey: "money_returned_item",
    amountCents: 4200,
    category: "other",
    badge: "refund",
    detail: { ...CARD, reference: "RC-1137-5563" },
  },
  {
    id: "nov-sofia",
    iso: "2026-11-23",
    time: "12:15 PM",
    name: "Sofia Reyes",
    metaKey: "money_sent",
    amountCents: -12000,
    category: "other",
    person: true,
    detail: { ...CARD, reference: "WL-1138-1108" },
  },
  {
    id: "nov-soundwave",
    iso: "2026-11-23",
    time: "8:00 AM",
    name: "Soundwave",
    metaKey: "money_meta_subscription",
    amountCents: -999,
    category: "bills",
    detail: { ...CARD, reference: "WL-1139-4471" },
  },
  {
    id: "nov-linen2",
    iso: "2026-11-21",
    time: "2:48 PM",
    name: "Linen & Loom",
    metaKey: "money_meta_clothing",
    amountCents: -12899,
    category: "shopping",
    detail: { ...CARD, reference: "WL-1140-9930" },
  },
  {
    id: "nov-bluedoor",
    iso: "2026-11-21",
    time: "11:05 AM",
    name: "Blue Door Cafe",
    metaKey: "money_meta_brunch",
    amountCents: -1480,
    category: "food",
    detail: { ...CASH, reference: "WL-1141-3357" },
  },
  {
    id: "nov-metro2",
    iso: "2026-11-21",
    time: "9:12 AM",
    name: "Metro Rides",
    metaKey: "money_meta_ride",
    amountCents: -1430,
    category: "transport",
    detail: { ...CASH, reference: "WL-1142-6612" },
  },
  {
    id: "nov-skyline",
    iso: "2026-11-19",
    time: "6:22 PM",
    name: "Skyline Air",
    metaKey: "money_meta_flights",
    amountCents: -18640,
    category: "transport",
    detail: { ...CARD, reference: "WL-1143-2048" },
  },
  {
    id: "nov-revenue",
    iso: "2026-11-19",
    time: "12:00 PM",
    name: "Revenue Office",
    metaKey: "money_meta_tax_refund",
    amountCents: 32000,
    category: "other",
    detail: { ...CARD, reference: "RC-1144-7785" },
  },
  {
    id: "nov-pixel",
    iso: "2026-11-16",
    time: "4:40 PM",
    name: "Pixel & Post",
    metaKey: "money_meta_electronics",
    amountCents: -6450,
    category: "shopping",
    detail: { ...CARD, reference: "WL-1145-1126" },
  },
  {
    id: "nov-fibernet",
    iso: "2026-11-16",
    time: "7:00 AM",
    name: "Fibernet Home",
    metaKey: "money_meta_internet",
    amountCents: -5900,
    category: "bills",
    detail: { ...CARD, reference: "WL-1146-8893" },
  },
  {
    id: "nov-market2",
    iso: "2026-11-12",
    time: "6:55 PM",
    name: "Fieldnotes Market",
    metaKey: "money_meta_groceries",
    amountCents: -7218,
    category: "food",
    detail: { ...CARD, reference: "WL-1147-4409" },
  },
  {
    id: "nov-pharmacy",
    iso: "2026-11-12",
    time: "1:10 PM",
    name: "Greenhouse Pharmacy",
    metaKey: "money_meta_pharmacy",
    amountCents: -2360,
    category: "other",
    detail: { ...CASH, reference: "WL-1148-0236" },
  },
];

/** October 2026 — the reference's previous-month dataset (one row). */
const OCT_TXS: Tx[] = [
  {
    id: "oct-market",
    iso: "2026-10-28",
    time: "6:02 PM",
    name: "Fieldnotes Market",
    metaKey: "money_meta_groceries",
    amountCents: -9412,
    category: "food",
    detail: { ...CARD, reference: "WL-1028-6610" },
  },
];

const CAT_LABEL: Record<Category, string> = {
  food: "money_cat_food",
  transport: "money_cat_transport",
  shopping: "money_cat_shopping",
  bills: "money_cat_bills",
  other: "money_cat_other",
};

const SAMPLE_MONTHS: MonthData[] = [
  {
    id: "nov-2026",
    labelKey: "money_month_nov",
    vsKey: "money_vs_oct",
    moneyInCents: 467600,
    moneyInPct: 7.9,
    moneyOutCents: 105415,
    moneyOutPct: 9.6,
    cats: [
      { id: "food", labelKey: CAT_LABEL.food, totalDollars: 272 },
      { id: "transport", labelKey: CAT_LABEL.transport, totalDollars: 222 },
      { id: "shopping", labelKey: CAT_LABEL.shopping, totalDollars: 193 },
      { id: "bills", labelKey: CAT_LABEL.bills, totalDollars: 143 },
      { id: "other", labelKey: CAT_LABEL.other, totalDollars: 223 },
    ],
    txs: NOV_TXS,
    todayIso: "2026-11-27",
    current: true,
  },
  {
    id: "oct-2026",
    labelKey: "money_month_oct",
    vsKey: "money_vs_sep",
    moneyInCents: 433500,
    moneyInPct: 1.5,
    moneyOutCents: 96211,
    moneyOutPct: 24.1,
    cats: [
      { id: "food", labelKey: CAT_LABEL.food, totalDollars: 174 },
      { id: "transport", labelKey: CAT_LABEL.transport, totalDollars: 67 },
      { id: "shopping", labelKey: CAT_LABEL.shopping, totalDollars: 543 },
      { id: "bills", labelKey: CAT_LABEL.bills, totalDollars: 150 },
      { id: "other", labelKey: CAT_LABEL.other, totalDollars: 28 },
    ],
    txs: OCT_TXS,
    todayIso: null,
    current: false,
  },
];

// ─── Contract ───────────────────────────────────────────────────────────────
// What the screen shows (Data) and what it can do (Actions). On its own it
// runs on SAMPLE with local state; a later stage plugs in real data and
// handlers. Unwired actions answer with "coming soon".

export type Data = {
  /** months, newest first (index 0 = the newest month) */
  months: MonthData[];
  /** index into `months` to show first */
  startMonthIndex?: number;
};
export type Actions = {
  onBack?: () => void;
  onExport?: (month: MonthData) => void;
  onSplit?: (tx: Tx) => void;
  onRepeat?: (tx: Tx) => void;
  onReport?: (tx: Tx) => void;
};
type Props = { data?: Data; on?: Actions };

const SAMPLE: Data = { months: SAMPLE_MONTHS, startMonthIndex: 0 };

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
    const yIso = y.toISOString().slice(0, 10);
    if (iso === yIso) return t("money_yesterday");
  }
  return fmt.dayLabel(new Date(`${iso}T12:00:00`));
}

// ─── Screen ─────────────────────────────────────────────────────────────────

export default function TransactionHistoryPattern({
  data = SAMPLE,
  on = {},
}: Props) {
  const pal = usePalette();
  const { t } = useLocale();
  const fmt = useFmt();
  const signed = useMemo(() => makeSigned(fmt.tag), [fmt.tag]);
  const insets = useSafeAreaInsets();

  const [monthIdx, setMonthIdx] = useState(data.startMonthIndex ?? 0);
  const [tab, setTab] = useState<Tab>("all");
  const [catSel, setCatSel] = useState<Category | null>(null);
  const [query, setQuery] = useState("");
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const month = data.months[monthIdx];
  // `months` is ordered newest-first: "previous month" = older = next index,
  // "next month" = newer = previous index (disabled on the current month).
  const canPrev = monthIdx < data.months.length - 1;
  const canNext = !month.current && monthIdx > 0;

  const switchMonth = useCallback(
    (idx: number) => {
      if (idx < 0 || idx >= data.months.length) return;
      setMonthIdx(idx);
      setTab("all");
      setCatSel(null);
      setQuery("");
      setExpandedId(null);
    },
    [data.months.length],
  );

  const { onBack, onExport, onSplit, onRepeat, onReport } = on;

  // Stubbed reference actions (no-ops in the preview too): wired actions
  // are called, otherwise the app's "coming soon" alert (stage-3 convention).
  const onBackTap = () => {
    if (onBack) onBack();
    else Alert.alert(t("app_name"), t("coming_soon"));
  };
  const onExportTap = () => {
    if (onExport) onExport(month);
    else Alert.alert(t("app_name"), t("coming_soon"));
  };
  const onSplitTap = useCallback(
    (tx: Tx) => {
      if (onSplit) onSplit(tx);
      else Alert.alert(t("app_name"), t("coming_soon"));
    },
    [onSplit, t],
  );
  const onRepeatTap = useCallback(
    (tx: Tx) => {
      if (onRepeat) onRepeat(tx);
      else Alert.alert(t("app_name"), t("coming_soon"));
    },
    [onRepeat, t],
  );
  const onReportTap = useCallback(
    (tx: Tx) => {
      if (onReport) onReport(tx);
      else Alert.alert(t("app_name"), t("coming_soon"));
    },
    [onReport, t],
  );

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
        const meta = t(tx.metaKey).toLowerCase();
        const badge =
          tx.badge === "pending"
            ? t("money_pending")
            : tx.badge === "refund"
              ? t("money_refund")
              : "";
        if (
          !tx.name.toLowerCase().includes(q) &&
          !meta.includes(q) &&
          !badge.toLowerCase().includes(q)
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
          onToggle={(id) =>
            setExpandedId((cur) => (cur === id ? null : id))
          }
          onSplit={onSplitTap}
          onRepeat={onRepeatTap}
          onReport={onReportTap}
        />,
      );
    }
    return list;
  }, [groups, month, tab, catSel, query, pal, expandedId, signed, onSplitTap, onRepeatTap, onReportTap]);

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
            accessibilityLabel={
              t("money_export").replace("{month}", t(month.labelKey))
            }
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
            disabled={!canPrev}
            onPress={() => switchMonth(monthIdx + 1)}
            accessibilityLabel={t("money_prev_month")}
            className="h-[34px] w-[34px] rounded-full"
          >
            <ChevronLeft
              size={22}
              color={canPrev ? pal.strong : pal.faint}
            />
          </GButton>
          <RNText
            style={{ color: pal.strong, fontSize: 16, fontWeight: "700" }}
          >
            {t(month.labelKey)}
          </RNText>
          <GButton
            size="icon"
            disabled={!canNext}
            onPress={() => switchMonth(monthIdx - 1)}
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
        key on the month: switching months re-mounts the whole body (scroll
        resets to the top, stat count-ups replay) — like the reference.
      */}
      <ScrollView
        key={month.id}
        className="flex-1"
        contentContainerStyle={{ paddingBottom: insets.bottom + 24 }}
        stickyHeaderIndices={stickyIndices}
        showsVerticalScrollIndicator={false}
      >
        {children}
      </ScrollView>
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

  return (
    <View style={{ marginBottom: 4 }}>
      <View className="flex-row px-5" style={{ marginTop: 4, gap: 12 }}>
        <StatCard
          label={t("money_in")}
          cents={month.moneyInCents}
          pct={month.moneyInPct}
          vsKey={month.vsKey}
          pal={pal}
          kind="in"
        />
        <StatCard
          label={t("money_out")}
          cents={month.moneyOutCents}
          pct={month.moneyOutPct}
          vsKey={month.vsKey}
          pal={pal}
          kind="out"
        />
      </View>

      {/* category card */}
      <View className="px-5" style={{ marginTop: 12 }}>
        <View
          className="justify-between rounded-[22px]"
          style={{
            height: 123,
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
          <View className="flex-row justify-center">
            {month.cats.map((c) => (
              <CategoryChip
                key={c.id}
                cat={c}
                valueLabel={fmt.moneyInt(c.totalDollars)}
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
  const pct = c
    ? Math.round((c.totalDollars / (month.moneyOutCents / 100)) * 100)
    : 0;
  return (
    <RNText style={{ color: pal.strong, fontSize: 12.5, fontWeight: "600" }}>
      {t(c ? c.labelKey : CAT_LABEL[cat])} · {pct}%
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
  cat: { id: Category; labelKey: string; totalDollars: number };
  valueLabel: string;
  selected: boolean;
  pal: Palette;
  onPress: () => void;
}) {
  const { t } = useLocale();
  return (
    <GPressable
      onPress={onPress}
      accessibilityLabel={`${t(cat.labelKey)} ${valueLabel}`}
      style={{
        width: 67,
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
        {t(cat.labelKey)}
      </RNText>
    </GPressable>
  );
}

// ─── Stat card ──────────────────────────────────────────────────────────────

function StatCard({
  label,
  cents,
  pct,
  vsKey,
  pal,
  kind,
}: {
  label: string;
  cents: number;
  pct: number;
  vsKey: string;
  pal: Palette;
  kind: "in" | "out";
}) {
  const { t } = useLocale();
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
      <View className="flex-row items-center" style={{ marginTop: 4, gap: 3 }}>
        <ArrowUpRight size={13} color={color} />
        <RNText style={{ color, fontSize: 12.5, fontWeight: "700" }}>
          {fmt.pct(pct)}
        </RNText>
        <RNText style={{ color: pal.muted, fontSize: 12.5 }}>
          {t(vsKey)}
        </RNText>
      </View>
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
  onSplit,
  onRepeat,
  onReport,
}: {
  group: DayGroup;
  pal: Palette;
  signed: (cents: number) => string;
  expandedId: string | null;
  onToggle: (id: string) => void;
  onSplit: (tx: Tx) => void;
  onRepeat: (tx: Tx) => void;
  onReport: (tx: Tx) => void;
}) {
  return (
    <View
      className="mx-5 overflow-hidden rounded-[22px]"
      style={{ backgroundColor: pal.card, marginTop: 4 }}
    >
      {group.txs.map((tx, i) => (
        <TxRow
          key={tx.id}
          tx={tx}
          pal={pal}
          signed={signed}
          expanded={expandedId === tx.id}
          onToggle={() => onToggle(tx.id)}
          onSplit={onSplit}
          onRepeat={onRepeat}
          onReport={onReport}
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
  onSplit,
  onRepeat,
  onReport,
}: {
  tx: Tx;
  pal: Palette;
  signed: (cents: number) => string;
  expanded: boolean;
  onToggle: () => void;
  onSplit: (tx: Tx) => void;
  onRepeat: (tx: Tx) => void;
  onReport: (tx: Tx) => void;
}) {
  const { t } = useLocale();
  const income = tx.amountCents > 0;
  const tile = TILES[tx.name];
  const badgeText =
    tx.badge === "pending" ? t("money_pending") : t("money_refund");
  const badgeBg = tx.badge === "pending" ? pal.pendingBg : pal.refundBg;
  const badgeColor =
    tx.badge === "pending" ? pal.pendingText : pal.refundText;

  return (
    <>
      <GPressable
        className="flex-row items-center"
        style={{ height: 68, paddingHorizontal: 14 }}
        accessibilityLabel={`${tx.name}, ${signed(tx.amountCents)}, ${t(tx.metaKey)}, ${tx.time}${tx.badge ? `, ${badgeText}` : ""}`}
        accessibilityState={{ expanded }}
        onPress={onToggle}
      >
        {tx.person ? (
          <PersonTile pal={pal} name={tx.name} />
        ) : (
          <View
            className="items-center justify-center"
            style={{
              width: 44,
              height: 44,
              borderRadius: 14,
              backgroundColor: tile?.color ?? pal.nested,
            }}
          >
            {tile ? <tile.icon size={20} color="#FFFFFF" /> : null}
          </View>
        )}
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
            {t(tx.metaKey)} · {tx.time}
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
          {tx.badge ? (
            <View
              style={{
                marginTop: 3,
                borderRadius: 6,
                backgroundColor: badgeBg,
                paddingHorizontal: 6,
                paddingVertical: 2,
              }}
            >
              <RNText
                style={{
                  color: badgeColor,
                  fontSize: 10.5,
                  fontWeight: "700",
                  letterSpacing: 0.2,
                }}
              >
                {badgeText}
              </RNText>
            </View>
          ) : null}
        </View>
      </GPressable>
      {expanded ? (
        <TxDetail
          tx={tx}
          pal={pal}
          onSplit={() => onSplit(tx)}
          onRepeat={() => onRepeat(tx)}
          onReport={() => onReport(tx)}
        />
      ) : null}
    </>
  );
}

function PersonTile({ pal, name }: { pal: Palette; name: string }) {
  const initials = useMemo(() => {
    const parts = name.split(" ");
    return (parts[0][0] + (parts[1]?.[0] ?? "")).toUpperCase();
  }, [name]);
  return (
    <View
      className="items-center justify-center"
      style={{
        width: 44,
        height: 44,
        borderRadius: 22,
        backgroundColor: pal.personTile,
      }}
    >
      <RNText
        style={{ color: pal.strong, fontSize: 13, fontWeight: "700" }}
      >
        {initials}
      </RNText>
    </View>
  );
}

// ─── Expanded detail ────────────────────────────────────────────────────────

function TxDetail({
  tx,
  pal,
  onSplit,
  onRepeat,
  onReport,
}: {
  tx: Tx;
  pal: Palette;
  onSplit: () => void;
  onRepeat: () => void;
  onReport: () => void;
}) {
  const { t } = useLocale();
  const fmt = useFmt();
  const dateLabel = `${fmt.dayLabel(new Date(`${tx.iso}T12:00:00`))} · ${tx.time}`;

  const rows: [string, string][] = [
    [t("date"), dateLabel],
    [t("money_paid_with"), t(tx.detail.paidWithKey)],
    [t("money_reference"), tx.detail.reference],
  ];
  if (tx.detail.noteKey) rows.push([t("note"), t(tx.detail.noteKey)]);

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
          onPress={onSplit}
          accessibilityLabel={t("money_split")}
          className="flex-1 h-[40px] rounded-[14px]"
          style={{ backgroundColor: pal.nested }}
        >
          <GButtonText
            style={{ color: pal.strong, fontSize: 14, fontWeight: "600" }}
          >
            {t("money_split")}
          </GButtonText>
        </GButton>
        <GButton
          size="icon"
          onPress={onRepeat}
          accessibilityLabel={t("money_repeat")}
          className="flex-1 h-[40px] rounded-[14px]"
          style={{ backgroundColor: pal.nested }}
        >
          <GButtonText
            style={{ color: pal.strong, fontSize: 14, fontWeight: "600" }}
          >
            {t("money_repeat")}
          </GButtonText>
        </GButton>
      </View>
      <GButton
        size="sm"
        onPress={onReport}
        accessibilityLabel={t("money_report")}
        className="self-center"
      >
        <GButtonText
          style={{ color: pal.muted, fontSize: 13.5, fontWeight: "500" }}
        >
          {t("money_report")}
        </GButtonText>
      </GButton>
    </Animated.View>
  );
}
