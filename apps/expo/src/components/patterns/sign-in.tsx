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
  type TextInputProps,
  type StyleProp,
  type ViewStyle,
} from 'react-native';
import { useAppScheme } from '@/store/theme';
import Animated, {
  Easing,
  FadeIn,
  FadeInDown,
  interpolate,
  interpolateColor,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withSequence,
  withSpring,
  withTiming,
  ZoomIn,
} from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Defs, Path, RadialGradient, Rect, Stop } from 'react-native-svg';
import { ArrowRight, Check, Eye, EyeOff, KeyRound } from 'lucide-react-native';
import { useLocale } from '@/i18n';

// ─── Brand ──────────────────────────────────────────────────────────────────
// The screen's accent. Every accent colour below derives from these, so changing them rebrands the screen.

const ACCENT = '#2563EB';
const ON_ACCENT = '#FFFFFF'; // text and icons on an accent fill
const SECONDARY = '#37BEDA'; // the second bloom behind the form

/** `hex` at `alpha` opacity, as rgba(). */
function tint(hex: string, alpha: number) {
  const n = parseInt(hex.slice(1), 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/** `hex` with its hue turned by `deg` degrees and its HSL lightness and saturation moved by `light` / `sat` (-1 to 1). */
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

// ─── Contract ───────────────────────────────────────────────────────────────
// What the screen shows (Data) and what it can do (Actions). On its own it runs on SAMPLE and its actions only
// animate; an app passes its own data and handlers (src/patterns/AUTHORING.md, section 6a).

/** The form opens empty, so there is nothing to load. */
export type Data = Record<string, never>;
export type Actions = {
  signIn?: (p: { email: string; password: string }) => void | Promise<void>;
  forgotPassword?: () => void;
  /** Create an account. */
  signUp?: () => void;
  /** Stage 0022 — the "Continue with Google" button (native Google sign-in). */
  googleSignIn?: () => void | Promise<void>;
};
type Props = { data?: Data; on?: Actions; chrome?: { tabBar?: boolean } };

const SAMPLE: Data = {};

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
    sub: dark ? '#A3A3A3' : '#737373',
    muted: dark ? '#8E8E93' : '#71717A',
    faint: dark ? '#5A5A60' : '#A1A1AA',
    field: dark ? '#141416' : '#FFFFFF',
    border: dark ? '#2A2A2E' : '#E4E4E7',
    error: dark ? '#FF6B6B' : '#E5484D',
  };
}

// ─── Background: two soft blooms drifting behind the brand mark ─────────────

