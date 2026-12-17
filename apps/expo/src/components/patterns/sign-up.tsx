import { useEffect, useRef, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import {
  Alert,
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  Text,
  TextInput,
  View,
  useWindowDimensions,
  type TextInputProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useAppScheme } from '@/store/theme';
import Animated, {
  Easing,
  Extrapolation,
  FadeIn,
  FadeInDown,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
  type SharedValue,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { ArrowRight, Check, ChevronLeft, Eye, EyeOff } from 'lucide-react-native';
import { useLocale } from '@/i18n';

// ─── Brand ──────────────────────────────────────────────────────────────────
// The screen's accent. Every accent colour below derives from these, so changing them rebrands the screen.

const ACCENT = '#2563EB';
const ACCENT_DARK = '#5182EF'; // the accent on dark backgrounds
const ON_ACCENT = '#FFFFFF'; // text and icons on an accent fill

/** `hex` at `alpha` opacity, as rgba(). */
function tint(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** `hex` mixed toward black (amount > 0) or white (amount < 0); amount from -1 to 1. */
function shade(hex: string, amount: number) {
  const n = parseInt(hex.slice(1), 16);
  const target = amount < 0 ? 255 : 0;
  const p = Math.abs(amount);
  const c = (v: number) => Math.round(v + (target - v) * p).toString(16).padStart(2, '0');
  return `#${c((n >> 16) & 255)}${c((n >> 8) & 255)}${c(n & 255)}`.toUpperCase();
}

// ─── Password policy ────────────────────────────────────────────────────────
// Kept in step with the backend: the server enforces a 6-character minimum.
// Only the first rule gates the button; the rest are strength hints the meter
// shows but does not require.

const RULES: { key: string; label: string; test: (p: string) => boolean }[] = [
  { key: 'length', label: '6+ characters', test: (p) => p.length >= 6 },
  { key: 'number', label: 'A number', test: (p) => /\d/.test(p) },
  { key: 'symbol', label: 'A symbol', test: (p) => /[^A-Za-z0-9]/.test(p) },
  { key: 'case', label: 'Upper and lower case', test: (p) => /[a-z]/.test(p) && /[A-Z]/.test(p) },
];

// One level per meter segment. `ink` is the label colour on a light background.
const LEVELS = [
  { label: 'Weak', bar: '#EF4444', ink: '#DC2626' },
  { label: 'Fair', bar: '#F59E0B', ink: '#B45309' },
  { label: 'Good', bar: '#84CC16', ink: '#4D7C0F' },
  { label: 'Strong', bar: '#10B981', ink: '#047857' },
];
const BARS = LEVELS.map((l) => l.bar);
const STRONG_ENOUGH = 1; // only the 6+ character rule is required (matches the server)

function strengthOf(password: string) {
  const met = RULES.map((r) => r.test(password));
  const score = met.filter(Boolean).length;
  // Anything typed fills at least the first segment.
  return { met, score, level: password ? Math.max(1, score) : 0 };
}

// ─── Contract ───────────────────────────────────────────────────────────────
// What the screen shows (Data) and what it can do (Actions). On its own it runs on SAMPLE and its actions only
// animate; an app passes its own data and handlers (src/patterns/AUTHORING.md, section 6a).

/** What the form opens with: empty in an app, or an invite's name and email. */
export type Data = { name: string; email: string; password: string };
export type Actions = {
  /** Creates the account (and the person's profile). */
  signUp?: (p: { name: string; email: string; password: string }) => void | Promise<void>;
  signIn?: () => void;
  back?: () => void;
  /** Stage 0022 — the "Google" button (native Google sign-in). */
  googleSignIn?: () => void | Promise<void>;
};
type Props = { data?: Data; on?: Actions; /** Extra top-bar controls (rendered right of the brand mark). */ header?: ReactNode; chrome?: { tabBar?: boolean } };

const SAMPLE: Data = { name: '', email: '', password: '' };

// ─── Palette ────────────────────────────────────────────────────────────────

const SUCCESS = '#16A34A';
const SPRING = { damping: 16, stiffness: 200, mass: 0.7 };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;

function usePalette() {
  // React Native's hook respects Appearance.setColorScheme() (what the app's
  // theme store drives), same source as NativeWind's dark: classes.
  const dark = useAppScheme() === 'dark';
  return {
    dark,
    bg: dark ? '#000000' : '#FAFAFA',
    fg: dark ? '#FAFAFA' : '#0A0A0A',
    muted: dark ? '#8E8E93' : '#71717A',
    faint: dark ? '#5A5A60' : '#A1A1AA',
    field: dark ? '#141416' : '#FFFFFF',
    border: dark ? '#2A2A2E' : '#E4E4E7',
    outline: dark ? '#55555D' : '#C4C4CC',
    track: dark ? '#26262A' : '#E4E4E7',
    error: dark ? '#FF6B6B' : '#E5484D',
    link: dark ? ACCENT_DARK : ACCENT,
    ok: dark ? '#34D399' : '#10B981',
    off: dark ? '#17191F' : '#E3E8F1',
    offText: dark ? '#626B7C' : '#98A2B6',
    onOk: dark ? '#04130D' : '#FFFFFF',
    ring: dark ? ACCENT_DARK : ACCENT,
    ringOpacity: dark ? 0.22 : 0.16,
    band: dark ? ([shade(ACCENT, 0.65), shade(ACCENT, 0.84), '#000000'] as const) : ([shade(ACCENT, -0.83), shade(ACCENT, -0.91), '#FAFAFA'] as const),
    veil: dark ? (['rgba(0,0,0,0)', '#000000'] as const) : (['rgba(250,250,250,0)', '#FAFAFA'] as const),
  };
}

// ─── Background: a soft band of the accent, with rings spreading from the brand mark ───

const BAND = 250;

function HeaderBand({ width, top }: { width: number; top: number }) {
  const c = usePalette();
  const height = top + BAND;
  const cx = width - 42;
  const cy = top + 30;
  return (
    <View className="absolute top-0 left-0 right-0 overflow-hidden" style={[{ pointerEvents: 'none' }, { height }]}>
      <LinearGradient colors={c.band} locations={[0, 0.5, 1]} style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0 }} />
      <View className="absolute top-0 left-0">
        <Svg width={width} height={height}>
          {[52, 96, 146, 202, 264].map((r, i) => (
            <Circle key={r} cx={cx} cy={cy} r={r} fill="none" stroke={c.ring} strokeWidth={1} strokeOpacity={c.ringOpacity - i * 0.03} />
          ))}
        </Svg>
      </View>
      {/* The rings dissolve into the page before the band ends */}
      <LinearGradient colors={c.veil} style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 150 }} />
    </View>
  );
}

