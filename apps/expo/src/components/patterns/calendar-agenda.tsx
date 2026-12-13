/**
 * "Calendar agenda" — the gluestack pattern screen
 * (https://gluestack.io/preview/calendar-agenda) rebuilt for the Tasks tab.
 *
 * The original is a Pro pattern (code unavailable on this gluestack plan),
 * so the screen is reconstructed from the live preview: the recorded
 * structure, palettes, sample data and interaction states live in
 * `docs/stages/0007-tasks-calendar-health/log.md` (appendix A in
 * `task.md`).
 *
 * gluestack-ui v5 components where they fit
 * (`@/components/ui/gluestack`: Pressable/Button for rows, pill, FAB and
 * quick-add chips); plain RN + Reanimated where they cannot (the sliding
 * week-strip indicator, the now line, row expansion, the switch).
 *
 * No network: everything is sample data (week of Nov 16–22, 2026, "today"
 * = Tue Nov 17, "now" = 10:20 AM). Unwired actions answer with "coming
 * soon", same convention as stages 0004/0005.
 */
import {
  GButton,
  GButtonText,
  GPressable,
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
  useWindowDimensions,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import {
  BellRing,
  CalendarDays,
  CalendarPlus,
  ChevronDown,
  Hourglass,
  MapPin,
  Plus,
  Video,
  type LucideIcon,
} from "lucide-react-native";
import Animated, {
  FadeInDown,
  useSharedValue,
  withTiming,
} from "react-native-reanimated";

// ─── Palette ────────────────────────────────────────────────────────────────
// The reference screen ships its own iOS-system-style identity (stage
// decision) — not the app's primary. Hardcoded light/dark values of the
// reference's own palette (appendix A); the screen themes itself.

type Palette = ReturnType<typeof usePalette>;

function usePalette() {
  const dark = useAppScheme() === "dark";
  return {
    dark,
    pageBg: dark ? "#000000" : "#FFFFFF",
    strong: dark ? "#FAFAFA" : "#0B0B0F",
    muted: dark ? "#8E8E93" : "#6E6E76",
    faint: dark ? "#5E5E66" : "#A1A1AA",
    hairline: dark ? "#232327" : "#E8E8EB",
    chip: dark ? "#1C1C1F" : "#FFFFFF",
    chipBorder: dark ? "#232327" : "#E8E8EB",
    badge: dark ? "#1C1C1F" : "#F1F1F3",
    brand: "#2563EB",
    todayTint: dark ? "rgba(37,99,235,0.26)" : "rgba(37,99,235,0.1)",
    todayDate: dark ? "#7FA8FF" : "#2563EB",
    now: dark ? "#FF453A" : "#FF3B30",
    desc: dark ? "#D4D4D8" : "#3F3F46",
    participant: dark ? "rgba(255,255,255,0.09)" : "rgba(255,255,255,0.75)",
    directions: dark
      ? { bg: "#C4B5FD", text: "#0B0B0F" }
      : { bg: "#6D28D9", text: "#FFFFFF" },
    switchTrack: dark ? "rgba(255,255,255,0.09)" : "rgba(255,255,255,0.75)",
    addEvent: dark ? "#7FA8FF" : "#2563EB",
    emptyIcon: dark ? "#FFFFFF" : "#000000",
    avatarBg: "rgba(136,136,136,0.27)",
    shadowChip: dark
      ? "rgba(0,0,0,0.35) 0px 4px 10px 0px"
      : "rgba(0,0,0,0.08) 0px 4px 10px 0px",
  };
}

type Cat = "violet" | "blue" | "green" | "amber";

const CATS: Record<
  Cat,
  { accent: string; card: string; sub: string; deep: string }
> = {
  violet: {
    accent: "#8B5CF6",
    card: "#1C1532",
    sub: "#C4B5FD",
    deep: "#0369A1",
  },
  blue: {
    accent: "#0EA5E9",
    card: "#0A1F2C",
    sub: "#7DD3FC",
    deep: "#0369A1",
  },
  green: {
    accent: "#10B981",
    card: "#09231A",
    sub: "#6EE7B7",
    deep: "#047857",
  },
  amber: {
    accent: "#F59E0B",
    card: "#2A1D07",
    sub: "#FCD34D",
    deep: "#B45309",
  },
};
// light-theme overrides (appendix A)
const CATS_LIGHT: Record<Cat, { card: string; sub: string; deep: string }> = {
  violet: { card: "#F3EEFF", sub: "#6D28D9", deep: "#6D28D9" },
  blue: { card: "#E6F5FD", sub: "#0369A1", deep: "#0369A1" },
  green: { card: "#E4F7F0", sub: "#047857", deep: "#047857" },
  amber: { card: "#FEF4DD", sub: "#B45309", deep: "#B45309" },
};

// ─── Formatting helpers ─────────────────────────────────────────────────────

function useFmt() {
  const { locale, t } = useLocale();
  const tag = locale === "ru" ? "ru-RU" : "en-US";
  return useMemo(() => {
    const d = (iso: string) => new Date(`${iso}T12:00:00`);
    const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
    return {
      tag,
      /** week strip: "Mon" / "пн" */
      weekdayShort: (iso: string) =>
        d(iso).toLocaleDateString(tag, { weekday: "short" }).replace(".", ""),
      /** header: "November" / "Ноябрь" + year separate */
      monthLong: (iso: string) =>
        cap(d(iso).toLocaleDateString(tag, { month: "long" })),
      year: (iso: string) => String(d(iso).getFullYear()),
      /** day header title: "Wednesday" / "Среда" */
      weekdayLong: (iso: string) =>
        cap(d(iso).toLocaleDateString(tag, { weekday: "long" })),
      /** day header sub: "Tuesday, November 17" / "вторник, 17 ноября" */
      fullDate: (iso: string) => {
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
        // ru weekdays are lowercase by convention ("вторник, 17 ноября"),
        // en keeps the capital from the reference ("Tuesday, November 17").
        return `${tag === "ru-RU" ? wd : cap(wd)}, ${rest}`;
      },
      /** week strip date number */
      dayNum: (iso: string) => String(d(iso).getDate()),
      /** "4 события" / "4 events" (a11y) */
      eventCount: (n: number) => {
        const unit =
          locale === "ru"
            ? n === 1
              ? t("cal_event_1")
              : n % 10 >= 2 &&
                  n % 10 <= 4 &&
                  !(n % 100 >= 12 && n % 100 <= 14)
                ? t("cal_event_few")
                : t("cal_event_many")
            : n === 1
              ? t("cal_event_1")
              : t("cal_event_few");
        return `${n} ${unit}`;
      },
      /** "4 события · 3 ч 30 м" / "4 events · 3h 30m" */
      eventsBadge: (n: number, minutes: number) => {
        const unit =
          locale === "ru"
            ? n === 1
              ? t("cal_event_1")
              : n % 10 >= 2 &&
                  n % 10 <= 4 &&
                  !(n % 100 >= 12 && n % 100 <= 14)
                ? t("cal_event_few")
                : t("cal_event_many")
            : n === 1
              ? t("cal_event_1")
              : t("cal_event_few");
        const h = Math.floor(minutes / 60);
        const m = minutes % 60;
        const sp = locale === "ru" ? " " : "";
        const dur = m
          ? `${h}${sp}${t("cal_h")} ${m}${sp}${t("cal_m")}`
          : `${h}${sp}${t("cal_h")}`;
        return `${n} ${unit} · ${dur}`;
      },
    };
  }, [tag, locale, t]);
}

// ─── Types & sample data ────────────────────────────────────────────────────

export interface CalEvent {
  id: string;
  /** index in the week (0 = Mon … 6 = Sun) */
  day: number;
  title: string;
  /** reference-style clock time, kept in en form in both locales (stage-4 convention) */
  time: string;
  ampm: "AM" | "PM";
  /** "9:00 – 10:00 AM · 1h" */
  range: string;
  minutes: number;
  category: Cat;
  location?: string;
  videoCall?: boolean;
  attendees?: string[];
  description?: string;
  /** eyebrow "UP NEXT · IN {n}M" — first event after "now" on today */
  upNextInMin?: number;
}

interface WeekData {
  isos: string[]; // 2026-11-16 … 2026-11-22
  todayIdx: number; // 1 (Tue)
  /** the sample "now" on today, in minutes from midnight */
  nowMin: number; // 10:20 → 620
  events: CalEvent[];
}

const SAMPLE: WeekData = {
  isos: [
    "2026-11-16",
    "2026-11-17",
    "2026-11-18",
    "2026-11-19",
    "2026-11-20",
    "2026-11-21",
    "2026-11-22",
  ],
  todayIdx: 1,
  nowMin: 620,
  events: [
    // Mon
    {
      id: "mon-sync",
      day: 0,
      title: "Product sync",
      time: "10:00",
      ampm: "AM",
      range: "10:00 – 11:30 AM · 1h 30m",
      minutes: 90,
      category: "blue",
      videoCall: true,
      location: "Video call",
      attendees: ["Maya Chen", "Omar Haddad"],
    },
    {
      id: "mon-gym",
      day: 0,
      title: "Gym",
      time: "4:00",
      ampm: "PM",
      range: "4:00 – 5:00 PM · 1h",
      minutes: 60,
      category: "green",
      location: "Riverside Fitness",
    },
    // Tue (today)
    {
      id: "tue-design",
      day: 1,
      title: "Design review: checkout flow",
      time: "9:00",
      ampm: "AM",
      range: "9:00 – 10:00 AM · 1h",
      minutes: 60,
      category: "violet",
      location: "Studio, 3rd floor",
      attendees: ["Sofia Martinez", "James Carter", "Daniel Okafor"],
      description:
        "Walk through the one-page checkout. Bring the tablet layouts and the open questions on guest checkout.",
    },
    {
      id: "tue-1on1",
      day: 1,
      title: "1:1 with Daniel",
      time: "11:00",
      ampm: "AM",
      range: "11:00 – 11:30 AM · 30m",
      minutes: 30,
      category: "blue",
      videoCall: true,
      location: "Video call",
      attendees: ["Daniel Okafor"],
      upNextInMin: 40,
    },
    {
      id: "tue-lunch",
      day: 1,
      title: "Lunch with Priya",
      time: "12:30",
      ampm: "PM",
      range: "12:30 – 1:30 PM · 1h",
      minutes: 60,
      category: "green",
      location: "Olive & Thyme, Market St",
      attendees: ["Priya Nair"],
    },
    {
      id: "tue-demo",
      day: 1,
      title: "Sprint demo",
      time: "3:00",
      ampm: "PM",
      range: "3:00 – 4:00 PM · 1h",
      minutes: 60,
      category: "amber",
      videoCall: true,
      location: "Video call",
      attendees: ["Maya Chen", "Omar Haddad", "Lena Fischer", "Tom Reed"],
    },
    // Wed
    {
      id: "wed-focus",
      day: 2,
      title: "Focus time: Q1 roadmap",
      time: "10:00",
      ampm: "AM",
      range: "10:00 AM – 12:00 PM · 2h",
      minutes: 120,
      category: "violet",
      location: "Quiet room, 2nd floor",
    },
    {
      id: "wed-dentist",
      day: 2,
      title: "Dentist",
      time: "4:30",
      ampm: "PM",
      range: "4:30 – 5:15 PM · 45m",
      minutes: 45,
      category: "amber",
      location: "Bright Smile Dental, 5th Ave",
    },
    // Thu
    {
      id: "thu-onboarding",
      day: 3,
      title: "Design sync: onboarding",
      time: "11:00",
      ampm: "AM",
      range: "11:00 – 11:45 AM · 45m",
      minutes: 45,
      category: "violet",
      videoCall: true,
      location: "Video call",
      attendees: ["Maya Chen", "Lena Fischer"],
    },
    {
      id: "thu-yoga",
      day: 3,
      title: "Yoga",
      time: "6:00",
      ampm: "PM",
      range: "6:00 – 7:00 PM · 1h",
      minutes: 60,
      category: "green",
      location: "Riverside Studio",
    },
    // Fri
    {
      id: "fri-client",
      day: 4,
      title: "Client call",
      time: "10:00",
      ampm: "AM",
      range: "10:00 – 11:00 AM · 1h",
      minutes: 60,
      category: "blue",
      videoCall: true,
      location: "Video call",
      attendees: ["Ava Brooks"],
    },
    {
      id: "fri-coffee",
      day: 4,
      title: "Coffee with Noah",
      time: "3:00",
      ampm: "PM",
      range: "3:00 – 4:30 PM · 1h 30m",
      minutes: 90,
      category: "amber",
      location: "Corner Roastery",
      attendees: ["Noah Kim"],
    },
    // Sat
    {
      id: "sat-run",
      day: 5,
      title: "Morning run",
      time: "9:00",
      ampm: "AM",
      range: "9:00 – 10:00 AM · 1h",
      minutes: 60,
      category: "green",
      location: "River loop",
    },
  ],
};

// ─── Contract ───────────────────────────────────────────────────────────────

export type Data = { week: WeekData };
export type Actions = {
  onNewReminder?: () => void;
  onNewFocus?: () => void;
  onNewEvent?: () => void;
  onDirections?: (event: CalEvent) => void;
};
type Props = { data?: Data; on?: Actions };

// ─── Small pieces ───────────────────────────────────────────────────────────

function AvatarStack({
  names,
  cardBg,
  accent,
}: {
  names: string[];
  cardBg: string;
  accent: string;
}) {
  const shown = names.slice(0, 3);
  const rest = names.length - shown.length;
  const initials = (n: string) =>
    n
      .split(" ")
      .map((p) => p[0])
      .slice(0, 2)
      .join("")
      .toUpperCase();
  return (
    <View style={{ gap: 0 }}>
      {shown.map((n) => (
        <View
          key={n}
          className="items-center justify-center rounded-full"
          style={{
            width: 26,
            height: 26,
            backgroundColor: "rgba(136,136,136,0.27)",
            borderWidth: 2,
            borderColor: cardBg,
            marginLeft: shown[0] === n ? 0 : -8,
          }}
        >
          <RNText
            style={{ color: "#FFFFFF", fontSize: 9, fontWeight: "700" }}
          >
            {initials(n)}
          </RNText>
        </View>
      ))}
      {rest > 0 ? (
        <View
          className="items-center justify-center rounded-full"
          style={{
            width: 26,
            height: 26,
            backgroundColor: accent,
            borderWidth: 2,
            borderColor: cardBg,
            marginLeft: -8,
          }}
        >
          <RNText
            style={{ color: "#FFFFFF", fontSize: 10.5, fontWeight: "700" }}
          >
            {`+${rest}`}
          </RNText>
        </View>
      ) : null}
    </View>
  );
}

function Switch({
  on,
  pal,
  onToggle,
  label,
}: {
  on: boolean;
  pal: Palette;
  onToggle: () => void;
  label: string;
}) {
  return (
    <GPressable
      onPress={onToggle}
      accessibilityLabel={label}
      accessibilityState={{ checked: on }}
      className="items-center justify-center rounded-[12px]"
      style={{ width: 42, height: 42, backgroundColor: pal.switchTrack }}
    >
      <Animated.View
        className="rounded-full"
        style={{
          width: 18,
          height: 18,
          backgroundColor: "#FFFFFF",
          transform: [
            { translateX: useKnob(on) },
          ],
        }}
      />
    </GPressable>
  );
}

/** knob travel: 12 px (off, left) ↔ 12 px (on, right) */
function useKnob(on: boolean) {
  const x = useSharedValue(on ? 12 : 0);
  useEffect(() => {
    x.value = withTiming(on ? 12 : 0, { duration: 160 });
  }, [on, x]);
  return x;
}

// ─── Event card ─────────────────────────────────────────────────────────────

function EventRow({
  ev,
  pal,
  expanded,
  onToggle,
  onDirections,
}: {
  ev: CalEvent;
  pal: Palette;
  expanded: boolean;
  onToggle: () => void;
  onDirections: (ev: CalEvent) => void;
}) {
  const { t } = useLocale();
  const cat = pal.dark
    ? CATS[ev.category]
    : { accent: CATS[ev.category].accent, ...CATS_LIGHT[ev.category] };
  const [remind, setRemind] = useState(ev.id === "tue-design");
  const MetaIcon: LucideIcon = ev.videoCall ? Video : MapPin;
  const shownAttendees = ev.attendees ?? [];

  return (
    <View style={{ paddingBottom: 10 }}>
      <View
        className="flex-row overflow-hidden rounded-[16px]"
        style={{ backgroundColor: cat.card }}
      >
        <View
          style={{ width: 4, backgroundColor: cat.accent }}
          accessibilityElementsHidden
        />
        <View className="flex-1" style={{ padding: 12 }}>
          <GPressable
            onPress={onToggle}
            accessibilityLabel={`${ev.title}, ${ev.range}, ${ev.location ?? ""}`}
            accessibilityState={{ expanded }}
          >
            {ev.upNextInMin != null ? (
              <RNText
                style={{
                  color: cat.deep,
                  fontSize: 10.5,
                  fontWeight: "800",
                  letterSpacing: 0.4,
                  marginBottom: 3,
                }}
              >
                {t("cal_up_next").replace("{n}", String(ev.upNextInMin))}
              </RNText>
            ) : null}
            <View className="flex-row items-center">
              <RNText
                numberOfLines={1}
                className="flex-1"
                style={{
                  color: pal.strong,
                  fontSize: 16,
                  fontWeight: "600",
                  letterSpacing: -0.2,
                  lineHeight: 22,
                }}
              >
                {ev.title}
              </RNText>
              <ChevronDown
                size={18}
                color={cat.sub}
                style={{
                  marginLeft: 8,
                  transform: [{ rotate: expanded ? "180deg" : "0deg" }],
                }}
              />
            </View>
            <RNText
              style={{
                color: cat.sub,
                fontSize: 13,
                fontWeight: "600",
                marginTop: 2,
              }}
            >
              {ev.range}
            </RNText>
            {(ev.location || shownAttendees.length > 0) && (
              <View
                className="flex-row items-center"
                style={{ marginTop: 6, gap: 8 }}
              >
                <MetaIcon size={14} color={pal.muted} />
                <RNText
                  numberOfLines={1}
                  className="flex-1"
                  style={{ color: pal.muted, fontSize: 13 }}
                >
                  {ev.location}
                </RNText>
                {shownAttendees.length > 0 ? (
                  <AvatarStack
                    names={shownAttendees}
                    cardBg={cat.card}
                    accent={cat.accent}
                  />
                ) : null}
              </View>
            )}
          </GPressable>
          {expanded ? (
            <Animated.View
              entering={FadeInDown.duration(180)}
              className="gap-2"
              style={{ marginTop: 10 }}
            >
              {ev.description ? (
                <RNText
                  style={{
                    color: pal.desc,
                    fontSize: 14,
                    lineHeight: 20,
                  }}
                >
                  {ev.description}
                </RNText>
              ) : null}
              {shownAttendees.length > 0 ? (
                <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6 }}>
                  {shownAttendees.map((n) => (
                    <View
                      key={n}
                      className="items-center justify-center rounded-[15px]"
                      style={{
                        height: 30,
                        paddingHorizontal: 12,
                        backgroundColor: pal.participant,
                      }}
                    >
                      <RNText
                        numberOfLines={1}
                        style={{
                          color: pal.strong,
                          fontSize: 13,
                          fontWeight: "500",
                        }}
                      >
                        {n}
                      </RNText>
                    </View>
                  ))}
                </View>
              ) : null}
              <GButton
                onPress={() => onDirections(ev)}
                accessibilityLabel={t("cal_directions")}
                className="h-[42px] rounded-[12px]"
                style={{ backgroundColor: pal.directions.bg }}
              >
                <GButtonText
                  style={{
                    color: pal.directions.text,
                    fontSize: 14.5,
                    fontWeight: "700",
                  }}
                >
                  {t("cal_directions")}
                </GButtonText>
              </GButton>
              <View className="flex-row items-center justify-between">
                <RNText
                  style={{
                    color: pal.strong,
                    fontSize: 13.5,
                    fontWeight: "500",
                  }}
                >
                  {t("cal_remind")}
                </RNText>
                <Switch
                  on={remind}
                  pal={pal}
                  onToggle={() => setRemind((v) => !v)}
                  label={t("cal_remind")}
                />
              </View>
            </Animated.View>
          ) : null}
        </View>
      </View>
    </View>
  );
}