function Bloom({ color, size, from, to, duration }: { color: string; size: number; from: [number, number]; to: [number, number]; duration: number }) {
  const t = useSharedValue(0);
  useEffect(() => {
    t.value = withRepeat(withTiming(1, { duration, easing: Easing.inOut(Easing.sin) }), -1, true);
  }, [duration, t]);
  const style = useAnimatedStyle(() => ({
    transform: [
      { translateX: interpolate(t.value, [0, 1], [from[0], to[0]]) },
      { translateY: interpolate(t.value, [0, 1], [from[1], to[1]]) },
      { scale: interpolate(t.value, [0, 1], [1, 1.15]) },
    ],
  }));
  const id = `bloom-${color.slice(1)}`;
  return (
    <Animated.View pointerEvents="none" style={[{ position: 'absolute' }, { width: size, height: size }, style]}>
      <Svg width={size} height={size}>
        <Defs>
          <RadialGradient id={id} cx="50%" cy="50%" r="50%">
            <Stop offset="0" stopColor={color} stopOpacity={0.55} />
            <Stop offset="1" stopColor={color} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width={size} height={size} fill={`url(#${id})`} />
      </Svg>
    </Animated.View>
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

// ─── A field whose label floats up on focus ─────────────────────────────────

type FieldProps = {
  label: string;
  value: string;
  onChangeText: (v: string) => void;
  error?: string | null;
  valid?: boolean;
  trailing?: ReactNode;
  inputRef?: Ref<ComponentRef<typeof TextInput>>;
} & Omit<TextInputProps, 'value' | 'onChangeText'>;

function Field({ label, value, onChangeText, error, valid, trailing, inputRef, ...input }: FieldProps) {
  const c = usePalette();
  const [focused, setFocused] = useState(false);
  const lift = useSharedValue(value ? 1 : 0);
  const ring = useSharedValue(0);

  useEffect(() => {
    lift.value = withTiming(focused || value ? 1 : 0, { duration: 180, easing: Easing.out(Easing.cubic) });
    ring.value = withTiming(focused ? 1 : 0, { duration: 180 });
  }, [focused, value, lift, ring]);

  const labelStyle = useAnimatedStyle(() => ({
    transform: [{ translateY: interpolate(lift.value, [0, 1], [0, -11]) }, { scale: interpolate(lift.value, [0, 1], [1, 0.8]) }],
  }));
  const boxStyle = useAnimatedStyle(() => ({
    borderColor: error ? c.error : interpolateColor(ring.value, [0, 1], [c.border, ACCENT]),
    shadowOpacity: ring.value * 0.18,
  }));

  return (
    <View>
      <Animated.View style={[{ height: 60, borderRadius: 16, borderWidth: 1.5, paddingHorizontal: 16, flexDirection: 'row', alignItems: 'center', shadowColor: ACCENT, shadowRadius: 10, shadowOffset: { width: 0, height: 0 } }, { backgroundColor: c.field }, boxStyle]}>
        <View className="flex-1 h-full justify-center">
          <Animated.Text pointerEvents="none" style={[{ position: 'absolute', left: 0, fontSize: 16, transformOrigin: 'left center' }, { color: focused ? ACCENT : c.muted }, labelStyle]}>
            {label}
          </Animated.Text>
          <TextInput
            ref={inputRef}
            {...input}
            value={value}
            onChangeText={onChangeText}
            onFocus={() => setFocused(true)}
            onBlur={() => setFocused(false)}
            aria-label={label}
            placeholderTextColor={c.faint}
            selectionColor={ACCENT}
            className={`pt-[18px] h-full text-[16px] text-foreground ${Platform.OS === 'web' ? 'outline-none' : ''}`}
          />
        </View>
        {valid && !trailing && (
          <Animated.View entering={ZoomIn.springify().damping(16).stiffness(100).mass(1)} style={{ width: 22, height: 22, borderRadius: 11, backgroundColor: ACCENT, alignItems: 'center', justifyContent: 'center' }}>
            <Check size={13} color={ON_ACCENT} strokeWidth={3} />
          </Animated.View>
        )}
        {trailing}
      </Animated.View>
      {error ? (
        <Animated.Text entering={FadeInDown.duration(180)} style={[{ fontSize: 13, marginTop: 6, marginLeft: 4 }, { color: c.error }]}>
          {error}
        </Animated.Text>
      ) : null}
    </View>
  );
}

// ─── Primary button: press, spin, tick ──────────────────────────────────────

type Status = 'idle' | 'loading' | 'done';

function Spinner() {
  const r = useSharedValue(0);
  useEffect(() => {
    r.value = withRepeat(withTiming(360, { duration: 800, easing: Easing.linear }), -1);
  }, [r]);
  const style = useAnimatedStyle(() => ({ transform: [{ rotate: `${r.value}deg` }] }));
  return <Animated.View style={[{ width: 20, height: 20, borderRadius: 10, borderWidth: 2.5, borderColor: tint(ON_ACCENT, 0.35), borderTopColor: ON_ACCENT }, style]} />;
}

function SubmitButton({ status, onPress }: { status: Status; onPress: () => void }) {
  const { t } = useLocale();
  const scale = useSharedValue(1);
  const style = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  return (
    <Pressable
      role="button"
      aria-label={t('login_cta')}
      aria-busy={status === 'loading'}
      disabled={status !== 'idle'}
      onPress={onPress}
      testID="signIn"
      onPressIn={() => (scale.value = withSpring(0.97, SPRING))}
      onPressOut={() => (scale.value = withSpring(1, SPRING))}
    >
      <Animated.View style={[{ height: 58, borderRadius: 16, alignItems: 'center', justifyContent: 'center', flexDirection: 'row', gap: 8, borderTopWidth: 1, borderTopColor: tint(ON_ACCENT, 0.28) }, status === 'done' ? { backgroundColor: SUCCESS, shadowColor: SUCCESS, shadowOpacity: 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } } : { backgroundColor: ACCENT, shadowColor: ACCENT, shadowOpacity: 0.35, shadowRadius: 16, shadowOffset: { width: 0, height: 8 } }, style]}>
        {status === 'idle' && (
          <Animated.View entering={FadeIn.duration(150)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text className="text-white text-[16px] font-semibold" style={{ color: ON_ACCENT }}>{t('login_cta')}</Text>
            <ArrowRight size={18} color={ON_ACCENT} strokeWidth={2.4} />
          </Animated.View>
        )}
        {status === 'loading' && <Spinner />}
        {status === 'done' && (
          <Animated.View entering={ZoomIn.springify().damping(16).stiffness(100).mass(1)} style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Check size={20} color="#fff" strokeWidth={3} />
            <Text className="text-white text-[16px] font-semibold">{t('login_done')}</Text>
          </Animated.View>
        )}
      </Animated.View>
    </Pressable>
  );
}

function SocialButton({ label, children, onPress }: { label: string; children: ReactNode; onPress?: () => void }) {
  return (
    <Tap label={label} onPress={onPress} to={0.96} hitSlop={0} style={{ flex: 1 }}>
      <View className="h-[54px] rounded-[16px] border-[1.5px] flex-row items-center justify-center gap-[9px] border-border bg-muted">{children}</View>
    </Tap>
  );
}

// ─── Screen ─────────────────────────────────────────────────────────────────

export default function SignInScreen({ data = SAMPLE, on = {}, chrome = {} }: Props) {
  const { t } = useLocale();
  const c = usePalette();
  const insets = useSafeAreaInsets();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [show, setShow] = useState(false);
  const [error, setError] = useState<{ field: 'email' | 'password'; message: string } | null>(null);
  const [status, setStatus] = useState<Status>('idle');
  const passwordRef = useRef<ComponentRef<typeof TextInput>>(null);
  const shake = useSharedValue(0);
  const shakeStyle = useAnimatedStyle(() => ({ transform: [{ translateX: shake.value }] }));
  const emailValid = EMAIL_RE.test(email.trim());

  const refuse = (next: { field: 'email' | 'password'; message: string }) => {
    setError(next);
    shake.value = withSequence(
      withTiming(-9, { duration: 50 }),
      withTiming(9, { duration: 60 }),
      withTiming(-6, { duration: 60 }),
      withTiming(6, { duration: 60 }),
      withTiming(0, { duration: 50 })
    );
  };

  const submit = () => {
    if (!emailValid || password.length < 6) {
      return refuse(!emailValid ? { field: 'email', message: t('email_invalid') } : { field: 'password', message: t('password_min') });
    }
    setError(null);
    setStatus('loading');
    // The app's auth call, or a short wait on its own.
    act(on.signIn, { email: email.trim(), password }, 1300).then(
      () => setStatus('done'),
      (e) => {
        setStatus('idle');
        const message = messageOf(e);
        refuse({ field: /email/i.test(message) ? 'email' : 'password', message });
      }
    );
  };

  const comingSoon = () => Alert.alert(t('app_name'), t('coming_soon'));

  const enter = (i: number) => FadeInDown.delay(80 + i * 60).duration(500).easing(Easing.out(Easing.cubic));

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} className="flex-1 bg-background">
      {/* Blooms run edge to edge, under the status bar */}
      <View pointerEvents="none" className="absolute top-0 left-0 right-0 h-[420px] overflow-hidden">
        <Bloom color={ACCENT} size={360} from={[-120, -140]} to={[-60, -90]} duration={7000} />
        <Bloom color={c.dark ? spin(SECONDARY, 3.5, -0.169, 0.056) : SECONDARY} size={320} from={[170, -120]} to={[120, -60]} duration={9000} />
      </View>

      <ScrollView
        keyboardShouldPersistTaps="handled"
        contentContainerClassName="grow px-[24px]" contentContainerStyle={{ paddingTop: insets.top + 56, paddingBottom: insets.bottom + 24 }}
      >
        {/* Brand */}
        <Animated.View entering={enter(0)} style={{ alignItems: 'flex-start' }}>
          <View className="w-[56px] h-[56px] rounded-[18px] items-center justify-center shadow-[0px_10px_20px_rgba(0,0,0,0.45)] border-t" style={{ backgroundColor: ACCENT, shadowColor: ACCENT, borderTopColor: tint(ON_ACCENT, 0.35) }}>
            {/* app mark */}
            <Svg width={26} height={26} viewBox="0 0 24 24">
              <Path fill={ON_ACCENT} d="M4 4h7v7H4zM13 4h7v7h-4l-3-3zM4 13h3l4 4v3H4zM13 13h7v7h-7z" />
            </Svg>
          </View>
        </Animated.View>

        <Animated.View entering={enter(1)} style={{ marginTop: 28 }}>
          <Text className="text-[34px] font-bold tracking-[-1px] text-foreground">{t('login_title')}</Text>
          <Text className="mt-[8px] text-[16px] leading-[23px] text-[#737373] dark:text-[#A3A3A3]">
            {t('tagline')}
          </Text>
        </Animated.View>

        {/* Form */}
        <Animated.View entering={enter(2)} style={[{ marginTop: 32, gap: 14 }, shakeStyle]}>
          <Field
            label={t('email')}
            value={email}
            onChangeText={(v) => {
              setEmail(v);
              if (error) setError(null);
            }}
            valid={emailValid}
            error={error?.field === 'email' ? error.message : null}
            keyboardType="email-address"
            autoCapitalize="none"
            autoComplete="email"
            textContentType="emailAddress"
            returnKeyType="next"
            onSubmitEditing={() => passwordRef.current?.focus()}
          />
          <Field
            inputRef={passwordRef}
            label={t('password')}
            value={password}
            onChangeText={(v) => {
              setPassword(v);
              if (error) setError(null);
            }}
            error={error?.field === 'password' ? error.message : null}
            secureTextEntry={!show}
            autoComplete="password"
            textContentType="password"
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
          <Pressable role="link" aria-label={t('forgot_password')} onPress={() => on.forgotPassword?.()} className="self-end py-[2px]" testID="forgotPassword">
            <Text className="text-[14px] font-semibold" style={{ color: ACCENT }}>{t('forgot_password')}</Text>
          </Pressable>
        </Animated.View>

        <Animated.View entering={enter(3)} style={{ marginTop: 22 }}>
          <SubmitButton status={status} onPress={submit} />
        </Animated.View>

        {/* Alternatives (placeholders — the app has no OAuth backend yet) */}
        <Animated.View entering={enter(4)} style={{ marginTop: 28, flexDirection: 'row', alignItems: 'center', gap: 12 }}>
          <View className="flex-1 h-px bg-border" />
          <Text className="text-[13px] text-muted-foreground">{t('or_continue')}</Text>
          <View className="flex-1 h-px bg-border" />
        </Animated.View>

        <Animated.View entering={enter(5)} style={{ marginTop: 20, flexDirection: 'row', gap: 12 }}>
          <SocialButton label="Continue with Apple" onPress={comingSoon}>
            <AppleLogo color={c.fg} />
            <Text className="text-[15px] font-semibold text-foreground">Apple</Text>
          </SocialButton>
          {/* Stage 0022: wired to the app's Google sign-in when provided;
              falls back to "coming soon" in the standalone catalog preview. */}
          <SocialButton label="Continue with Google" onPress={on.googleSignIn ?? comingSoon}>
            <GoogleLogo />
            <Text className="text-[15px] font-semibold text-foreground">Google</Text>
          </SocialButton>
        </Animated.View>

        <Animated.View entering={enter(6)}>
          <Pressable
            role="button"
            aria-label={t('use_passkey')}
            onPress={comingSoon}
            className="mt-[12px] h-[50px] rounded-[16px] flex-row items-center justify-center gap-[8px]"
          >
            <KeyRound size={17} color={c.fg} />
            <Text className="text-[15px] font-semibold text-foreground">{t('use_passkey')}</Text>
          </Pressable>
        </Animated.View>

        <View className="flex-1 min-h-[24px]" />

        <Animated.View entering={enter(7)} style={{ gap: 10 }}>
          <View style={{ flexDirection: 'row', justifyContent: 'center', gap: 5 }}>
            <Text className="text-[15px] text-muted-foreground">{t('no_account')}</Text>
            <Pressable role="link" aria-label={t('register')} onPress={() => on.signUp?.()} testID="signUp">
              <Text className="text-[15px] font-bold text-foreground">{t('register')}</Text>
            </Pressable>
          </View>
          <Text className="text-center text-[12px] text-muted-foreground">{t('demo_hint')}</Text>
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