// ─── Brand logos ────────────────────────────────────────────────────────────

function AppleLogo({ color }: { color: string }) {
  return (
    <Svg width={17} height={17} viewBox="0 0 24 24">
      <Path
        fill={color}
        d="M16.37 12.73c-.03-2.67 2.18-3.95 2.28-4.02-1.24-1.82-3.18-2.07-3.87-2.1-1.65-.17-3.21.97-4.05.97-.84 0-2.12-.95-3.49-.92-1.8.03-3.45 1.04-4.38 2.65-1.87 3.24-.48 8.03 1.34 10.66.89 1.29 1.95 2.73 3.34 2.68 1.34-.05 1.85-.87 3.47-.87 1.62 0 2.08.87 3.49.84 1.44-.02 2.35-1.31 3.23-2.6 1.02-1.49 1.44-2.94 1.46-3.01-.03-.01-2.8-1.08-2.82-4.28ZM13.71 4.89c.74-.9 1.24-2.14 1.1-3.39-1.07.04-2.36.71-3.12 1.6-.69.79-1.29 2.06-1.13 3.28 1.19.09 2.41-.6 3.15-1.49Z"
      />
    </Svg>
  );
}

function GoogleLogo() {
  return (
    <Svg width={17} height={17} viewBox="0 0 24 24">
      <Path fill="#4285F4" d="M23.52 12.27c0-.85-.08-1.67-.22-2.45H12v4.64h6.46a5.52 5.52 0 0 1-2.4 3.62v3h3.88c2.27-2.09 3.58-5.17 3.58-8.81Z" />
      <Path fill="#34A853" d="M12 24c3.24 0 5.96-1.07 7.94-2.91l-3.88-3.01c-1.08.72-2.45 1.15-4.06 1.15-3.12 0-5.77-2.11-6.71-4.95H1.28v3.11A12 12 0 0 0 12 24Z" />
      <Path fill="#FBBC05" d="M5.29 14.28A7.2 7.2 0 0 1 4.91 12c0-.79.14-1.56.38-2.28V6.61H1.28a12 12 0 0 0 0 10.78l4.01-3.11Z" />
      <Path fill="#EA4335" d="M12 4.77c1.76 0 3.34.61 4.59 1.8l3.44-3.44C17.95 1.19 15.24 0 12 0A12 12 0 0 0 1.28 6.61l4.01 3.11C6.23 6.88 8.88 4.77 12 4.77Z" />
    </Svg>
  );
}