/** "Now" indicator: red pill in the time column, dot + line across. */
function NowRow({ pal, time }: { pal: Palette; time: string }) {
  return (
    <View className="relative flex-row" style={{ height: 34 }}>
      <View
        className="absolute"
        style={{
          top: 16,
          left: 46 + 11,
          right: 0,
          height: 1.5,
          backgroundColor: pal.now,
        }}
        accessibilityElementsHidden
      />
      <View
        className="items-end justify-center"
        style={{ width: 46 }}
        accessibilityElementsHidden
      >
        <View
          className="items-center justify-center rounded-[9px]"
          style={{ height: 18, paddingHorizontal: 6, backgroundColor: pal.now }}
        >
          <RNText style={{ color: "#FFFFFF", fontSize: 11, fontWeight: "700" }}>
            {time}
          </RNText>
        </View>
      </View>
      <View
        className="justify-center"
        style={{ width: 22 }}
        accessibilityElementsHidden
      >
        <View
          className="rounded-full"
          style={{ width: 9, height: 9, backgroundColor: pal.now }}
        />
      </View>
      <View style={{ flex: 1 }} />
    </View>
  );
}

// ─── Empty day ──────────────────────────────────────────────────────────────

function EmptyDay({
  pal,
  onAdd,
}: {
  pal: Palette;
  onAdd: () => void;
}) {
  const { t } = useLocale();
  return (
    <View
      className="items-center"
      style={{ padding: "56px 40px 0px" }}
      accessibilityLabel={t("cal_empty_title")}
    >
      <View
        className="items-center justify-center rounded-[22px]"
        style={{
          width: 64,
          height: 64,
          backgroundColor: "rgba(37,99,235,0.26)",
        }}
      >
        <CalendarDays size={28} color={pal.emptyIcon} strokeWidth={1.8} />
      </View>
      <RNText
        style={{
          color: pal.strong,
          fontSize: 18,
          fontWeight: "700",
          marginTop: 18,
        }}
      >
        {t("cal_empty_title")}
      </RNText>
      <RNText
        style={{
          color: pal.muted,
          fontSize: 14.5,
          lineHeight: 21,
          marginTop: 6,
          textAlign: "center",
        }}
      >
        {t("cal_empty_sub")}
      </RNText>
      <GPressable
        onPress={onAdd}
        accessibilityLabel={t("cal_add_event")}
        className="flex-row items-center justify-center"
        style={{ marginTop: 16, height: 40, gap: 6 }}
      >
        <Plus size={16} color={pal.addEvent} strokeWidth={2.4} />
        <RNText
          style={{
            color: pal.addEvent,
            fontSize: 14.5,
            fontWeight: "700",
          }}
        >
          {t("cal_add_event")}
        </RNText>
      </GPressable>
    </View>
  );
}

