import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Alert, Pressable, Text, View } from 'react-native';
import { useAppScheme } from '@/store/theme';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  interpolate,
  interpolateColor,
  runOnJS,
  useAnimatedScrollHandler,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withSpring,
  withTiming,
  ZoomIn,
  type SharedValue,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GestureDetector, usePanGesture } from 'react-native-gesture-handler';
import {
  AudioLines,
  Bell,
  Check,
  ChevronRight,
  Cloud,
  Coins,
  CreditCard,
  Globe,
  LifeBuoy,
  LogOut,
  MessageCircle,
  Moon,
  ScanFace,
  ShieldCheck,
  Smartphone,
  Star,
  Sun,
  UserRound,
  Vibrate,
  type LucideIcon,
} from 'lucide-react-native';
import { useLocale } from '@/i18n';
import type { Locale } from '@/i18n';
import type { ThemeMode } from '@/store/theme';
import type { Currency } from '@/store/currency';
import { Overlay } from '@/components/ui/gluestack';

// ─── Brand ──────────────────────────────────────────────────────────────────
// The screen's accent. Every accent colour below derives from these, so changing them rebrands the screen.

const ACCENT = '#2563EB';
const ACCENT_DARK = '#5182EF'; // the accent on dark backgrounds

/** `hex` at `alpha` opacity, as rgba(). */
function tint(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

// ─── Contract ───────────────────────────────────────────────────────────────
// What the screen shows (Data) and what it can do (Actions). On its own it runs on SAMPLE and its actions only
// animate; an app passes its own data and handlers. Rows the app has not wired (account details, storage,
// toggles, support) stay rendered and answer with a "coming soon" alert.

export type Data = {
  name: string;
  email: string;
  serverUrl: string;
  version: string;
  locale: Locale;
  themeMode: ThemeMode;
  /** Display currency for money amounts (stage 0015). */
  currency: Currency;
  /** Confirm voice-recognized actions (stage 0010 pt.3). */
  voiceConfirm: boolean;
};
export type Actions = {
  /** Set the app language (from the language picker sheet). */
  setLocale?: (locale: Locale) => void;
  /** Set the display currency (from the currency picker sheet). */
  setCurrency?: (currency: Currency) => void;
  /** Set the theme mode (system | light | dark). */
  setThemeMode?: (mode: ThemeMode) => void;
  /** Toggle "confirm voice-recognized actions". */
  setVoiceConfirm?: (on: boolean) => void;
  /** Sign the user out. */
  signOut?: () => void;
};
type Props = { data?: Data; on?: Actions };

const SAMPLE: Data = {
  name: 'Ada Lovelace',
  email: 'ada@example.com',
  serverUrl: 'https://mentat.example.com',
  version: '1.0.0',
  locale: 'en',
  themeMode: 'system',
  currency: 'usd',
  voiceConfirm: true,
};

// ─── Palette ────────────────────────────────────────────────────────────────

const SPRING = { damping: 18, stiffness: 260, mass: 0.7 };
const BAR = 44;
const GUTTER = 16;

const STORAGE_TOTAL = 50;
const STORAGE_PARTS = [
  { id: 'photos', gb: 21.4, color: '#1064FF' },
  { id: 'documents', gb: 11.6, color: '#8B5CF6' },
  { id: 'backups', gb: 5.2, color: '#14B8A6' },
] as const;

type Link = { id: string; label: string; icon: LucideIcon; tint: string; value?: string };
type Toggle = { id: string; label: string; icon: LucideIcon; tint: string; on: boolean; hint?: string };

const MODES = [
  { id: 'system', labelKey: 'theme_system', icon: Smartphone },
  { id: 'light', labelKey: 'theme_light', icon: Sun },
  { id: 'dark', labelKey: 'theme_dark', icon: Moon },
] as const;

function usePalette() {
  // React Native's hook respects Appearance.setColorScheme() (what the app's
  // theme store drives), same source as NativeWind's dark: classes.
  const dark = useAppScheme() === 'dark';
  return {
    dark,
    bg: dark ? '#000000' : '#F3F3F6',
    fg: dark ? '#FAFAFA' : '#0A0A0A',
    muted: dark ? '#8E8E93' : '#6E6E76',
    faint: dark ? '#55555B' : '#B4B4BC',
    card: dark ? '#141416' : '#FFFFFF',
    edge: dark ? '#202024' : '#EAEAEE',
    line: dark ? '#26262A' : '#ECECEF',
    track: dark ? '#39393E' : '#E3E3E8',
    seg: dark ? '#0A0A0B' : '#F0F0F3',
    segThumb: dark ? '#2C2C31' : '#FFFFFF',
    danger: dark ? '#FF6B6B' : '#E5484D',
    // Accent as text on its own wash.
    accent: dark ? ACCENT_DARK : ACCENT,
    // Icon squares: the row's tint at low strength behind the full-strength glyph.
    wash: (hex: string) => tint(hex, dark ? 0.17 : 0.12),
  };
}

const enter = (delay: number) => FadeInDown.delay(delay).duration(440);

// ─── Small pieces ───────────────────────────────────────────────────────────

function IconTile({ icon: Icon, tint, children }: { icon?: LucideIcon; tint: string; children?: ReactNode }) {
  const c = usePalette();
  return (
    <View className="w-[32px] h-[32px] rounded-[10px] items-center justify-center" style={{ backgroundColor: c.wash(tint) }}>
      {Icon ? <Icon size={17} color={tint} strokeWidth={2.2} /> : children}
    </View>
  );
}

function Card({ children, delay }: { children: ReactNode; delay: number }) {
  const c = usePalette();
  return (
    <Animated.View entering={enter(delay)} style={[{ borderRadius: 20, borderWidth: 1, overflow: 'hidden' }, { backgroundColor: c.card, borderColor: c.edge }]}>
      {children}
    </Animated.View>
  );
}

function Section({ title, footer, delay, children }: { title: string; footer?: string; delay: number; children: ReactNode }) {
  const c = usePalette();
  return (
    <View className="mt-[26px]">
      <Animated.Text entering={FadeIn.delay(delay).duration(400)} style={[{ fontSize: 13, fontWeight: '600', letterSpacing: 0.5, marginLeft: 16, marginBottom: 8 }, { color: c.muted }]}>
        {title.toUpperCase()}
      </Animated.Text>
      <Card delay={delay}>{children}</Card>
      {footer ? (
        <Animated.Text entering={FadeIn.delay(delay + 200).duration(400)} style={[{ fontSize: 13, lineHeight: 18, marginHorizontal: 16, marginTop: 8 }, { color: c.muted }]}>
          {footer}
        </Animated.Text>
      ) : null}
    </View>
  );
}

/** One line of a group: staggers in, with a hairline inset to the label above it. */
function RowShell({ delay, first, children }: { delay: number; first?: boolean; children: ReactNode }) {
  return (
    <Animated.View entering={FadeInDown.delay(delay).duration(380)}>
      {!first && <View className="h-px ml-[58px] bg-border" />}
      {children}
    </Animated.View>
  );
}

function LinkRow({ item, delay, first, onPress }: { item: Link; delay: number; first?: boolean; onPress?: () => void }) {
  const c = usePalette();
  return (
    <RowShell delay={delay} first={first}>
      <Pressable
        role="button"
        aria-label={item.value ? `${item.label}, ${item.value}` : item.label}
        onPress={onPress}
        className="min-h-[52px] flex-row items-center gap-[12px] px-[14px] bg-transparent active:bg-[#F4F4F6] dark:active:bg-[#1E1E22]"
      >
        <IconTile icon={item.icon} tint={item.tint} />
        <Text numberOfLines={1} className="flex-1 text-[16px] font-medium text-foreground">
          {item.label}
        </Text>
        {item.value ? <Text numberOfLines={1} className="text-[15px] text-muted-foreground">{item.value}</Text> : null}
        <ChevronRight size={18} color={c.faint} strokeWidth={2.4} />
      </Pressable>
    </RowShell>
  );
}

// ─── Switch: the thumb springs across and the track colour follows it ───────

function Switch({ on, pressed }: { on: boolean; pressed: SharedValue<number> }) {
  const c = usePalette();
  const p = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    p.value = withSpring(on ? 1 : 0, SPRING);
  }, [on, p]);
  const track = useAnimatedStyle(() => ({ backgroundColor: interpolateColor(p.value, [0, 1], [c.track, ACCENT]) }));
  // While held, the thumb stretches toward the side it is about to travel to.
  const thumb = useAnimatedStyle(() => {
    const stretch = pressed.value * 5;
    return { width: 27 + stretch, transform: [{ translateX: p.value * (20 - stretch) }] };
  });
  return (
    <Animated.View style={[{ width: 51, height: 31, borderRadius: 16, padding: 2 }, track]}>
      <Animated.View style={[{ height: 27, borderRadius: 14, backgroundColor: '#FFFFFF', shadowColor: '#000', shadowOpacity: 0.22, shadowRadius: 3, shadowOffset: { width: 0, height: 2 } }, thumb]} />
    </Animated.View>
  );
}

