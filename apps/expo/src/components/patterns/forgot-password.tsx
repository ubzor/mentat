import { useEffect, useRef, useState, type ComponentRef, type ReactNode, type Ref } from 'react';
import {
  KeyboardAvoidingView,
  Platform,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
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
  useAnimatedProps,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import { LinearGradient } from 'expo-linear-gradient';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { ArrowLeft, ArrowRight, Check, ChevronLeft, RotateCw } from 'lucide-react-native';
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
function spin(hex: string, deg: number, light = 0, sat = 0) {
  const n = parseInt(hex.slice(1), 16);
  const r = ((n >> 16) & 255) / 255;
  const g = ((n >> 8) & 255) / 255;
  const b = (n & 255) / 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  const s = Math.min(1, Math.max(0, (d === 0 ? 0 : d / (1 - Math.abs(max + min - 1))) + sat));
  const l = Math.min(1, Math.max(0, (max + min) / 2 + light));
  const h0 = d === 0 ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4;
  const h = (((h0 * 60 + deg) % 360) + 360) % 360;
  const a = s * Math.min(l, 1 - l);
  const f = (m: number) => {
    const k = (m + h / 30) % 12;
    return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1)))).toString(16).padStart(2, '0');
  };
  return `#${f(0)}${f(8)}${f(4)}`.toUpperCase();
}

/** `hex` with its hue turned by `deg` and saturation moved by `sat`, at an exact HSL `lightness` (0 to 1). */
function tone(hex: string, deg: number, lightness: number, sat = 0) {
  const n = parseInt(hex.slice(1), 16);
  const r = (n >> 16) & 255; const g = (n >> 8) & 255; const b = n & 255;
  return spin(hex, deg, lightness - (Math.max(r, g, b) + Math.min(r, g, b)) / 510, sat);
}

// ─── Constants ──────────────────────────────────────────────────────────────

const RESEND_SECONDS = 30; // wait before the link can be sent again
const SEND_MS = 1300; // stands in for the network call