// ─── Quick-add menu ─────────────────────────────────────────────────────────

const QA_ITEMS: { key: string; icon: LucideIcon }[] = [
  { key: "cal_qa_reminder", icon: BellRing },
  { key: "cal_qa_focus", icon: Hourglass },
  { key: "cal_qa_event", icon: CalendarPlus },
];

function QuickAddMenu({
  pal,
  onPick,
}: {
  pal: Palette;
  onPick: (key: string) => void;
}) {
  const { t } = useLocale();
  return (
    <Animated.View
      entering={FadeInDown.duration(160)}
      exiting={FadeInDown.duration(120)}
      className="items-end"
      style={{ gap: 14 }}
    >
      {QA_ITEMS.map(({ key, icon: Icon }) => (
        <GPressable
          key={key}
          onPress={() => onPick(key)}
          accessibilityLabel={t(key)}
          className="flex-row items-center"
          style={{ height: 46, gap: 12 }}
        >
          <RNText
            style={{
              color: pal.strong,
              fontSize: 15.5,
              fontWeight: "600",
            }}
          >
            {t(key)}
          </RNText>
          <View
            className="items-center justify-center rounded-full"
            style={{
              width: 46,
              height: 46,
              backgroundColor: pal.chip,
              borderWidth: 1,
              borderColor: pal.chipBorder,
              shadowColor: "#000",
              shadowOpacity: pal.dark ? 0.35 : 0.08,
              shadowRadius: 10,
              shadowOffset: { width: 0, height: 4 },
              elevation: 4,
            }}
          >
            <Icon
              size={20}
              color={pal.dark ? "#FFFFFF" : "#0B0B0F"}
              strokeWidth={2.1}
            />
          </View>
        </GPressable>
      ))}
    </Animated.View>
  );
}