function SwitchRow({ item, onToggle, delay, first }: { item: Toggle; onToggle: () => void; delay: number; first?: boolean }) {
  const c = usePalette();
  const pressed = useSharedValue(0);
  return (
    <RowShell delay={delay} first={first}>
      {/* The whole row is the switch, so the target is as wide as the card. */}
      <Pressable
        role="switch"
        aria-checked={item.on}
        aria-label={item.label}
        onPress={onToggle}
        onPressIn={() => (pressed.value = withTiming(1, { duration: 120 }))}
        onPressOut={() => (pressed.value = withTiming(0, { duration: 180 }))}
        className="min-h-[52px] flex-row items-center gap-[12px] px-[14px]"
      >
        <IconTile icon={item.icon} tint={item.tint} />
        <View className="flex-1 gap-[2px]">
          <Text numberOfLines={1} className="text-[16px] font-medium text-foreground">
            {item.label}
          </Text>
          {item.hint ? (
            <Text numberOfLines={2} className="text-[13px] leading-[17px]" style={{ color: c.muted }}>
              {item.hint}
            </Text>
          ) : null}
        </View>
        <Switch on={item.on} pressed={pressed} />
      </Pressable>
    </RowShell>
  );
}

// ─── Appearance: a three-way control with a sliding thumb ───────────────────