// ─── Small pieces ───────────────────────────────────────────────────────────

/** Left, right, settle: the "not yet" gesture shared by fields and the terms row. */
function useShake() {
  const x = useSharedValue(0);
  const style = useAnimatedStyle(() => ({ transform: [{ translateX: x.value }] }));
  const shake = () => {
    x.value = withSequence(
      withTiming(-8, { duration: 50 }),
      withTiming(8, { duration: 60 }),
      withTiming(-5, { duration: 60 }),
      withTiming(5, { duration: 60 }),
      withTiming(0, { duration: 50 })
    );
  };
  return { style, shake };
}

// ─── A field whose label floats up on focus ─────────────────────────────────

type FieldProps = {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  error?: string | null;
  /** Bump to shake the field again while its error is already showing. */
  nudge?: number;
  valid?: boolean;
  trailing?: ReactNode;
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
  onFocusChange?: (focused: boolean) => void;
} & Omit<TextInputProps, 'value' | 'onChangeText' | 'onFocus' | 'onBlur'>;

function Field({ label, value, onChangeText, error, nudge = 0, valid, trailing, inputRef, onFocusChange, ...input }: FieldProps) {
  const c = usePalette();
  const [focused, setFocused] = useState(false);
  const lift = useSharedValue(value ? 1 : 0);
  const ring = useSharedValue(0);
  const { style: shakeStyle, shake } = useShake();

  useEffect(() => {
    lift.value = withTiming(focused || value ? 1 : 0, { duration: 180, easing: Easing.out(Easing.cubic) });
    ring.value = withTiming(focused ? 1 : 0, { duration: 180 });
  }, [focused, value, lift, ring]);

  useEffect(() => {
    if (error) shake();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [error, nudge]);

  const labelStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(lift.value, [0, 1], [0, -11]) }, { scale: interpolate(lift.value, [0, 1], [1, 0.8]) }],
  }));
  const boxStyle = useAnimatedStyle(() => ({
    borderColor: error ? c.error : interpolateColor(ring.value, [0, 1], [c.border, ACCENT]),
    shadowOpacity: ring.value * 0.18,
  }));

  const setFocus = (next: boolean) => {
    setFocused(next);
    onFocusChange?.(next);
  };

  return (
    <Animated.View style={shakeStyle}>
      <Animated.View style={[{ height: 58, borderRadius: 16, borderWidth: 1.5, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', shadowColor: ACCENT, shadowRadius: 10, shadowOffset: { width: 0, height: 0 } }, { backgroundColor: c.field }, boxStyle]}>
        <View className="flex-1 h-full justify-center">
          <Animated.Text style={[{ position: 'absolute', left: 0, fontSize: 16, transformOrigin: 'left center', pointerEvents: 'none' }, { color: error ? c.error : focused ? c.link : c.muted }, labelStyle]}>
            {label}
          </Animated.Text>
          <TextInput
            ref={inputRef}
            {...input}
            value={value}
            onChangeText={onChangeText}
            onFocus={() => setFocus(true)}
            onBlur={() => setFocus(false)}
            aria-label={label}
            aria-invalid={!!error}
            placeholderTextColor={c.faint}
            selectionColor={ACCENT}
            className={`pt-[18px] h-full text-[16px] text-foreground ${Platform.OS === 'web' ? 'outline-none' : ''}`}
          />
        </View>
        {valid && !trailing && (
          <Animated.View entering={ZoomIn.duration(220)} style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: ACCENT, alignItems: 'center', justifyContent: 'center' }}>
            <Check size={13} color={ON_ACCENT} strokeWidth={3} />
          </Animated.View>
        )}
        {trailing}
      </Animated.View>
      {error ? (
        <Animated.Text entering={FadeInDown.duration(180)} role="alert" style={[{ fontSize: 13, marginTop: 6, marginLeft: 4 }, { color: c.error }]}>
          {error}
        </Animated.Text>
      ) : null}
    </Animated.View>
  );
}