/** maya.patel@example.com becomes m•••@example.com, enough to recognise without showing it in full. */
function maskEmail(email: string) {
  const [name, domain] = email.trim().split('@');
  return `${name.slice(0, 1)}•••@${domain}`;
}
const clock = (s: number) => `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;

// ─── Contract ───────────────────────────────────────────────────────────────
// What the screen shows (Data) and what it can do (Actions). On its own it runs on SAMPLE and its actions only
// animate; an app passes its own data and handlers (src/patterns/AUTHORING.md, section 6a).

export type Data = {
  /** The address the field starts with (the one typed on sign-in, or the signed-in person's). */
  email?: string;
};
export type Actions = {
  /** Send the reset link; also used to send it again. */
  sendLink?: (p: { email: string }) => void | Promise<void>;
  back?: () => void;
  openSignIn?: () => void;
};
type Props = { data?: Data; on?: Actions; chrome?: { tabBar?: boolean } };

const SAMPLE: Data = { email: '' };

// ─── Palette ────────────────────────────────────────────────────────────────

const SUCCESS = '#16A34A';
const SPRING = { damping: 16, stiffness: 200, mass: 0.7 };
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const TABULAR = { fontVariant: ['tabular-nums' as const] };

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
    error: dark ? '#FF6B6B' : '#E5484D',
    link: dark ? ACCENT_DARK : ACCENT,
    ok: dark ? '#34D399' : '#047857',
    off: dark ? '#17191F' : '#E3E8F1',
    offText: dark ? '#626B7C' : '#98A2B6',
    // Illustration
    disc: dark ? tone(ACCENT, 2, 0.143, -0.274) : tone(ACCENT, 2, 0.931),
    ring: dark ? ACCENT_DARK : ACCENT,
    shackle: dark ? tone(ACCENT, 1.5, 0.831) : tone(ACCENT, 3.5, 0.284, -0.248),
    glow: dark ? 0.36 : 0.14,
    ripple: dark ? ACCENT_DARK : SUCCESS,
  };
}

// ─── Small pieces ───────────────────────────────────────────────────────────

/** Left, right, settle: the "not yet" gesture. */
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

// ─── Illustration: a padlock that becomes a sealed, ticked envelope ─────────

const AnimatedPath = Animated.createAnimatedComponent(Path);

const STAGE = 168;
const LOCK = { w: 66, h: 54, r: 17 };
const MAIL = { w: 94, h: 66, r: 15 };
const LOCK_DROP = 13; // the lock body sits low so body plus shackle are centred together
const TICK_LEN = 14;
const GLOW = 360;
const DISC = 136;

/** A ring that breathes slowly, each one a little out of step with the next. */
function Halo({ size, delay, opacity }: { size: number; delay: number; opacity: number }) {
  const c = usePalette();
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withDelay(delay, withRepeat(withTiming(1, { duration: 2400, easing: Easing.inOut(Easing.sin) }), -1, true));
  }, [delay, t]);
  const style = useAnimatedStyle(() => ({
    opacity: interpolate(t.value, [0, 1], [opacity, opacity * 0.35]),
    transform: [{ scale: interpolate(t.value, [0, 1], [1, 1.07]) }],
  }));
  const offset = (STAGE - size) / 2;
  return (
    <Animated.View
      style={[{ position: 'absolute', borderWidth: 1.5 }, { left: offset, top: offset, width: size, height: size, borderRadius: size / 2, borderColor: c.ring }, style]}
    />
  );
}

function Illustration({ sent, pulse }: { sent: boolean; pulse: number }) {
  const c = usePalette();
  const rock = useSharedValue(-1);
  const open = useSharedValue(0); // the shackle pops up
  const morph = useSharedValue(0); // lock body widens into the envelope
  const badge = useSharedValue(0);
  const tick = useSharedValue(0);
  const ripple = useSharedValue(0);

  useEffect(() => {
    rock.value = withRepeat(withTiming(1, { duration: 1900, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [rock]);

  useEffect(() => {
    if (sent) {
      open.value = withTiming(1, { duration: 200, easing: Easing.out(Easing.back(2.5)) });
      morph.value = withDelay(170, withTiming(1, { duration: 460, easing: Easing.inOut(Easing.cubic) }));
      badge.value = withDelay(540, withTiming(1, { duration: 320, easing: Easing.out(Easing.back(2.2)) }));
      tick.value = withDelay(740, withTiming(1, { duration: 300, easing: Easing.out(Easing.cubic) }));
      ripple.value = 0;
      ripple.value = withDelay(480, withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) }));
    } else {
      // Back the way it came: tick and badge go first, then the envelope folds back and the shackle clicks shut.
      tick.value = withTiming(0, { duration: 120 });
      badge.value = withTiming(0, { duration: 160 });
      morph.value = withDelay(80, withTiming(0, { duration: 380, easing: Easing.inOut(Easing.cubic) }));
      open.value = withDelay(400, withTiming(0, { duration: 220, easing: Easing.out(Easing.back(2)) }));
    }
  }, [sent, open, morph, badge, tick, ripple]);

  // A resend replays the confirmation: the badge dips, the tick redraws, a ring goes out.
  useEffect(() => {
    if (!pulse) return;
    badge.value = withSequence(withTiming(0.8, { duration: 110 }), withTiming(1, { duration: 300, easing: Easing.out(Easing.back(3)) }));
    tick.value = 0;
    tick.value = withDelay(140, withTiming(1, { duration: 300, easing: Easing.out(Easing.cubic) }));
    ripple.value = 0;
    ripple.value = withTiming(1, { duration: 900, easing: Easing.out(Easing.cubic) });
  }, [pulse, badge, tick, ripple]);

  // The lock rocks on its shackle; the envelope only floats.
  const sway = useAnimatedStyle(() => ({
    transform: [{ translateY: rock.value * 2.5 * morph.value }, { rotate: `${rock.value * 4 * (1 - morph.value)}deg` }],
  }));
  const body = useAnimatedStyle(() => ({
    width: interpolate(morph.value, [0, 1], [LOCK.w, MAIL.w]),
    height: interpolate(morph.value, [0, 1], [LOCK.h, MAIL.h]),
    borderRadius: interpolate(morph.value, [0, 1], [LOCK.r, MAIL.r]),
    transform: [{ translateY: interpolate(morph.value, [0, 1], [LOCK_DROP, 0]) }],
  }));
  const face = useAnimatedStyle(() => ({ borderRadius: interpolate(morph.value, [0, 1], [LOCK.r, MAIL.r]) }));
  const shackle = useAnimatedStyle(() => ({
    opacity: interpolate(morph.value, [0.35, 0.75], [1, 0], Extrapolation.CLAMP),
    transform: [{ translateY: -7 * open.value + 40 * morph.value }],
  }));
  const keyhole = useAnimatedStyle(() => ({
    opacity: interpolate(morph.value, [0, 0.4], [1, 0], Extrapolation.CLAMP),
    transform: [{ scale: interpolate(morph.value, [0, 0.4], [1, 0.6], Extrapolation.CLAMP) }],
  }));
  const flap = useAnimatedStyle(() => ({
    opacity: interpolate(morph.value, [0.55, 1], [0, 1], Extrapolation.CLAMP),
    transform: [{ translateY: interpolate(morph.value, [0.55, 1], [-6, 0], Extrapolation.CLAMP) }],
  }));
  const badgeStyle = useAnimatedStyle(() => ({
    opacity: interpolate(badge.value, [0, 0.3], [0, 1], Extrapolation.CLAMP),
    transform: [{ scale: badge.value }],
  }));
  const tickProps = useAnimatedProps(() => ({ strokeDashoffset: TICK_LEN * (1 - tick.value) }));
  const rippleStyle = useAnimatedStyle(() => ({
    opacity: interpolate(ripple.value, [0, 0.15, 1], [0, 0.55, 0]),
    transform: [{ scale: interpolate(ripple.value, [0, 1], [0.8, 1.55]) }],
  }));

  return (
    <View
      role="img"
      aria-label={sent ? 'An envelope with a tick: the reset link is on its way' : 'A closed padlock'}
      className="w-[168px] h-[168px] self-center"
    >
      {/* A wash of the accent behind everything, fading into the page */}
      <View className="absolute left-[-96px] top-[-96px]" style={{ pointerEvents: 'none' }}>
        <Svg width={GLOW} height={GLOW}>
          <Defs>
            <RadialGradient id="forgot-glow" cx="50%" cy="50%" r="50%">
              <Stop offset="0" stopColor={ACCENT} stopOpacity={c.glow} />
              <Stop offset="1" stopColor={ACCENT} stopOpacity={0} />
            </RadialGradient>
          </Defs>
          <Rect width={GLOW} height={GLOW} fill="url(#forgot-glow)" />
        </Svg>
      </View>

      <Halo size={204} delay={500} opacity={c.dark ? 0.2 : 0.16} />
      <Halo size={170} delay={0} opacity={c.dark ? 0.38 : 0.32} />
      <Animated.View style={[{ position: 'absolute', left: (STAGE - DISC) / 2, top: (STAGE - DISC) / 2, width: DISC, height: DISC, borderRadius: DISC / 2 }, { borderWidth: 2 }, { borderColor: c.ripple }, rippleStyle]} />
      <View className="absolute left-[16px] top-[16px] w-[136px] h-[136px] rounded-[68px]" style={{ backgroundColor: c.disc }} />

      <Animated.View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }, sway]}>
        {/* Shackle: drawn first so its legs disappear into the body */}
        <Animated.View style={[{ position: 'absolute', left: (STAGE - 46) / 2, top: 41 }, shackle]}>
          <Svg width={46} height={40}>
            <Path d="M9 40 V21 a14 14 0 0 1 28 0 V40" stroke={c.shackle} strokeWidth={8.5} strokeLinecap="round" fill="none" />
          </Svg>
        </Animated.View>

        <Animated.View style={[{ backgroundColor: ACCENT, shadowColor: ACCENT, shadowOpacity: c.dark ? 0.55 : 0.38, shadowRadius: 18, shadowOffset: { width: 0, height: 10 } }, body]}>
          <Animated.View style={[StyleSheet.absoluteFill, { overflow: 'hidden', borderTopWidth: 1, borderTopColor: tint(ON_ACCENT, 0.4) }, face]}>
            <LinearGradient colors={[spin(ACCENT, -2.5, 0.147), ACCENT, spin(ACCENT, 1.5, -0.1, -0.091)]} start={{ x: 0.1, y: 0 }} end={{ x: 0.9, y: 1 }} style={StyleSheet.absoluteFill} />
            <Animated.View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }, keyhole]}>
              <View className="w-[13px] h-[13px] rounded-[6.5px]" style={{ backgroundColor: ON_ACCENT }} />
              <View className="w-[5px] h-[11px] rounded-[2.5px] mt-[-3px]" style={{ backgroundColor: ON_ACCENT }} />
            </Animated.View>
            <Animated.View style={[StyleSheet.absoluteFill, { alignItems: 'center', justifyContent: 'center' }, flap]}>
              <Svg width={MAIL.w} height={MAIL.h}>
                <Path d="M7 59 L34 38 M87 59 L60 38" stroke={ON_ACCENT} strokeOpacity={0.4} strokeWidth={2.5} strokeLinecap="round" fill="none" />
                <Path d="M6 11 L42 38 Q47 41.5 52 38 L88 11" stroke={ON_ACCENT} strokeOpacity={0.95} strokeWidth={3} strokeLinecap="round" strokeLinejoin="round" fill="none" />
              </Svg>
            </Animated.View>
          </Animated.View>
        </Animated.View>

        {/* The badge cuts into the envelope's corner with a ring of the disc colour */}
        <Animated.View style={[{ position: 'absolute', left: 107, top: 93, width: 38, height: 38, borderRadius: 19, backgroundColor: SUCCESS, borderWidth: 3.5, alignItems: 'center', justifyContent: 'center' }, { borderColor: c.disc }, badgeStyle]}>
          <Svg width={18} height={18} viewBox="0 0 16 16">
            <AnimatedPath
              d="M3.4 8.4 6.6 11.5 12.6 4.9"
              stroke="#FFFFFF"
              strokeWidth={2.2}
              strokeLinecap="round"
              strokeLinejoin="round"
              strokeDasharray={`${TICK_LEN} ${TICK_LEN * 2}`}
              animatedProps={tickProps}
              fill="none"
            />
          </Svg>
        </Animated.View>
      </Animated.View>
    </View>
  );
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
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
  onFocusChange?: (focused: boolean) => void;
} & Omit<TextInputProps, 'value' | 'onChangeText' | 'onFocus' | 'onBlur'>;

function Field({ label, value, onChangeText, error, nudge = 0, valid, inputRef, onFocusChange, ...input }: FieldProps) {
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
        {valid && (
          <Animated.View entering={ZoomIn.duration(220)} style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: ACCENT, alignItems: 'center', justifyContent: 'center' }}>
            <Check size={13} color={ON_ACCENT} strokeWidth={3} />
          </Animated.View>
        )}
      </Animated.View>
      {error ? (
        <Animated.Text entering={FadeInDown.duration(180)} role="alert" style={[{ fontSize: 13, marginTop: 6, marginLeft: 4 }, { color: c.error }]}>
          {error}
        </Animated.Text>
      ) : null}
    </Animated.View>
  );
}

// ─── Primary button: locked, ready, spinning ────────────────────────────────

function Spinner() {
  const r = useSharedValue(0);
  useEffect(() => {
    r.value = withRepeat(withTiming(360, { duration: 800, easing: Easing.linear }), -1);
  }, [r]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  return <Animated.View style={[{ width: 20, height: 20, borderRadius: 10, borderWidth: 2.5, borderColor: tint(ON_ACCENT, 0.35), borderTopColor: ON_ACCENT }, style]} />;
}

function PrimaryButton({ label, icon, busy = false, ready = true, onPress, testID }: { label: string; icon: ReactNode; busy?: boolean; ready?: boolean; onPress?: () => void; testID?: string }) {
  const c = usePalette();
  const on = useSharedValue(ready ? 1 : 0);
  const scale = useSharedValue(1);
  const first = useRef(true);

  useEffect(() => {
    on.value = withTiming(ready ? 1 : 0, { duration: 320, easing: Easing.out(Easing.cubic) });
    if (first.current) {
      first.current = false;
      return;
    }
    // A small swell tells the eye the button just woke up.
    if (ready) scale.value = withSequence(withTiming(1.035, { duration: 150, easing: Easing.out(Easing.quad) }), withTiming(1, { duration: 280, easing: Easing.out(Easing.back(2)) }));
  }, [ready, on, scale]);

  // The highlight on the button's top edge, faded in with the fill.
  const edge = [tint(ON_ACCENT, 0), tint(ON_ACCENT, 0.28)];
  const box = useAnimatedStyle(() => ({
    backgroundColor: interpolateColor(on.value, [0, 1], [c.off, ACCENT]),
    borderTopColor: interpolateColor(on.value, [0, 1], edge),
    shadowOpacity: 0.35 * on.value,
    transform: [{ scale: scale.value }],
  }));
  const text = useAnimatedStyle(() => ({ color: interpolateColor(on.value, [0, 1], [c.offText, ON_ACCENT]) }));
  // The arrow slides out from behind the label as the button unlocks.
  const arrow = useAnimatedStyle(() => ({ width: on.value * 26, opacity: on.value }));

  return (
    <Pressable
      role="button"
      aria-label={label}
      aria-busy={busy}
      disabled={busy}
      onPress={onPress}
      testID={testID}
      onPressIn={() => ready && (scale.value = withSpring(0.97, SPRING))}
      onPressOut={() => ready && (scale.value = withSpring(1, SPRING))}
    >
      <Animated.View style={[{ height: 56, borderRadius: 16, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', shadowColor: ACCENT, shadowRadius: 16, shadowOffset: { width: 0, height: 8 }, borderTopWidth: 1 }, box]}>
        {busy ? (
          <Spinner />
        ) : (
          <Animated.View entering={FadeIn.duration(150)} style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Animated.Text style={[{ fontSize: 16, fontWeight: '600' }, text]}>{label}</Animated.Text>
            <Animated.View style={[{ height: 18, overflow: 'hidden', alignItems: 'flex-end' }, arrow]}>{icon}</Animated.View>
          </Animated.View>
        )}
      </Animated.View>
    </Pressable>
  );
}

// ─── Resend: a draining ring, then a link, then a short "Sent again" ────────

const AnimatedCircle = Animated.createAnimatedComponent(Circle);
const DIAL = 18;
const DIAL_R = 7;
const DIAL_LEN = 2 * Math.PI * DIAL_R;

function Dial({ left }: { left: number }) {
  const c = usePalette();
  // Picks up from wherever the countdown is, so it can mount part way through.
  const t = useSharedValue(left / RESEND_SECONDS);
  useEffect(() => {
    t.value = withTiming(0, { duration: left * 1000, easing: Easing.linear });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  const arc = useAnimatedProps(() => ({ strokeDashoffset: DIAL_LEN * (1 - t.value) }));
  return (
    <Svg width={DIAL} height={DIAL} style={{ transform: [{ rotate: '-90deg' }] }}>
      <Circle cx={DIAL / 2} cy={DIAL / 2} r={DIAL_R} stroke={c.border} strokeWidth={2} fill="none" />
      <AnimatedCircle cx={DIAL / 2} cy={DIAL / 2} r={DIAL_R} stroke={c.link} strokeWidth={2} strokeLinecap="round" strokeDasharray={`${DIAL_LEN} ${DIAL_LEN * 2}`} animatedProps={arc} fill="none" />
    </Svg>
  );
}

function ResendRow({ left, again, onResend }: { left: number; again: boolean; onResend: () => void }) {
  const { t } = useLocale();
  const c = usePalette();
  return (
    <View aria-live="polite" className="h-[40px] items-center justify-center">
      {again ? (
        <Animated.View key="again" entering={FadeIn.duration(200)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Animated.View entering={ZoomIn.duration(260)} style={{ width: 18, height: 18, borderRadius: 9, backgroundColor: SUCCESS, alignItems: 'center', justifyContent: 'center' }}>
            <Check size={11} color="#FFFFFF" strokeWidth={3.5} />
          </Animated.View>
          <Text className="text-[15px] font-semibold text-[#047857] dark:text-[#34D399]">{t('sent_again')}</Text>
        </Animated.View>
      ) : left > 0 ? (
        <Animated.View key="wait" entering={FadeIn.duration(200)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Dial left={left} />
          <Text className="text-[15px] text-muted-foreground">
            {t('resend_in')} <Text className="font-semibold text-foreground" style={TABULAR}>{clock(left)}</Text>
          </Text>
        </Animated.View>
      ) : (
        <Animated.View key="ready" entering={FadeIn.duration(200)}>
          <Tap label={t('forgot_resend')} to={0.96} onPress={onResend}>
            <View className="flex-row items-center gap-[8px] h-[40px] px-[10px]">
              <RotateCw size={15} color={c.link} strokeWidth={2.4} />
              <Text className="text-[15px] font-semibold" style={{ color: c.link }}>{t('forgot_resend')}</Text>
            </View>
          </Tap>
        </Animated.View>
      )}
    </View>
  );
}

// ─── Screen ─────────────────────────────────────────────────────────────────

type Step = 'request' | 'sent';

export default function ForgotPasswordScreen({ data = SAMPLE, on = {}, chrome = {} }: Props) {
  const { t } = useLocale();
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState(data.email ?? '');
  const [error, setError] = useState<string | null>(null);
  const [nudge, setNudge] = useState(0);
  const [busy, setBusy] = useState(false);
  // `art` flips at once so the illustration starts moving; `step` follows once the old content has faded out.
  const [art, setArt] = useState<Step>('request');
  const [step, setStep] = useState<Step>('request');
  const [left, setLeft] = useState(RESEND_SECONDS);
  const [again, setAgain] = useState(false);
  const [pulse, setPulse] = useState(0);
  const [resendError, setResendError] = useState<string | null>(null);
  const inputRef = useRef<ComponentRef<typeof TextInput>>(null);
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  const fade = useSharedValue(1);
  const shift = useSharedValue(0);
  const swap = useAnimatedStyle(() => ({ opacity: fade.value, transform: [{ translateX: shift.value }] }));

  const later = (fn: () => void, ms: number) => timers.current.push(setTimeout(fn, ms));
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  // One tick a second while the sent step is showing.
  useEffect(() => {
    if (step !== 'sent' || left <= 0) return;
    const id = setTimeout(() => setLeft((l) => l - 1), 1000);
    return () => clearTimeout(id);
  }, [step, left]);

  const emailValid = EMAIL_RE.test(email.trim());

  /** Old content slides out one way, new content arrives from the other. */
  const go = (next: Step) => {
    const dir = next === 'sent' ? 1 : -1;
    setArt(next);
    fade.value = withTiming(0, { duration: 160 });
    shift.value = withTiming(-18 * dir, { duration: 160, easing: Easing.in(Easing.quad) });
    later(() => {
      setStep(next);
      setBusy(false);
      setAgain(false);
      setResendError(null);
      setLeft(RESEND_SECONDS);
      shift.value = 18 * dir;
      shift.value = withTiming(0, { duration: 360, easing: Easing.out(Easing.cubic) });
      fade.value = withTiming(1, { duration: 300 });
      if (next === 'request') later(() => inputRef.current?.focus(), 380);
    }, 170);
  };

  const submit = () => {
    if (!emailValid) {
      setError(email.trim() ? t('email_invalid') : t('email_required'));
      setNudge((n) => n + 1);
      return;
    }
    setError(null);
    setBusy(true);
    inputRef.current?.blur();
    // Moves on whether or not the address has an account.
    act(on.sendLink, { email: email.trim() }, SEND_MS).then(
      () => go('sent'),
      (e) => {
        setBusy(false);
        setError(messageOf(e));
        setNudge((n) => n + 1);
      }
    );
  };

  const resend = () => {
    setResendError(null);
    act(on.sendLink, { email: email.trim() }).then(
      () => {
        setLeft(RESEND_SECONDS);
        setAgain(true);
        setPulse((p) => p + 1);
        later(() => setAgain(false), 2200);
      },
      (e) => setResendError(messageOf(e))
    );
  };

  const enter = (i: number) => FadeInDown.delay(40 + i * 60).duration(420);

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1 bg-background">
      <ScrollView
        keyboardShouldPersistTaps="handled"
        showsVerticalScrollIndicator={false}
        contentContainerClassName="grow px-[24px]" contentContainerStyle={{ paddingTop: insets.top + 8, paddingBottom: insets.bottom + 8 }}
      >
        {/* The illustration comes first in the tree so its glow sits under the back button */}
        <Animated.View entering={FadeIn.duration(420)} style={{ marginTop: 44 + 38 }}>
          <Illustration sent={art === 'sent'} pulse={pulse} />
        </Animated.View>

        <Animated.View entering={enter(0)} style={[{ position: 'absolute', left: 24, height: 44, justifyContent: 'center' }, { top: insets.top + 8 }]}>
          <Tap label="Back" to={0.9} onPress={on.back} testID="back">
            <View className="w-[40px] h-[40px] rounded-[20px] border items-center justify-center bg-muted border-border">
              <ChevronLeft size={22} color={c.fg} strokeWidth={2.2} style={{ marginLeft: -2 }} />
            </View>
          </Tap>
        </Animated.View>

        {/* Everything under the illustration swaps in place between the two steps */}
        <Animated.View entering={enter(1)} style={{ marginTop: 36 }}>
          <Animated.View style={swap}>
            {step === 'request' ? (
              <View>
                <Text role="heading" className="text-[28px] leading-[34px] font-bold tracking-[-0.7px] text-center text-foreground">
                  {t('forgot_title')}
                </Text>
                <Text className="mt-[8px] text-[15.5px] leading-[22px] text-center text-muted-foreground">{t('forgot_sub')}</Text>

                <View className="mt-[28px]">
                  <Field
                    inputRef={inputRef}
                    label={t('email')}
                    value={email}
                    onChangeText={(v) => {
                      setEmail(v);
                      if (error) setError(null);
                    }}
                    // Checked when the field is left, never while the address is still being typed.
                    onFocusChange={(focused) => !focused && !busy && setError(email.trim() && !emailValid ? t('email_invalid') : null)}
                    valid={emailValid}
                    error={error}
                    nudge={nudge}
                    keyboardType="email-address"
                    autoCapitalize="none"
                    autoCorrect={false}
                    autoComplete="email"
                    textContentType="emailAddress"
                    returnKeyType="send"
                    onSubmitEditing={submit}
                  />
                </View>

                <View className="mt-[14px]">
                  <PrimaryButton label={t('forgot_cta')} icon={<ArrowRight size={18} color={ON_ACCENT} strokeWidth={2.4} />} busy={busy} ready={emailValid} onPress={submit} testID="sendLink" />
                </View>
              </View>
            ) : (
              <View>
                <Text role="heading" className="text-[28px] leading-[34px] font-bold tracking-[-0.7px] text-center text-foreground">
                  {t('forgot_sent')}
                </Text>
                <Text className="mt-[8px] text-[15.5px] leading-[22px] text-center text-muted-foreground">
                  {t('forgot_sent_body')} <Text className="font-semibold text-foreground">{maskEmail(email)}</Text>
                  {`\n${t('forgot_expires')}`}
                </Text>

                <View className="mt-[26px]">
                  <ResendRow left={left} again={again} onResend={resend} />
                  {resendError ? (
                    <Animated.Text entering={FadeInDown.duration(180)} role="alert" style={[{ fontSize: 13, textAlign: 'center', marginTop: 8 }, { color: c.error }]}>
                      {resendError}
                    </Animated.Text>
                  ) : null}
                </View>
                <Pressable role="button" aria-label={t('other_email')} onPress={() => go('request')} hitSlop={4} className="self-center h-[40px] px-[10px] justify-center">
                  <Text className="text-[15px] font-semibold text-foreground">{t('other_email')}</Text>
                </Pressable>
              </View>
            )}
          </Animated.View>
        </Animated.View>

        <View className="flex-1 min-h-[24px]" />

        {/* Quiet exits, the same in both steps */}
        <Animated.View entering={enter(2)}>
          <Pressable role="link" aria-label={t('back_to_login')} onPress={on.openSignIn} hitSlop={4} className="self-center mt-[6px] h-[44px] px-[10px] flex-row items-center gap-[7px]" testID="openSignIn">
            <ArrowLeft size={16} color={c.fg} strokeWidth={2.4} />
            <Text className="text-[15px] font-bold text-foreground">{t('back_to_login')}</Text>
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