function AppearanceRow({ mode, onMode, delay }: { mode: ThemeMode; onMode: (m: ThemeMode) => void; delay: number }) {
  const { t } = useLocale();
  const c = usePalette();
  const index = MODES.findIndex((m) => m.id === mode);
  const active = MODES[Math.max(0, index)];
  const x = useSharedValue(index);
  useEffect(() => {
    x.value = withSpring(index, { damping: 20, stiffness: 240, mass: 0.7 });
  }, [index, x]);
  const thumb = useAnimatedStyle(() => ({ left: `${(x.value * 100) / MODES.length}%` }));
  const ActiveIcon = active.icon;

  return (
    <RowShell delay={delay}>
      <View className="px-[14px] pt-[11px] pb-[14px] gap-[12px]">
        <View className="flex-row items-center gap-[12px]">
          <IconTile tint="#6366F1">
            <Animated.View key={mode} entering={ZoomIn.duration(200)}>
              <ActiveIcon size={17} color="#6366F1" strokeWidth={2.2} />
            </Animated.View>
          </IconTile>
          <Text className="flex-1 text-[16px] font-medium text-foreground">{t('theme')}</Text>
          <Animated.Text key={mode} entering={FadeIn.duration(200)} style={[{ fontSize: 15 }, { color: c.muted }]}>
            {t(active.labelKey)}
          </Animated.Text>
        </View>

        <View role="tablist" aria-label={t('theme')} className="rounded-[12px] p-[3px] bg-[#F0F0F3] dark:bg-[#0A0A0B]">
          <View className="flex-row h-[36px]">
            <Animated.View style={[{ position: 'absolute', top: 0, bottom: 0, width: `${100 / MODES.length}%`, borderRadius: 9 }, c.dark ? { shadowColor: '#000', shadowOpacity: 0.4, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } } : { shadowColor: '#000', shadowOpacity: 0.1, shadowRadius: 4, shadowOffset: { width: 0, height: 1 } }, { backgroundColor: c.segThumb }, thumb]} />
            {MODES.map((m) => {
              const selected = m.id === mode;
              const Icon = m.icon;
              return (
                <Pressable
                  key={m.id}
                  role="tab"
                  aria-label={t(m.labelKey)}
                  aria-selected={selected}
                  onPress={() => onMode(m.id)}
                  className="flex-1 flex-row items-center justify-center gap-[6px]"
                >
                  <Icon size={15} color={selected ? c.fg : c.muted} strokeWidth={2.2} />
                  <Text className={`text-[14px] ${selected ? 'text-foreground font-semibold' : 'text-muted-foreground font-medium'}`}>{t(m.labelKey)}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      </View>
    </RowShell>
  );
}

// ─── Selection sheet (stage 0015): pick one value from a short list ─────────
// One reusable sheet for both pickers (language, currency). Same shell idiom
// as the Money/Food add sheets: gluestack `Overlay` + Reanimated spring +
// pan-to-dismiss, content-sized (measured in onLayout like the Money sheet).
// Tapping an option applies it immediately and closes the sheet. The content
// stays mounted through the close animation so the exit is a slide-out, not a
// collapse (the stage-0014 Money-sheet lesson).

type SelectOption = { id: string; label: string; symbol?: string };

function SelectSheet({
  open,
  onClose,
  title,
  options,
  selectedId,
  onSelect,
}: {
  open: boolean;
  onClose: () => void;
  title: string;
  options: SelectOption[];
  selectedId: string;
  onSelect: (id: string) => void;
}) {
  const { t } = useLocale();
  const c = usePalette();
  const [mounted, setMounted] = useState(open);
  const heightRef = useSharedValue(320);
  const offset = useSharedValue(480); // 0 = fully open
  const backdrop = useSharedValue(0);
  const drag = useSharedValue(0);

  // Mount on open, adjusted during render (the close path unmounts from the
  // timer below, after the exit animation finishes).
  if (open && !mounted) setMounted(true);

  const closeRef = useRef(onClose);
  useEffect(() => {
    closeRef.current = onClose;
  }, [onClose]);
  const jsClose = useCallback(() => {
    closeRef.current();
  }, []);

  useEffect(() => {
    if (open) {
      const id = requestAnimationFrame(() => {
        offset.value = withSpring(0, SPRING);
        backdrop.value = withTiming(1, { duration: 220, easing: Easing.out(Easing.quad) });
      });
      return () => cancelAnimationFrame(id);
    }
    if (!mounted) return;
    offset.value = withSpring(heightRef.value, SPRING);
    backdrop.value = withTiming(0, { duration: 200, easing: Easing.in(Easing.quad) });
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
      <Animated.View className="absolute inset-0" style={[{ backgroundColor: 'rgba(0,0,0,0.55)' }, backdropStyle]} />
      <Animated.View
        className="absolute left-0 right-0 bottom-0"
        style={[{ backgroundColor: c.card, borderTopLeftRadius: 24, borderTopRightRadius: 24 }, contentStyle]}
        onLayout={(e) => {
          heightRef.value = e.nativeEvent.layout.height;
        }}
      >
        <GestureDetector gesture={gesture}>
          <View className="items-center" style={{ paddingTop: 8, paddingBottom: 2 }}>
            <View style={{ width: 36, height: 4, borderRadius: 2, backgroundColor: c.faint }} />
          </View>
          <View className="flex-row items-center px-[16px] py-[10px]">
            <Text className="flex-1 text-[17px] font-semibold text-foreground">{title}</Text>
            <Pressable
              role="button"
              aria-label={t('cancel')}
              hitSlop={8}
              onPress={onClose}
              className="h-[32px] px-[13px] rounded-[16px] justify-center opacity-100 active:opacity-60"
              style={{ backgroundColor: c.wash(ACCENT) }}
            >
              <Text className="text-[14px] font-semibold" style={{ color: c.accent }}>{t('cancel')}</Text>
            </Pressable>
          </View>
        </GestureDetector>
        <View>
          {options.map((o, i) => {
            const selected = o.id === selectedId;
            return (
              <View key={o.id}>
                {i > 0 ? <View className="h-px ml-[14px]" style={{ backgroundColor: c.line }} /> : null}
                <Pressable
                  role="radio"
                  aria-checked={selected}
                  aria-label={o.symbol ? `${o.label}, ${o.symbol}` : o.label}
                  onPress={() => {
                    onSelect(o.id);
                    onClose();
                  }}
                  className="min-h-[52px] flex-row items-center gap-[12px] px-[14px] bg-transparent active:bg-[#F4F4F6] dark:active:bg-[#1E1E22]"
                >
                  {o.symbol ? <Text className="w-[22px] text-[16px] text-muted-foreground">{o.symbol}</Text> : null}
                  <Text className="flex-1 text-[16px] font-medium text-foreground">{o.label}</Text>
                  {selected ? <Check size={20} color={c.accent} strokeWidth={2.6} /> : null}
                </Pressable>
              </View>
            );
          })}
        </View>
      </Animated.View>
    </Overlay>
  );
}

// ─── Profile and storage cards ──────────────────────────────────────────────

/** The app has no avatars — a letter tile keeps the card's shape. */
function Avatar({ name }: { name: string }) {
  const initial = (name.trim().charAt(0) || '?').toUpperCase();
  return (
    <View className="w-[58px] h-[58px] rounded-[29px] items-center justify-center bg-muted">
      <Text className="text-[24px] font-bold text-foreground">{initial}</Text>
    </View>
  );
}

function ProfileCard({ name, email, onPress }: { name: string; email: string; onPress: () => void }) {
  const c = usePalette();
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Animated.View entering={enter(60)}>
      <Pressable
        role="button"
        aria-label={`${name}, ${email}`}
        onPress={onPress}
        onPressIn={() => (scale.value = withSpring(0.97, SPRING))}
        onPressOut={() => (scale.value = withSpring(1, SPRING))}
      >
        <Animated.View
          style={[{ flexDirection: 'row', alignItems: 'center', gap: 14, padding: 14, borderRadius: 20, borderWidth: 1 }, { backgroundColor: c.card, borderColor: c.edge }, style]}
        >
          <Avatar name={name} />
          <View className="flex-1 gap-[3px]">
            <Text numberOfLines={1} className="shrink text-[18px] font-bold tracking-[-0.3px] text-foreground">
              {name}
            </Text>
            <Text numberOfLines={1} className="text-[14.5px] text-muted-foreground">
              {email}
            </Text>
          </View>
          <ChevronRight size={20} color={c.faint} strokeWidth={2.4} />
        </Animated.View>
      </Pressable>
    </Animated.View>
  );
}

function StorageCard({ onManage }: { onManage: () => void }) {
  const { t } = useLocale();
  const c = usePalette();
  const used = STORAGE_PARTS.reduce((s, p) => s + p.gb, 0);
  const fill = useSharedValue(0);
  useEffect(() => {
    fill.value = withDelay(420, withTiming(used / STORAGE_TOTAL, { duration: 1000, easing: Easing.out(Easing.cubic) }));
  }, [fill, used]);
  const bar = useAnimatedStyle(() => ({ width: `${fill.value * 100}%` }));
  return (
    <View className="mt-[12px]">
      <Card delay={120}>
        <View className="p-[14px] gap-[14px]">
          <View className="flex-row items-center gap-[12px]">
            <IconTile icon={Cloud} tint={ACCENT} />
            <View className="flex-1">
              <Text className="text-[16px] font-semibold text-foreground">{t('storage')}</Text>
              <Text className="text-[13.5px] mt-px text-muted-foreground">
                {used.toFixed(1)} {t('gb')} {t('storage_of')} {STORAGE_TOTAL} {t('gb')}
              </Text>
            </View>
            <Pressable role="button" aria-label={t('manage')} hitSlop={8} onPress={onManage} className="h-[32px] px-[13px] rounded-[16px] justify-center opacity-100 active:opacity-60" style={{ backgroundColor: c.wash(ACCENT) }}>
              <Text className="text-[14px] font-semibold" style={{ color: c.accent }}>{t('manage')}</Text>
            </Pressable>
          </View>

          {/* The filled part grows as one piece; its slices keep their share of it. */}
          <View className="h-[8px] rounded-[4px] overflow-hidden bg-muted">
            <Animated.View style={[{ height: 8, flexDirection: 'row', gap: 2, borderRadius: 4, overflow: 'hidden' }, bar]}>
              {STORAGE_PARTS.map((p) => (
                <View key={p.id} style={{ flex: p.gb, backgroundColor: p.color }} />
              ))}
            </Animated.View>
          </View>

          <View className="flex-row">
            {STORAGE_PARTS.map((p) => (
              <View key={p.id} className="flex-1 gap-[2px]">
                <View className="flex-row items-center gap-[6px]">
                  <View className="w-[8px] h-[8px] rounded-[4px]" style={{ backgroundColor: p.color }} />
                  <Text numberOfLines={1} className="text-[12.5px] text-muted-foreground">
                    {t(`storage_${p.id}`)}
                  </Text>
                </View>
                <Text className="text-[14px] font-semibold ml-[14px] text-foreground">{p.gb} {t('gb')}</Text>
              </View>
            ))}
          </View>
        </View>
      </Card>
    </View>
  );
}

// ─── Screen ─────────────────────────────────────────────────────────────────

export default function SettingsScreen({ data = SAMPLE, on = {} }: Props) {
  const { t } = useLocale();
  const c = usePalette();
  const insets = useSafeAreaInsets();
  // Stage 0015: which picker sheet is open (null = none). The rows open the
  // sheets instead of toggling in place — a proper list-based selection.
  const [picker, setPicker] = useState<'language' | 'currency' | null>(null);

  // Stub for every row the app has not wired yet (same convention as the
  // auth screens' OAuth placeholders): the row stays, the feature does not.
  const comingSoon = () => Alert.alert(t('app_name'), t('coming_soon'));

  const account: Link[] = [
    { id: 'details', label: t('personal_details'), icon: UserRound, tint: '#1064FF' },
    { id: 'privacy', label: t('privacy_security'), icon: ShieldCheck, tint: '#16A34A' },
    { id: 'subscription', label: t('subscription'), icon: CreditCard, tint: '#F59E0B' },
  ];

  const toggles: Toggle[] = [
    {
      // Wired to the app's settings store (stage 0010 pt.3): ON keeps the
      // current flow (transcription popover + confirm form), OFF adds the
      // LLM's actions automatically.
      id: 'voiceConfirm',
      label: t('voice_confirm'),
      hint: t('voice_confirm_hint'),
      icon: AudioLines,
      tint: ACCENT,
      on: data.voiceConfirm,
    },
    { id: 'notifications', label: t('notifications'), icon: Bell, tint: '#F43F5E', on: true },
    { id: 'faceId', label: t('face_id'), icon: ScanFace, tint: '#10B981', on: true },
    { id: 'haptics', label: t('haptics'), icon: Vibrate, tint: '#F59E0B', on: false },
  ];

  const language: Link = {
    id: 'language',
    label: t('language'),
    icon: Globe,
    tint: '#0EA5E9',
    value: data.locale === 'ru' ? 'Русский' : 'English',
  };

  const currency: Link = {
    id: 'currency',
    label: t('currency'),
    icon: Coins,
    tint: '#16A34A',
    value: data.currency === 'rub' ? t('cur_rub') : data.currency === 'eur' ? t('cur_eur') : t('cur_usd'),
  };

  const support: Link[] = [
    { id: 'help', label: t('help_center'), icon: LifeBuoy, tint: '#14B8A6' },
    { id: 'feedback', label: t('send_feedback'), icon: MessageCircle, tint: '#EC4899' },
    { id: 'rate', label: t('rate_app'), icon: Star, tint: '#EAB308' },
  ];

  const scrollY = useSharedValue(0);
  const onScroll = useAnimatedScrollHandler((e) => {
    scrollY.value = e.contentOffset.y;
  });
  // The large title leaves as the bar's own title, fill and hairline arrive.
  const largeTitle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [0, 34], [1, 0], 'clamp'),
    transform: [{ scale: interpolate(scrollY.value, [-120, 0], [1.12, 1], 'clamp') }],
  }));
  const barFill = useAnimatedStyle(() => ({ opacity: interpolate(scrollY.value, [6, 34], [0, 1], 'clamp') }));
  const barTitle = useAnimatedStyle(() => ({
    opacity: interpolate(scrollY.value, [26, 50], [0, 1], 'clamp'),
    transform: [{ translateY: interpolate(scrollY.value, [26, 50], [6, 0], 'clamp') }],
  }));

  return (
    <View className="flex-1 bg-background">
      <Animated.ScrollView
        onScroll={onScroll}
        scrollEventThrottle={16}
        showsVerticalScrollIndicator={false}
        contentContainerStyle={[{ paddingHorizontal: GUTTER }, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 28 }]}
      >
        <Animated.Text
          role="heading"
          entering={FadeIn.duration(400)}
          style={[{ fontSize: 34, lineHeight: 41, fontWeight: '800', letterSpacing: -1, marginLeft: 4, marginBottom: 16, transformOrigin: 'left center' }, { color: c.fg }, largeTitle]}
        >
          {t('settings')}
        </Animated.Text>

        <ProfileCard name={data.name} email={data.email} onPress={comingSoon} />
        <StorageCard onManage={comingSoon} />

        <Section title={t('settings_account')} delay={180}>
          {account.map((item, i) => (
            <LinkRow key={item.id} item={item} first={i === 0} delay={220 + i * 45} onPress={comingSoon} />
          ))}
        </Section>

        <Section title={t('settings_preferences')} delay={260} footer={t('faceid_footer')}>
          {toggles.map((item, i) => (
            <SwitchRow
              key={item.id}
              item={item}
              first={i === 0}
              delay={300 + i * 45}
              onToggle={
                item.id === 'voiceConfirm'
                  ? () => on.setVoiceConfirm?.(!data.voiceConfirm)
                  : comingSoon
              }
            />
          ))}
          <LinkRow item={language} delay={300 + toggles.length * 45} onPress={() => setPicker('language')} />
          <LinkRow item={currency} delay={300 + (toggles.length + 1) * 45} onPress={() => setPicker('currency')} />
          <AppearanceRow mode={data.themeMode} onMode={(m) => on.setThemeMode?.(m)} delay={300 + (toggles.length + 2) * 45} />
        </Section>

        <Section title={t('settings_support')} delay={340} footer={`${t('server_url')}: ${data.serverUrl}`}>
          {support.map((item, i) => (
            <LinkRow key={item.id} item={item} first={i === 0} delay={380 + i * 45} onPress={comingSoon} />
          ))}
        </Section>

        <View className="mt-[26px]">
          <Card delay={420}>
            <Pressable
              role="button"
              aria-label={t('logout')}
              onPress={() => on.signOut?.()}
              className="min-h-[52px] flex-row items-center gap-[12px] px-[14px] bg-transparent active:bg-[#F4F4F6] dark:active:bg-[#1E1E22]"
            >
              <IconTile icon={LogOut} tint={c.danger} />
              <Text className="flex-1 text-[16px] font-semibold text-[#E5484D] dark:text-[#FF6B6B]">{t('logout')}</Text>
            </Pressable>
          </Card>
        </View>

        <Animated.Text entering={FadeIn.delay(520).duration(400)} style={[{ marginTop: 22, textAlign: 'center', fontSize: 13 }, { color: c.faint }]}>
          {t('settings_version')} {data.version}
        </Animated.Text>
      </Animated.ScrollView>

      {/* Stage 0015 pickers: list-based selection instead of tap-to-toggle. */}
      <SelectSheet
        open={picker === 'language'}
        onClose={() => setPicker(null)}
        title={t('language')}
        options={[
          { id: 'ru', label: 'Русский' },
          { id: 'en', label: 'English' },
        ]}
        selectedId={data.locale}
        onSelect={(id) => on.setLocale?.(id === 'ru' ? 'ru' : 'en')}
      />
      <SelectSheet
        open={picker === 'currency'}
        onClose={() => setPicker(null)}
        title={t('currency')}
        options={[
          { id: 'rub', label: t('cur_rub'), symbol: '₽' },
          { id: 'eur', label: t('cur_eur'), symbol: '€' },
          { id: 'usd', label: t('cur_usd'), symbol: '$' },
        ]}
        selectedId={data.currency}
        onSelect={(id) => on.setCurrency?.(id === 'rub' ? 'rub' : id === 'eur' ? 'eur' : 'usd')}
      />

      {/* Header bar, over the list and under the status bar */}
      <View pointerEvents="none" className="absolute top-0 left-0 right-0" style={{ paddingTop: insets.top }}>
        <Animated.View style={[{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderBottomWidth: 1 }, { backgroundColor: c.bg, borderBottomColor: c.line }, barFill]} />
        <View className="items-center justify-center" style={{ height: BAR }}>
          <Animated.Text style={[{ fontSize: 17, fontWeight: '600', letterSpacing: -0.2 }, { color: c.fg }, barTitle]}>{t('settings')}</Animated.Text>
        </View>
      </View>
    </View>
  );
}