// ─── Password strength: four segments, one word, four rules ─────────────────

function Segment({ index, filled, tone }: { index: number; filled: boolean; tone: SharedValue<number> }) {
  const fill = useSharedValue(0);
  const first = useRef(true);
  useEffect(() => {
    // Fill left to right, drain right to left. The very first fill waits for the screen to arrive.
    const delay = filled ? index * 45 + (first.current ? 380 : 0) : (LEVELS.length - 1 - index) * 30;
    first.current = false;
    fill.value = withDelay(delay, withTiming(filled ? 1 : 0, { duration: 280, easing: Easing.out(Easing.cubic) }));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [filled]);
  const style = useAnimatedStyle(() => ({
    width: `${fill.value * 100}%`,
    backgroundColor: interpolateColor(tone.value, [1, 2, 3, 4], BARS),
  }));
  return (
    <View className="flex-1 h-[5px] rounded-[3px] overflow-hidden bg-muted">
      <Animated.View style={[{ height: '100%', borderRadius: 3 }, style]} />
    </View>
  );
}

/** All four words sit on top of each other; only the current one is opaque, so a change is a true cross-fade. */
function Word({ text, color, active }: { text: string; color: string; active: boolean }) {
  const on = useSharedValue(0);
  useEffect(() => {
    on.value = withTiming(active ? 1 : 0, { duration: active ? 240 : 150, easing: Easing.out(Easing.cubic) });
  }, [active, on]);
  const style = useAnimatedStyle(() => ({ opacity: on.value, transform: [{ translateY: interpolate(on.value, [0, 1], [5, 0]) }] }));
  return (
    <Animated.Text aria-hidden={!active} style={[{ position: 'absolute', right: 0, fontSize: 13, lineHeight: 16, fontWeight: '700' }, { color }, style]}>
      {text}
    </Animated.Text>
  );
}

/** A dot that swells into a ticked disc, with a little overshoot, once its rule is met. */
function Rule({ label, ok, index }: { label: string; ok: boolean; index: number }) {
  const c = usePalette();
  const t = useSharedValue(0);
  const first = useRef(true);
  useEffect(() => {
    const delay = first.current && ok ? 460 + index * 70 : 0;
    first.current = false;
    t.value = withDelay(
      delay,
      withTiming(ok ? 1 : 0, ok ? { duration: 340, easing: Easing.out(Easing.back(2.8)) } : { duration: 170, easing: Easing.out(Easing.quad) })
    );
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ok]);
  const disc = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(t.value, [0, 1], [c.faint, c.ok]),
    transform: [{ scale: interpolate(t.value, [0, 1], [0.34, 1]) }],
  }));
  const tick = useAnimatedStyle(() => ({ opacity: interpolate(t.value, [0.35, 0.9], [0, 1], Extrapolation.CLAMP) }));
  return (
    <View aria-label={`${label}: ${ok ? 'met' : 'not met yet'}`} className="w-1/2 h-[20px] flex-row items-center gap-[8px]">
      <Animated.View style={[{ width: 16, height: 16, borderRadius: 8, alignItems: 'center', justifyContent: 'center' }, disc]}>
        <Animated.View style={tick}>
          <Check size={10} color={c.onOk} strokeWidth={4} />
        </Animated.View>
      </Animated.View>
      <Text numberOfLines={1} className={`flex-1 text-[13px] ${ok ? 'text-foreground' : 'text-muted-foreground'}`}>
        {label}
      </Text>
    </View>
  );
}

