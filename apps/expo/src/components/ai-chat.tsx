import type { ParsedAction } from "@mentat/ai";
import type { ReactNode } from "react";
import { useEffect, useRef, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text as RNText,
  TextInput,
  View,
  type ScrollViewInstance,
} from "react-native";
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  type SharedValue,
} from "react-native-reanimated";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import Svg, {
  Circle,
  Defs,
  LinearGradient,
  RadialGradient,
  Stop,
} from "react-native-svg";
import {
  CheckSquare,
  ChevronLeft,
  HeartPulse,
  Mic,
  Pill,
  Square,
  Utensils,
  Wallet,
  type LucideIcon,
} from "lucide-react-native";
import { resolveVitalTarget, today } from "@/data/actions";
import { closeChat, confirmVoiceActions, stopVoice } from "@/lib/voice-engine";
import { useLocale } from "@/i18n";
import { useAppScheme } from "@/store/theme";
import { useVoice } from "@/store/voice";

/**
 * AI chat screen (stage 0010 pt.4) — a port of the gluestack "ai-chat"
 * pattern, restored from the pattern's preview bundle (the original
 * component's palette, metrics and animations are kept 1:1 where they
 * apply). Instead of the pattern's demo conversation it renders the live
 * voice session of the "Подтверждать действия" flow:
 *
 *   user bubble     — «Говорите…» while recording (stage 0016 pt.2: the
 *                     cloud ASR is non-streaming, so there are no live
 *                     partials — the final text appears at once), final
 *                     text afterwards (the recognized phrase);
 *   assistant reply — a confirmation of the command: intro line (word
 *                     by word, like the pattern's streamed answers), a
 *                     read-only card of the parsed actions, the real
 *                     parse duration ("Разбор занял N с" — the pattern's
 *                     "Thought for 4s" analogue) and Confirm / Cancel.
 *
 * Demo-only pieces of the pattern are intentionally not ported: the
 * running-plan card's progress bar, the JavaScript code block, the
 * follow-up suggestion chips, the attach/more buttons and the
 * copy/like/regenerate action row (replaced by Confirm / Cancel).
 */

const ACCENT = "#1064FF"; // the pattern's brand accent (source value)
const ON_ACCENT = "#FFFFFF";
const STATUS_BUSY = "#F59E0B"; // amber status dot while listening/thinking
const STATUS_IDLE = "#22C55E"; // green status dot when ready
const STOP_RED = "#DC2626"; // same red as the tab-bar mic button
/** Source press-down spring (damping / stiffness / mass). */
const SPRING = { damping: 15, stiffness: 220, mass: 0.6 };

/**
 * The pattern's theme() palette, both schemes (source values). The
 * effective scheme comes from the app's theme system (useAppScheme), not
 * the raw OS setting, so in-app light/dark switching is respected.
 */
function chatPalette(dark: boolean) {
  return {
    dark,
    bg: dark ? "#000000" : "#F7F7F8",
    fg: dark ? "#FAFAFA" : "#0A0A0A",
    muted: dark ? "#8E8E93" : "#6E6E76",
    faint: dark ? "#55555B" : "#A1A1AA",
    card: dark ? "#111113" : "#FFFFFF",
    line: dark ? "#232327" : "#E8E8EB",
    bubble: dark ? "#26262A" : "#0A0A0A",
    chip: dark ? "#1C1C1F" : "#F1F1F3",
    header: dark ? "rgba(0,0,0,0.95)" : "rgba(247,247,248,0.96)",
  };
}

/** Sub-component theme (the pattern calls its theme() per component). */
function useChatTheme() {
  const dark = useAppScheme() === "dark";
  return chatPalette(dark);
}

/**
 * The assistant's "orb" avatar (source 1:1): a circle with a blue →
 * cyan → green linear gradient plus a radial white gloss overlay;
 * rotates once every 9 s and pulses while busy.
 */