// ─── Screen ─────────────────────────────────────────────────────────────────

export default function CalendarAgendaPattern({
  data,
  on = {},
}: Props) {
  const week = data?.week ?? SAMPLE;
  const pal = usePalette();
  const { t } = useLocale();
  const fmt = useFmt();
  const insets = useSafeAreaInsets();
  const { width: W } = useWindowDimensions();

  const [selIdx, setSelIdx] = useState(week.todayIdx);
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [menuOpen, setMenuOpen] = useState(false);

  const stripPad = 12;
  const cellW = (W - stripPad * 2) / 7;
  const selRef = useRef(selIdx);
  const indicatorX = useSharedValue(Math.round(selIdx * cellW));
  useEffect(() => {
    if (selRef.current !== selIdx) {
      selRef.current = selIdx;
      indicatorX.value = withTiming(
        Math.round(selIdx * cellW),
        { duration: 220 },
      );
    }
  }, [selIdx, cellW, indicatorX]);

  const selectDay = useCallback((i: number) => {
    setSelIdx(i);
    setExpandedId(null);
    setMenuOpen(false);
  }, []);

  const dayEvents = useMemo(
    () => week.events.filter((e) => e.day === selIdx),
    [week.events, selIdx],
  );
  const dayMinutes = dayEvents.reduce((s, e) => s + e.minutes, 0);
  const isToday = selIdx === week.todayIdx;

  // "now" row goes between the last event that has already started and the
  // first one that hasn't (sample now = 10:20 on today).
  const nowAfterIdx = useMemo(() => {
    if (!isToday) return -1;
    const startMin = (e: CalEvent) => {
      const [h, m] = e.time.split(":").map(Number);
      const base = h % 12;
      return (e.ampm === "PM" ? base + 12 : base) * 60 + m;
    };
    let idx = -1;
    dayEvents.forEach((e, i) => {
      if (startMin(e) <= week.nowMin) idx = i;
    });
    return idx;
  }, [isToday, dayEvents, week.nowMin]);

  // The sample "now" as a 12-hour clock string for the pill ("10:20").
  const nowLabel = useMemo(() => {
    const h = Math.floor(week.nowMin / 60);
    const m = week.nowMin % 60;
    return `${((h + 11) % 12) + 1}:${String(m).padStart(2, "0")}`;
  }, [week.nowMin]);

  const soon = useCallback(
    () => Alert.alert(t("app_name"), t("coming_soon")),
    [t],
  );
  const onDirections = useCallback(
    (ev: CalEvent) => {
      if (on.onDirections) on.onDirections(ev);
      else soon();
    },
    [on, soon],
  );
  const onPick = useCallback(
    (key: string) => {
      setMenuOpen(false);
      const handler =
        key === "cal_qa_reminder"
          ? on.onNewReminder
          : key === "cal_qa_focus"
            ? on.onNewFocus
            : on.onNewEvent;
      if (handler) handler();
      else soon();
    },
    [on, soon],
  );

  const dots = (dayIdx: number) =>
    week.events
      .filter((e) => e.day === dayIdx)
      .slice(0, 3)
      .map((e) => CATS[e.category].accent);

  return (
    <View className="flex-1" style={{ backgroundColor: pal.pageBg }}>
      <View style={{ paddingTop: insets.top + 20 }}>
        {/* header */}
        <View className="flex-row items-center justify-between px-5">
          <View className="flex-row items-baseline" style={{ gap: 7 }}>
            <RNText
              style={{
                color: pal.strong,
                fontSize: 28,
                fontWeight: "800",
                letterSpacing: -0.9,
              }}
            >
              {fmt.monthLong(week.isos[0])}
            </RNText>
            <RNText
              style={{
                color: pal.faint,
                fontSize: 28,
                fontWeight: "400",
                letterSpacing: -0.9,
              }}
            >
              {fmt.year(week.isos[0])}
            </RNText>
          </View>
          <View className="flex-row items-center" style={{ gap: 10 }}>
            <GButton
              onPress={() => selectDay(week.todayIdx)}
              accessibilityLabel={t("cal_today")}
              className="h-[34px] rounded-full px-3.5"
              style={{ borderWidth: 1, borderColor: pal.hairline }}
            >
              <GButtonText
                style={{
                  color: pal.strong,
                  fontSize: 14,
                  fontWeight: "600",
                }}
              >
                {t("cal_today")}
              </GButtonText>
            </GButton>
            <GPressable
              onPress={soon}
              accessibilityLabel="Maya Chen"
              className="items-center justify-center rounded-full"
              style={{ width: 34, height: 34, backgroundColor: pal.avatarBg }}
            >
              <RNText
                style={{ color: "#FFFFFF", fontSize: 11, fontWeight: "700" }}
              >
                MC
              </RNText>
            </GPressable>
          </View>
        </View>

        {/* week strip */}
        <View
          className="relative flex-row"
          style={{ marginTop: 6, height: 74, paddingHorizontal: stripPad }}
        >
          <Animated.View
            className="absolute top-0 h-full rounded-[18px]"
            style={{
              width: 46,
              left: stripPad + 3,
              transform: [{ translateX: indicatorX }],
              backgroundColor: pal.brand,
              borderTopWidth: 1,
              borderTopColor: "rgba(255,255,255,0.3)",
              shadowColor: "#2563EB",
              shadowOpacity: 0.4,
              shadowRadius: 12,
              shadowOffset: { width: 0, height: 6 },
              elevation: 6,
            }}
            accessibilityElementsHidden
          />
          {week.isos.map((iso, i) => {
            const isTodayCell = i === week.todayIdx;
            const selected = i === selIdx;
            const dateColor = selected
              ? "#FFFFFF"
              : isTodayCell
                ? pal.todayDate
                : pal.strong;
            return (
              <GPressable
                key={iso}
                onPress={() => selectDay(i)}
                accessibilityLabel={`${fmt.fullDate(iso)}, ${fmt.eventCount(week.events.filter((e) => e.day === i).length)}${i === week.todayIdx ? `, ${t("cal_today")}` : ""}`}
                accessibilityState={{ selected }}
                className="flex-1 items-center justify-center"
              >
                {isTodayCell && !selected ? (
                  <View
                    className="absolute top-0 h-full rounded-[18px] border"
                    style={{
                      width: 46,
                      left: "50%",
                      transform: [{ translateX: "-50%" }],
                      backgroundColor: pal.todayTint,
                      borderColor: pal.todayTint,
                    }}
                    accessibilityElementsHidden
                  />
                ) : null}
                <RNText
                  style={{
                    color: isTodayCell
                      ? "rgba(255,255,255,0.8)"
                      : pal.muted,
                    fontSize: 12,
                    fontWeight: "600",
                    letterSpacing: 0.2,
                  }}
                >
                  {fmt.weekdayShort(iso)}
                </RNText>
                <RNText
                  style={{
                    color: dateColor,
                    fontSize: 19,
                    fontWeight: "700",
                    marginTop: 3,
                  }}
                >
                  {fmt.dayNum(iso)}
                </RNText>
                <View
                  className="flex-row"
                  style={{ marginTop: 6, gap: 3, height: 5 }}
                  accessibilityElementsHidden
                >
                  {dots(i).map((c, j) => (
                    <View
                      key={j}
                      className="rounded-full"
                      style={{ width: 5, height: 5, backgroundColor: c }}
                    />
                  ))}
                </View>
              </GPressable>
            );
          })}
        </View>
      </View>

      {/* divider */}
      <View
        style={{
          height: 1,
          backgroundColor: pal.hairline,
          marginTop: 10,
        }}
        accessibilityElementsHidden
      />

      {/* day header */}
      <View
        className="flex-row items-center justify-between px-5"
        style={{ paddingTop: 8, paddingBottom: 12 }}
      >
        <View>
          <RNText
            style={{
              color: pal.strong,
              fontSize: 20,
              fontWeight: "700",
              letterSpacing: -0.4,
            }}
          >
            {isToday ? t("cal_today") : fmt.weekdayLong(week.isos[selIdx])}
          </RNText>
          <RNText
            style={{
              color: pal.muted,
              fontSize: 13.5,
              marginTop: 1,
            }}
          >
            {fmt.fullDate(week.isos[selIdx])}
          </RNText>
        </View>
        {dayEvents.length > 0 ? (
          <View
            className="items-center justify-center rounded-[14px]"
            style={{
              height: 28,
              paddingHorizontal: 11,
              backgroundColor: pal.badge,
            }}
          >
            <RNText
              style={{
                color: pal.muted,
                fontSize: 12.5,
                fontWeight: "600",
              }}
            >
              {fmt.eventsBadge(dayEvents.length, dayMinutes)}
            </RNText>
          </View>
        ) : null}
      </View>

      {/* agenda */}
      <ScrollView
        className="flex-1"
        showsVerticalScrollIndicator={false}
        contentContainerStyle={{
          paddingLeft: 10,
          paddingRight: 16,
          paddingBottom: insets.bottom + 96,
        }}
      >
        {dayEvents.length === 0 ? (
          <EmptyDay pal={pal} onAdd={soon} />
        ) : (
          dayEvents.map((ev, i) => (
            <React.Fragment key={ev.id}>
              <View className="flex-row">
                <View
                  style={{ width: 46, paddingTop: 14, alignItems: "flex-end" }}
                  accessibilityElementsHidden
                >
                  <RNText
                    style={{
                      color: pal.strong,
                      fontSize: 13,
                      fontWeight: "600",
                      lineHeight: 18,
                    }}
                  >
                    {ev.time}
                  </RNText>
                  <RNText
                    style={{
                      color: pal.faint,
                      fontSize: 10.5,
                      fontWeight: "700",
                      letterSpacing: 0.4,
                    }}
                  >
                    {ev.ampm}
                  </RNText>
                </View>
                <View className="relative" style={{ width: 22 }}>
                  <View
                    className="absolute"
                    style={{
                      left: 10.25,
                      top: 0,
                      bottom: 0,
                      width: 1.5,
                      backgroundColor: pal.hairline,
                    }}
                    accessibilityElementsHidden
                  />
                  <View
                    className="rounded-full"
                    style={{
                      width: 12,
                      height: 12,
                      marginTop: 17,
                      backgroundColor: CATS[ev.category].accent,
                    }}
                    accessibilityElementsHidden
                  />
                </View>
                <View className="flex-1">
                  <EventRow
                    ev={ev}
                    pal={pal}
                    expanded={expandedId === ev.id}
                    onToggle={() =>
                      setExpandedId((cur) => (cur === ev.id ? null : ev.id))
                    }
                    onDirections={onDirections}
                  />
                </View>
              </View>
              {i === nowAfterIdx ? <NowRow pal={pal} time={nowLabel} /> : null}
            </React.Fragment>
          ))
        )}
      </ScrollView>

      {/* quick-add menu + FAB */}
      <View
        className="absolute items-end"
        style={{
          right: 20,
          bottom: insets.bottom + 24 + 56 + 16,
        }}
        pointerEvents="box-none"
      >
        {menuOpen ? (
          <QuickAddMenu pal={pal} onPick={onPick} />
        ) : null}
      </View>
      <GButton
        onPress={() => setMenuOpen((v) => !v)}
        accessibilityLabel={menuOpen ? "Close quick add" : t("cal_qa_event")}
        accessibilityState={{ expanded: menuOpen }}
        className="absolute items-center justify-center rounded-full"
        style={{
          right: 20,
          bottom: insets.bottom + 24,
          width: 56,
          height: 56,
          backgroundColor: pal.brand,
          borderTopWidth: 1,
          borderTopColor: "rgba(255,255,255,0.3)",
          shadowColor: "#2563EB",
          shadowOpacity: 0.45,
          shadowRadius: 16,
          shadowOffset: { width: 0, height: 8 },
          elevation: 8,
        }}
      >
        <Plus
          size={26}
          color="#FFFFFF"
          strokeWidth={2.4}
          style={{ transform: [{ rotate: menuOpen ? "45deg" : "0deg" }] }}
        />
      </GButton>
    </View>
  );
}