const RULES_H = 60; // 12 gap + two 20pt rows + 8 between them

function StrengthMeter({ password, open }: { password: string; open: boolean }) {
  const c = usePalette();
  const { met, level } = strengthOf(password);
  const tone = useSharedValue(level || 1);
  const reveal = useSharedValue(open ? 1 : 0);
  useEffect(() => {
    if (level) tone.value = withTiming(level, { duration: 300 });
  }, [level, tone]);
  useEffect(() => {
    reveal.value = withTiming(open ? 1 : 0, { duration: 260, easing: Easing.out(Easing.cubic) });
  }, [open, reveal]);
  const rules = useAnimatedStyle(() => ({ height: reveal.value * RULES_H, opacity: reveal.value }));

  return (
    <View className="mt-[12px] px-[4px]">
      <View
        role="progressbar"
        aria-label="Password strength"
        aria-valuemin={0}
        aria-valuemax={LEVELS.length}
        aria-valuenow={level}
        aria-valuetext={level ? LEVELS[level - 1].label : 'Empty'}
        className="flex-row items-center gap-[10px]"
      >
        <View className="flex-1 flex-row gap-[5px]">
          {LEVELS.map((l, i) => (
            <Segment key={l.label} index={i} filled={i < level} tone={tone} />
          ))}
        </View>
        <View className="w-[46px] h-[16px]">
          {LEVELS.map((l, i) => (
            <Word key={l.label} text={l.label} color={c.dark ? l.bar : l.ink} active={level === i + 1} />
          ))}
        </View>
      </View>
      <Animated.View style={[{ overflow: 'hidden' }, rules]}>
        <View className="pt-[12px] flex-row flex-wrap gap-y-[8px]">
          {RULES.map((r, i) => (
            <Rule key={r.key} label={r.label} ok={met[i]} index={i} />
          ))}
        </View>
      </Animated.View>
    </View>
  );
}

// ─── Primary button: locked, ready, spinning, done ──────────────────────────

type Status = 'idle' | 'loading' | 'done';

// The highlight along the button's top edge, off while locked and on once it unlocks.
const SUBMIT_EDGE = [tint(ON_ACCENT, 0), tint(ON_ACCENT, 0.28)];