function Orb({ size, busy }: { size: number; busy: boolean }) {
  const spin = useSharedValue(0);
  const pulse = useSharedValue(1);
  useEffect(() => {
    spin.value = withRepeat(
      withTiming(360, { duration: 9000, easing: Easing.linear }),
      -1,
    );
  }, [spin]);
  useEffect(() => {
    pulse.value = busy
      ? withRepeat(
          withSequence(
            withTiming(1.08, { duration: 600 }),
            withTiming(1, { duration: 600 }),
          ),
          -1,
        )
      : withTiming(1);
  }, [busy, pulse]);
  const spinStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${spin.value}deg` }],
  }));
  const pulseStyle = useAnimatedStyle(() => ({
    transform: [{ scale: pulse.value }],
  }));
  return (
    <Animated.View style={[{ width: size, height: size }, pulseStyle]}>
      <Animated.View
        style={[{ position: "absolute", width: size, height: size }, spinStyle]}
      >
        <Svg width={size} height={size}>
          <Defs>
            <LinearGradient id="orb-base" x1="0" y1="0" x2="1" y2="1">
              <Stop offset="0" stopColor="#3B82F6" />
              <Stop offset="0.55" stopColor="#06B6D4" />
              <Stop offset="1" stopColor="#34D399" />
            </LinearGradient>
          </Defs>
          <Circle cx={size / 2} cy={size / 2} r={size / 2} fill="url(#orb-base)" />
        </Svg>
      </Animated.View>
      <Svg width={size} height={size} style={{ position: "absolute" }}>
        <Defs>
          <RadialGradient id="orb-gloss" cx="35%" cy="28%" r="60%">
            <Stop offset="0" stopColor="#FFFFFF" stopOpacity={0.85} />
            <Stop offset="0.45" stopColor="#FFFFFF" stopOpacity={0.12} />
            <Stop offset="1" stopColor="#FFFFFF" stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Circle cx={size / 2} cy={size / 2} r={size / 2} fill="url(#orb-gloss)" />
      </Svg>
    </Animated.View>
  );
}

/**
 * The pattern's press wrapper: scales the content down with a spring
 * while pressed (source behaviour, `to` default 0.9). The shared value
 * is written here and read in <ScaledContent/> (a separate component) —
 * the react-hooks/immutability rule rejects mutating a shared value that
 * is captured in a `useAnimatedStyle` closure of the same component.
 */
function ScaledContent({
  scale,
  children,
}: {
  scale: SharedValue<number>;
  children: ReactNode;
}) {
  const style = useAnimatedStyle(() => ({
    transform: [{ scale: scale.value }],
  }));
  return <Animated.View style={style}>{children}</Animated.View>;
}

function PressScale({
  children,
  label,
  onPress,
  to = 0.9,
}: {
  children: ReactNode;
  label: string;
  onPress?: () => void;
  to?: number;
}) {
  const scale = useSharedValue(1);
  return (
    <Pressable
      role="button"
      accessibilityLabel={label}
      onPress={onPress}
      hitSlop={6}
      onPressIn={() => (scale.value = withSpring(to, SPRING))}
      onPressOut={() => (scale.value = withSpring(1, SPRING))}
    >
      <ScaledContent scale={scale}>{children}</ScaledContent>
    </Pressable>
  );
}

/** The pattern's blinking caret (8×17 rounded block) behind live text. */
function Caret({ color }: { color: string }) {
  const opacity = useSharedValue(1);
  useEffect(() => {
    opacity.value = withRepeat(
      withSequence(
        withTiming(0.15, { duration: 420 }),
        withTiming(1, { duration: 420 }),
      ),
      -1,
    );
  }, [opacity]);
  const style = useAnimatedStyle(() => ({ opacity: opacity.value }));
  return (
    <Animated.View
      style={[
        {
          width: 8,
          height: 17,
          borderRadius: 2,
          marginLeft: 3,
          transform: [{ translateY: 3 }],
          backgroundColor: color,
        },
        style,
      ]}
    />
  );
}

/** One bouncing dot of the "typing" indicator (source 1:1). */
function Dot({ delay, color }: { delay: number; color: string }) {
  const y = useSharedValue(0);
  useEffect(() => {
    y.value = withDelay(
      delay,
      withRepeat(
        withSequence(
          withTiming(-5, { duration: 260 }),
          withTiming(0, { duration: 260 }),
        ),
        -1,
      ),
    );
  }, [delay, y]);
  const style = useAnimatedStyle(() => ({ transform: [{ translateY: y.value }] }));
  return (
    <Animated.View
      style={[
        { width: 7, height: 7, borderRadius: 4, backgroundColor: color },
        style,
      ]}
    />
  );
}

/** The pattern's three bouncing dots, shown while the LLM works. */
function TypingDots({ color }: { color: string }) {
  return (
    <View style={{ flexDirection: "row", gap: 5, paddingVertical: 8 }}>
      {[0, 1, 2].map((i) => (
        <Dot key={i} delay={140 * i} color={color} />
      ))}
    </View>
  );
}

/**
 * Word-by-word reveal (source typewriter, 38 ms per word) used for the
 * assistant's intro line. The count only ever grows — the component
 * carrying it remounts for every session, so no reset is needed.
 */
function useTypewriter(text: string, intervalMs = 38) {
  const words = text.split(" ");
  const [count, setCount] = useState(0);
  useEffect(() => {
    const id = setInterval(
      () => setCount((c) => (c >= words.length ? c : c + 1)),
      intervalMs,
    );
    return () => clearInterval(id);
  }, [words.length, intervalMs]);
  return { shown: words.slice(0, count).join(" "), done: count >= words.length };
}

/**
 * The user's speech bubble (source 1:1): right-aligned, max width 84 %,
 * rounded 22 with a 6 px bottom-right corner, white 16 px text. While
 * listening it carries the live partials with a blinking caret.
 */
function UserBubble({ text, liveCaret }: { text: string; liveCaret: boolean }) {
  const theme = useChatTheme();
  return (
    <Animated.View
      entering={FadeInDown.duration(380).easing(Easing.out(Easing.cubic))}
      style={{
        alignSelf: "flex-end",
        maxWidth: "84%",
        borderRadius: 22,
        borderBottomRightRadius: 6,
        paddingHorizontal: 16,
        paddingVertical: 11,
        backgroundColor: theme.bubble,
      }}
    >
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end" }}>
        <RNText style={{ color: "#FFFFFF", fontSize: 16, lineHeight: 23 }}>{text}</RNText>
        {liveCaret && <Caret color="#FFFFFF" />}
      </View>
    </Animated.View>
  );
}

const TYPE_META: Record<ParsedAction["type"], { key: string; Icon: LucideIcon }> = {
  food: { key: "chat_action_food", Icon: Utensils },
  task: { key: "chat_action_task", Icon: CheckSquare },
  money: { key: "chat_action_money", Icon: Wallet },
  health: { key: "chat_action_health", Icon: HeartPulse },
  stock: { key: "chat_action_stock", Icon: Pill },
};

/** One detail line per action type (read-only card). */
function actionDetail(action: ParsedAction, t: (key: string) => string): string {
  if (action.type === "health") {
    // Stage 0016: value + unit, then the slot the vital will be saved
    // into (explicit from the phrase, or the time-of-day default).
    const parts: string[] = [];
    if (action.kind === "bp") {
      parts.push(`${action.systolic ?? "—"}/${action.diastolic ?? "—"} ${t("health_mmhg")}`);
    } else if (action.kind === "pulse") {
      parts.push(`${action.bpm ?? "—"} ${t("health_bpm")}`);
    } else {
      parts.push(`${action.weightKg ?? "—"} ${t("health_kg")}`);
    }
    const target = resolveVitalTarget(action.slot);
    parts.push(t(target.slot === "morning" ? "med_morning" : "health_bedtime"));
    // Pre-06:00 the default target is YESTERDAY's bedtime row — show the
    // date so the user sees which day the value will land on.
    if (target.date !== today()) parts.push(target.date);
    return parts.join(" · ");
  }
  if (action.type === "stock") {
    // Stage 0016 round 2: the supply operation + the number (the med
    // name is the card title row above).
    return action.op === "add"
      ? t("stock_op_add").replace("{n}", String(action.amount))
      : t("stock_op_set").replace("{n}", String(action.amount));
  }
  if (action.type === "food") {
    const parts = [`${action.kcal} ${t("kcal")}`];
    if (action.grams != null) parts.push(`${action.grams} ${t("grams")}`);
    parts.push(
      `${t("protein")} ${action.protein}`,
      `${t("fat")} ${action.fat}`,
      `${t("carbs")} ${action.carbs}`,
    );
    return parts.join(" · ");
  }
  if (action.type === "money") {
    const parts = [String(action.amountCents / 100)];
    // stage 0014: show the LLM's category so the user can check it before
    // confirming the action
    if (action.category) parts.push(t(`money_cat_${action.category}`));
    if (action.date) parts.push(action.date);
    return parts.join(" · ");
  }
  return [action.note ?? "", action.date ?? ""].filter(Boolean).join(" · ");
}

/** Russian/English plural for the card's count subtitle. */
function actionsCountLabel(n: number, locale: "ru" | "en"): string {
  if (locale === "en") return n === 1 ? "1 action" : `${n} actions`;
  const m10 = n % 10;
  const m100 = n % 100;
  const word =
    m10 === 1 && m100 !== 11
      ? "действие"
      : m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)
        ? "действия"
        : "действий";
  return `${n} ${word}`;
}

/**
 * The pattern's rich card (the "Your week" block) adapted to parsed
 * actions: same container (radius 20, 1 px border, card background),
 * same row geometry (left label column, body with title + detail line,
 * 26 px round element on the right, 1 px separators).
 */
function ActionsCard({ actions }: { actions: ParsedAction[] }) {
  const { t, locale } = useLocale();
  const theme = useChatTheme();
  return (
    <Animated.View
      entering={FadeInDown.duration(420)}
      style={{
        borderRadius: 20,
        borderWidth: 1,
        borderColor: theme.line,
        backgroundColor: theme.card,
        paddingHorizontal: 16,
        paddingTop: 14,
        paddingBottom: 4,
      }}
    >
      <View
        style={{
          flexDirection: "row",
          justifyContent: "space-between",
          alignItems: "baseline",
        }}
      >
        <RNText style={{ fontSize: 16, fontWeight: "700", color: theme.fg }}>
          {t("chat_actions_title")}
        </RNText>
        <RNText style={{ fontSize: 13, color: theme.muted }}>
          {actionsCountLabel(actions.length, locale)}
        </RNText>
      </View>
      {actions.map((action, i) => {
        const meta = TYPE_META[action.type];
        const Icon = meta.Icon;
        const detail = actionDetail(action, t);
        const last = i === actions.length - 1;
        return (
          <View
            key={`${action.type}-${i}`}
            style={{
              flexDirection: "row",
              alignItems: "center",
              gap: 12,
              paddingVertical: 13,
              borderBottomWidth: last ? 0 : 1,
              borderBottomColor: theme.line,
            }}
          >
            <View style={{ width: 46, alignItems: "center" }}>
              <RNText style={{ fontSize: 11, fontWeight: "600", color: theme.muted }}>
                {t(meta.key)}
              </RNText>
            </View>
            <View style={{ flex: 1 }}>
              <RNText style={{ fontSize: 15, fontWeight: "600", color: theme.fg }}>
                {action.title}
              </RNText>
              {detail ? (
                <RNText style={{ fontSize: 13, marginTop: 2, color: theme.muted }}>
                  {detail}
                </RNText>
              ) : null}
            </View>
            <View
              style={{
                width: 26,
                height: 26,
                borderRadius: 13,
                backgroundColor: theme.chip,
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              <Icon size={15} color={theme.muted} />
            </View>
          </View>
        );
      })}
    </Animated.View>
  );
}

/** "Разбор занял N с" — the pattern's "Thought for 4s" line. */
function ParseTimeLine({ ms }: { ms: number }) {
  const { t, locale } = useLocale();
  const theme = useChatTheme();
  const seconds = Math.max(1, Math.round(ms / 1000));
  return (
    <RNText style={{ fontSize: 14, fontWeight: "500", color: theme.muted }}>
      {t("chat_parse_time")} {seconds} {locale === "ru" ? "с" : "s"}
    </RNText>
  );
}

/** Confirm / Cancel pills, placed where the pattern shows its action row. */
function ConfirmRow({
  onConfirm,
  onCancel,
}: {
  onConfirm: () => void;
  onCancel: () => void;
}) {
  const { t } = useLocale();
  const theme = useChatTheme();
  return (
    <Animated.View
      entering={FadeIn.delay(240).duration(300)}
      style={{ flexDirection: "row", gap: 12, paddingTop: 2 }}
    >
      <PressScale label={t("ai_confirm")} onPress={onConfirm} to={0.95}>
        <View
          style={{
            borderRadius: 999,
            backgroundColor: ACCENT,
            paddingHorizontal: 20,
            paddingVertical: 11,
          }}
        >
          <RNText style={{ fontSize: 14, fontWeight: "600", color: ON_ACCENT }}>
            {t("ai_confirm")}
          </RNText>
        </View>
      </PressScale>
      <PressScale label={t("cancel")} onPress={onCancel} to={0.95}>
        <View
          style={{
            borderRadius: 999,
            borderWidth: 1,
            borderColor: theme.line,
            backgroundColor: theme.card,
            paddingHorizontal: 20,
            paddingVertical: 11,
          }}
        >
          <RNText style={{ fontSize: 14, fontWeight: "500", color: theme.fg }}>
            {t("cancel")}
          </RNText>
        </View>
      </PressScale>
    </Animated.View>
  );
}

/**
 * The pattern's composer (source metrics 1:1). The text field is kept
 * but inactive in v1 (a typed-phrase / multi-turn chat is a follow-up
 * task); the round button on the right is the stop control while
 * recording (red, like the tab-bar mic) and an inert mic otherwise.
 */
function Composer({ listening, onStop }: { listening: boolean; onStop: () => void }) {
  const { t } = useLocale();
  const theme = useChatTheme();
  return (
    <Animated.View
      entering={FadeInDown.duration(380)}
      style={{
        marginHorizontal: 12,
        flexDirection: "row",
        alignItems: "center",
        gap: 8,
        borderRadius: 26,
        borderWidth: 1,
        padding: 6,
        backgroundColor: theme.card,
        borderColor: theme.line,
        shadowColor: "#000",
        shadowOpacity: theme.dark ? 0 : 0.06,
        shadowRadius: 12,
        shadowOffset: { width: 0, height: 4 },
      }}
    >
      <TextInput
        style={{
          flex: 1,
          fontSize: 16,
          lineHeight: 22,
          minHeight: 38,
          paddingTop: 8,
          paddingBottom: 8,
          paddingHorizontal: 2,
          color: theme.fg,
          textAlignVertical: "center",
        }}
        placeholder={t("chat_composer_placeholder")}
        placeholderTextColor={theme.faint}
        editable={false}
      />
      {listening ? (
        <PressScale label={t("stop")} onPress={onStop} to={0.92}>
          <View
            style={{
              width: 38,
              height: 38,
              borderRadius: 19,
              backgroundColor: STOP_RED,
              alignItems: "center",
              justifyContent: "center",
            }}
          >
            <Square size={15} color="#FFFFFF" fill="#FFFFFF" />
          </View>
        </PressScale>
      ) : (
        <View
          style={{
            width: 38,
            height: 38,
            borderRadius: 19,
            alignItems: "center",
            justifyContent: "center",
          }}
        >
          <Mic size={20} color={theme.muted} />
        </View>
      )}
    </Animated.View>
  );
}

/**
 * The pattern's floating header (source 1:1): back button, 32 px orb,
 * name + status line (green dot "ready" / amber dot while the session
 * works). Absolute over the safe-area top inset.
 */
function ChatHeader({
  busy,
  statusText,
  onBack,
}: {
  busy: boolean;
  statusText: string;
  onBack: () => void;
}) {
  const insets = useSafeAreaInsets();
  const theme = useChatTheme();
  return (
    <View
      style={{
        position: "absolute",
        top: 0,
        left: 0,
        right: 0,
        paddingTop: insets.top,
        backgroundColor: theme.header,
        borderBottomWidth: 1,
        borderBottomColor: theme.line,
      }}
      pointerEvents="box-none"
    >
      <View style={{ height: 56, flexDirection: "row", alignItems: "center", paddingHorizontal: 10 }}>
        <PressScale label="Back" onPress={onBack}>
          <View style={{ width: 40, height: 40, alignItems: "center", justifyContent: "center" }}>
            <ChevronLeft size={24} color={theme.fg} />
          </View>
        </PressScale>
        <View style={{ flex: 1, flexDirection: "row", alignItems: "center", gap: 10, marginLeft: 2 }}>
          <Orb size={32} busy={busy} />
          <View>
            <RNText style={{ fontSize: 16, fontWeight: "700", color: theme.fg }}>Mentat</RNText>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
              <View
                style={{
                  width: 6,
                  height: 6,
                  borderRadius: 3,
                  backgroundColor: busy ? STATUS_BUSY : STATUS_IDLE,
                }}
              />
              <RNText style={{ fontSize: 12, color: theme.muted }}>{statusText}</RNText>
            </View>
          </View>
        </View>
      </View>
    </View>
  );
}

/**
 * The assistant's reply for the "preview" state: the confirmation line
 * is revealed word by word (the pattern streams its answers the same
 * way), and only after it finishes do the rich blocks appear — the
 * actions card, the parse duration and the Confirm / Cancel pills. The
 * component is keyed by the session's transcript in <AiChat/>, so every
 * new session remounts it with a fresh typewriter state.
 */
function PreviewReply({ actions }: { actions: ParsedAction[] }) {
  const { t } = useLocale();
  const theme = useChatTheme();
  const { shown, done } = useTypewriter(t("chat_reply_intro"));
  const parseMs = useVoice((s) => s.parseMs);
  return (
    <>
      <View style={{ flexDirection: "row", flexWrap: "wrap", alignItems: "flex-end" }}>
        <RNText style={{ fontSize: 16, lineHeight: 24, color: theme.fg }}>{shown}</RNText>
        {!done && <Caret color={theme.fg} />}
      </View>
      {done && (
        <>
          <ActionsCard actions={actions} />
          {parseMs != null && <ParseTimeLine ms={parseMs} />}
          <ConfirmRow
            onConfirm={() => confirmVoiceActions(actions)}
            onCancel={() => closeChat()}
          />
        </>
      )}
    </>
  );
}

/**
 * The AI chat screen itself. Rendered by <VoiceInput/> as a full-screen
 * overlay while a voice session is active in "confirm actions" mode.
 */
export function AiChat() {
  const { t } = useLocale();
  const insets = useSafeAreaInsets();
  const theme = useChatTheme();

  const status = useVoice((s) => s.status);
  const transcript = useVoice((s) => s.transcript);
  const actions = useVoice((s) => s.actions);

  const listRef = useRef<ScrollViewInstance>(null);

  // Captured when the chat opens (≈ session start).
  const [stamp] = useState(() => {
    const d = new Date();
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}`;
  });

  const listening = status === "connecting" || status === "listening";
  const busy = listening || status === "processing";

  // Keep the newest content in view (live partials, the reply appearing).
  useEffect(() => {
    listRef.current?.scrollToEnd({ animated: true });
  }, [transcript, status, actions]);

  const statusText = status === "processing"
    ? t("chat_status_thinking")
    : listening
      ? t("chat_status_listening")
      : t("chat_status_ready");

  return (
    <Animated.View entering={FadeIn.duration(200)} style={{ flex: 1, backgroundColor: theme.bg }}>
      <KeyboardAvoidingView
        behavior={Platform.OS === "ios" ? "padding" : undefined}
        style={{ flex: 1 }}
      >
        <ScrollView
          ref={listRef}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={{
            paddingHorizontal: 18,
            paddingBottom: 24,
            gap: 22,
            paddingTop: insets.top + 74,
          }}
        >
          <RNText
            style={{
              alignSelf: "center",
              fontSize: 12,
              fontWeight: "600",
              letterSpacing: 0.4,
              color: theme.faint,
            }}
          >
            {t("chat_timestamp_today").toUpperCase()} {stamp}
          </RNText>

          <UserBubble
            text={
              transcript ||
              (status === "connecting" ? t("voice_connecting") : t("voice_wait"))
            }
            // Stage 0016 pt.2: no live partials (non-streaming ASR) — the
            // blinking caret while "listening" is the only sign the mic
            // is capturing.
            liveCaret={status === "listening"}
          />

          <View style={{ gap: 12 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Orb size={22} busy={busy} />
              <RNText style={{ fontSize: 14, fontWeight: "700", color: theme.fg }}>
                Mentat
              </RNText>
            </View>

            {status === "processing" && <TypingDots color={theme.faint} />}

            {status === "preview" && actions && (
              <PreviewReply key={transcript || "voice"} actions={actions} />
            )}
          </View>
        </ScrollView>

        <View
          style={{
            paddingTop: 8,
            paddingBottom: insets.bottom + 8,
            backgroundColor: theme.bg,
          }}
        >
          <Composer listening={listening} onStop={() => void stopVoice()} />
        </View>

        <ChatHeader busy={busy} statusText={statusText} onBack={() => closeChat()} />
      </KeyboardAvoidingView>
    </Animated.View>
  );
}