function Spinner() {
  const r = useSharedValue(0);
  useEffect(() => {
    r.value = withRepeat(withTiming(360, { duration: 800, easing: Easing.linear }), -1);
  }, [r]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  return <Animated.View style={[{ width: 20, height: 20, borderRadius: 10, borderWidth: 2.5, borderColor: tint(ON_ACCENT, 0.35), borderTopColor: ON_ACCENT }, style]} />;
}

function SubmitButton({ status, ready, onPress }: { status: Status; ready: boolean; onPress: () => void }) {
  const { t } = useLocale();
  const c = usePalette();
  const on = useSharedValue(ready ? 1 : 0);
  const scale = useSharedValue(1);
  const first = useRef(true);
  const done = status === 'done';

  useEffect(() => {
    on.value = withTiming(ready ? 1 : 0, { duration: 320, easing: Easing.out(Easing.cubic) });
    if (first.current) {
      first.current = false;
      return;
    }
    // A small swell tells the eye the button just woke up.
    if (ready) scale.value = withSequence(withTiming(1.035, { duration: 150, easing: Easing.out(Easing.quad) }), withTiming(1, { duration: 280, easing: Easing.out(Easing.back(2)) }));
  }, [ready, on, scale]);

  const box = useAnimatedStyle(() => ({
    backgroundColor: done ? SUCCESS : interpolateColor(on.value, [0, 1], [c.off, ACCENT]),
    borderTopColor: interpolateColor(on.value, [0, 1], SUBMIT_EDGE),
    shadowOpacity: 0.35 * on.value,
    transform: [{ scale: scale.value }],
  }));
  const text = useAnimatedStyle(() => ({ color: interpolateColor(on.value, [0, 1], [c.offText, ON_ACCENT]) }));
  // The arrow slides out from behind the label as the button unlocks.
  const arrow = useAnimatedStyle(() => ({ width: on.value * 26, opacity: on.value }));

  return (
    <Pressable
      role="button"
      aria-label={t('register_cta')}
      aria-busy={status === 'loading'}
      disabled={status !== 'idle'}
      onPress={onPress}
      testID="signUp"
      onPressIn={() => ready && (scale.value = withSpring(0.97, SPRING))}
      onPressOut={() => ready && (scale.value = withSpring(1, SPRING))}
    >
      <Animated.View style={[{ height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', borderTopWidth: 1 }, done ? { shadowColor: SUCCESS, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } } : { shadowColor: ACCENT, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } }, box]}>
        {status === 'idle' && (
          <Animated.View entering={FadeIn.duration(150)} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Animated.Text style={[{ fontSize: 16, fontWeight: '600' }, text]}>{t('register_cta')}</Animated.Text>
            <Animated.View style={[{ height: 18, overflow: 'hidden', alignItems: 'flex-end' }, arrow]}>
              <ArrowRight size={18} color={ON_ACCENT} strokeWidth={2.4} />
            </Animated.View>
          </Animated.View>
        )}
        {status === 'loading' && <Spinner />}
        {done && (
          <Animated.View entering={ZoomIn.duration(260)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Check size={20} color="#fff" strokeWidth={3} />
            <Text className="text-white text-[16px] font-semibold">{t('register_done')}</Text>
          </Animated.View>
        )}
      </Animated.View>
    </Pressable>
  );
}

// ─── Screen ─────────────────────────────────────────────────────────────────

type Errors = { name?: string; email?: string; password?: string };

export default function SignUpScreen({ data = SAMPLE, on = {}, header, chrome = {} }: Props) {
  const { t } = useLocale();
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const { width } = useWindowDimensions();
  const [name, setName] = useState(data.name);
  const [email, setEmail] = useState(data.email);
  const [password, setPassword] = useState(data.password);
  const [show, setShow] = useState(false);
  const [errors, setErrors] = useState<Errors>({});
  const [nudge, setNudge] = useState(0);
  const [passwordFocused, setPasswordFocused] = useState(false);
  const [status, setStatus] = useState<Status>('idle');
  const emailRef = useRef<ComponentRef<typeof TextInput>>(null);
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);

  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const nameValid = name.trim().length >= 2;
  const emailValid = EMAIL_RE.test(email.trim());
  const passwordValid = strengthOf(password).score >= STRONG_ENOUGH;
  const ready = nameValid && emailValid && passwordValid;

  const clear = (field: keyof Errors) => setErrors((e) => (e[field] ? { ...e, [field]: undefined } : e));
  const flag = (field: keyof Errors, message: string | undefined) => setErrors((e) => ({ ...e, [field]: message }));

  // The button looks locked but still takes a tap, which points at whatever is missing.
  // For a hard lock instead, pass `disabled={!ready}` to the Pressable in SubmitButton.
  const explain = () => {
    const next: Errors = {
      name: nameValid ? undefined : t('name_invalid'),
      email: emailValid ? undefined : t('email_invalid'),
      password: passwordValid ? undefined : t('password_min'),
    };
    setErrors(next);
    setNudge((n) => n + 1);
  };

  const submit = () => {
    if (!ready) return explain();
    setErrors({});
    setStatus('loading');
    // The app's sign-up call, or a short wait on its own. The reset is only here so the preview can be replayed.
    act(on.signUp, { name: name.trim(), email: email.trim(), password }, 1300).then(
      () => {
        setStatus('done');
        timers.current.push(setTimeout(() => setStatus('idle'), 2000));
      },
      (e) => {
        setStatus('idle');
        const message = messageOf(e);
        flag(/password/i.test(message) ? 'password' : 'email', message);
      }
    );
  };

  const comingSoon = () => Alert.alert(t('app_name'), t('coming_soon'));

  const enter = (i: number) => FadeInDown.delay(40 + i * 55).duration(420);

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1 bg-background">
      <HeaderBand width={width} top={insets.top} />

      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerClassName="grow px-[24px]" contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 16 }}
      >
        {/* Top bar: back on the left, a compact brand mark on the right */}
        <Animated.View entering={enter(0)} style={{ height: 44, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Tap label="Back" to={0.9} onPress={() => on.back?.()} testID="back">
            <View className="w-[40px] h-[40px] rounded-[20px] border items-center justify-center bg-muted border-border">
              <ChevronLeft size={22} color={c.fg} strokeWidth={2.2} style={{ marginLeft: -2 }} />
            </View>
          </Tap>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <View
              role="img"
              aria-label="App logo"
              className="w-[36px] h-[36px] rounded-[12px] items-center justify-center shadow-[0px_6px_12px_rgba(0,0,0,0.4)] border-t" style={{ backgroundColor: ACCENT, shadowColor: ACCENT, borderTopColor: tint(ON_ACCENT, 0.35) }}
            >
              {/* app mark */}
              <Svg width={17} height={17} viewBox="0 0 24 24">
                <Path fill={ON_ACCENT} d="M4 4h7v7H4zM13 4h7v7h-4l-3-3zM4 13h3l4 4v3H4zM13 13h7v7h-7z" />
              </Svg>
            </View>
            {header}
          </View>
        </Animated.View>

        <Animated.View entering={enter(1)} style={{ marginTop: 20 }}>
          <Text role="heading" className="text-[30px] leading-[36px] font-bold tracking-[-0.8px] text-foreground">
            {t('register_title')}
          </Text>
          <Text className="mt-[6px] text-[15.5px] leading-[22px] text-muted-foreground">{t('tagline')}</Text>
        </Animated.View>

        {/* Form */}
        <Animated.View entering={enter(2)} style={{ marginTop: 26, gap: 12 }}>
          <Field
            label={t('name')}
            value={name}
            onChangeText={(v) => {
              setName(v);
              clear('name');
            }}
            onFocusChange={(focused) => !focused && flag('name', nameValid ? undefined : t('name_invalid'))}
            valid={nameValid}
            error={errors.name}
            nudge={nudge}
            autoCapitalize="words"
            autoComplete="name"
            textContentType="name"
            returnKeyType="next"
            onSubmitEditing={() => emailRef.current?.focus()}
          />
          <Field
            inputRef={emailRef}
            label={t('email')}
            value={email}
            onChangeText={(v) => {
              setEmail(v);
              clear('email');
            }}
            // Checked when the field is left, never while the address is still being typed.
            onFocusChange={(focused) => !focused && flag('email', email.trim() && !emailValid ? t('email_invalid') : undefined)}
            valid={emailValid}
            error={errors.email}
            nudge={nudge}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
          />
          <View>
            <Field
              inputRef={passwordRef}
              label={t('password')}
              value={password}
              onChangeText={(v) => {
                setPassword(v);
                clear('password');
              }}
              onFocusChange={setPasswordFocused}
              error={errors.password}
              nudge={nudge}
              secureTextEntry={!show}
              autoCapitalize="none"
              autoComplete="new-password"
              textContentType="newPassword"
              returnKeyType="go"
              onSubmitEditing={submit}
              trailing={
                <Pressable role="button" aria-label={show ? 'Hide password' : 'Show password'} onPress={() => setShow((s) => !s)} hitSlop={10}>
                  <Animated.View key={show ? 'on' : 'off'} entering={ZoomIn.duration(160)}>
                    {show ? <EyeOff size={20} color={c.muted} /> : <Eye size={20} color={c.muted} />}
                  </Animated.View>
                </Pressable>
              }
            />
            {/* The rules stay out of the way until the password is in play */}
            <StrengthMeter password={password} open={passwordFocused || password.length > 0} />
          </View>
        </Animated.View>

        <Animated.View entering={enter(3)} style={{ marginTop: 20 }}>
          <SubmitButton status={status} ready={ready} onPress={submit} />
        </Animated.View>

        {/* Alternatives (placeholders — the app has no OAuth backend yet) */}
        <Animated.View entering={enter(4)} style={{ marginTop: 22, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View className="flex-1 h-px bg-border" />
          <Text className="text-[13px] text-muted-foreground">{t('or')}</Text>
          <View className="flex-1 h-px bg-border" />
        </Animated.View>

        <Animated.View entering={enter(5)} style={{ marginTop: 18, flexDirection: 'row', gap: 12 }}>
          {[
            { label: 'Apple', logo: <AppleLogo color={c.fg} /> },
            // Stage 0022: wired to the app's Google sign-in when provided.
            { label: 'Google', logo: <GoogleLogo />, onPress: on.googleSignIn ?? comingSoon },
          ].map((s) => (
            <Tap key={s.label} label={`Sign up with ${s.label}`} onPress={s.onPress ?? comingSoon} to={0.96} style={{ flex: 1 }}>
              <View className="h-[52px] rounded-[16px] border-[1.5px] flex-row items-center justify-center gap-[9px] border-border bg-muted">
                {s.logo}
                <Text className="text-[15px] font-semibold text-foreground">{s.label}</Text>
              </View>
            </Tap>
          ))}
        </Animated.View>

        <View className="flex-1 min-h-[20px]" />

        <Animated.View entering={enter(6)} style={{ flexDirection: 'row', justifyContent: 'center', gap: 5 }}>
          <Text className="text-[15px] text-muted-foreground">{t('have_account')}</Text>
          <Pressable role="link" aria-label={t('login')} hitSlop={8} onPress={() => on.signIn?.()} testID="signIn">
            <Text className="text-[15px] font-bold text-foreground">{t('login')}</Text>
          </Pressable>
        </Animated.View>
      </ScrollView>
    </KeyboardAvoidingView>
  );
}

// ─── Kit ────────────────────────────────────────────────────────────────────
// Pieces every connected screen shares, the same in each (src/patterns/_kit).

// ─── kit: Contract 1.0 ───
/**
 * Runs the app's handler for an action and waits for it. With no handler (the catalog preview, or an action the
 * app has not wired), it waits `ms` instead, so the screen's own loading state still plays. Rejects with the
 * handler's error, for the screen to show.
 */
function act<P>(handler: ((params: P) => unknown) | undefined, params: P, ms = 0): Promise<void> {
  if (handler) return Promise.resolve(handler(params)).then(() => undefined);
  return new Promise((resolve) => setTimeout(resolve, ms));
}

/** An error's message, for a screen's error state. */
function messageOf(error: unknown): string {
  return error instanceof Error ? error.message : typeof error === 'string' ? error : 'Something went wrong. Try again.';
}

// ─── end kit: Contract ───

// ─── kit: Tap 1.1 ───
const TAP_SPRING = { damping: 18, stiffness: 260, mass: 0.7 };

/** Springs to `to` while pressed. `label` is what a screen reader says; `testID` names the action it starts. */
function Tap({
  children,
  label,
  onPress,
  to = 0.92,
  role = 'button',
  disabled,
  hitSlop = 6,
  style,
  testID,
}: {
  children: ReactNode;
  label: string;
  onPress?: () => void;
  to?: number;
  role?: 'button' | 'link' | 'tab' | 'checkbox' | 'radio' | 'switch';
  disabled?: boolean;
  hitSlop?: number;
  style?: StyleProp<ViewStyle>;
  testID?: string;
}) {
  const scale = useSharedValue(1);
  const pressed = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Pressable
      role={role}
      aria-label={label}
      aria-disabled={disabled || undefined}
      disabled={disabled}
      onPress={onPress}
      hitSlop={hitSlop}
      onPressIn={() => (scale.value = withSpring(to, TAP_SPRING))}
      onPressOut={() => (scale.value = withSpring(1, TAP_SPRING))}
      style={style}
      testID={testID}
    >
      <Animated.View style={pressed}>{children}</Animated.View>
    </Pressable>
  );
}
