import { useQueryClient } from "@tanstack/react-query";
import {
  BottomTabBarHeightCallbackContext,
  Tabs,
  type BottomTabBarProps,
} from "expo-router/tabs";
import { useContext, useEffect } from "react";
import { router, useSegments } from "expo-router";
import {
  Pressable,
  Text as RNText,
  type ColorValue,
  View,
} from "react-native";
import Animated, {
  Easing,
  useAnimatedStyle,
  useSharedValue,
  withRepeat,
  withTiming,
} from "react-native-reanimated";
import {
  HeartPulse,
  Home,
  ListChecks,
  Mic,
  Settings,
  Utensils,
  Wallet,
  X,
  type LucideIcon,
} from "lucide-react-native";
import { VoiceInput } from "@/components/voice-input";
import { onDataChanged, syncNow } from "@/data/sync";
import { useLocale } from "@/i18n";
import { toggleVoice } from "@/lib/voice-engine";
import { useAppScheme } from "@/store/theme";
import { useVoice } from "@/store/voice";

/**
 * Stage 0006: expo-router 58's bottom tab bar renders a `MissingIcon`
 * placeholder for screens without `tabBarIcon` — a "⏷" text glyph that the
 * device font draws as a crossed rectangle — so every tab needs an
 * explicit icon (lucide, already used across the app).
 */
function tabIcon(Icon: LucideIcon) {
  function TabIcon({
    color,
    size,
  }: {
    focused: boolean;
    color: ColorValue;
    size: number;
  }) {
    return <Icon size={size} color={typeof color === "string" ? color : "#808080"} />;
  }
  return TabIcon;
}

/**
 * The mic button's "processing" face (stage 0010 pt.3): a spinner ring
 * that almost fills the 46 dp button, with a cancel cross in the
 * centre. Shown while the stopped session waits for the final text and
 * the LLM's answer; tapping the button cancels (toggleVoice →
 * cancelProcessing) and any actions arriving afterwards are dropped.
 *
 * Reanimated (not RN core's Animated) so no ref-derived animation
 * value trips the react-hooks/refs rule. withRepeat(..., -1, false)
 * restarts every cycle from the initial value → endless rotation.
 */
function ProcessingSpinner() {
  const spinValue = useSharedValue(0);
  useEffect(() => {
    spinValue.value = withRepeat(
      withTiming(360, { duration: 900, easing: Easing.linear }),
      -1,
      false,
    );
  }, [spinValue]);
  const spin = useAnimatedStyle(() => ({
    transform: [{ rotate: `${spinValue.value}deg` }],
  }));
  return (
    <View className="h-[34px] w-[34px] items-center justify-center">
      <Animated.View
        style={[
          {
            position: "absolute",
            width: 34,
            height: 34,
            borderRadius: 17,
            borderWidth: 3,
            borderColor: "#FFFFFF",
            borderTopColor: "transparent",
          },
          spin,
        ]}
      />
      <X size={13} color="#FFFFFF" strokeWidth={2.6} />
    </View>
  );
}

/**
 * Custom bottom tab bar (stage 0010): the standard six tabs plus a
 * highlighted voice-input button at the right edge. The mic button is
 * part of the "attached bottom menu" the user sees on every tab; the
 * overlay it triggers lives in <VoiceInput/> (rendered by the layout).
 *
 * Button states: idle — accent blue + mic glyph; connecting/listening —
 * red + mic glyph; processing — accent blue + spinner ring with a
 * cancel cross (tap = cancel); preview — accent blue + mic glyph, taps
 * ignored (the overlay has its own confirm/cancel buttons).
 *
 * Note the expo-router 58 API: `tabBar` is a *navigator* prop (not a
 * screen option), items are switched via `navigateToTab(route.key)`,
 * safe-area insets arrive in the props, and the bar must report its
 * height through BottomTabBarHeightCallbackContext (scenes reserve
 * space for the bar based on it).
 */
function MentatTabBar({ state, descriptors, navigateToTab, insets }: BottomTabBarProps) {
  const onHeightChange = useContext(BottomTabBarHeightCallbackContext);
  const dark = useAppScheme() === "dark";
  const voiceStatus = useVoice((s) => s.status);
  const segments = useSegments();

  // Stage 0017 revision (user feedback): the Health tab is a nested
  // Stack that can hold the charts page (`/(tabs)/health/charts`)
  // above its index. React Navigation's tab re-tap on an already
  // focused tab is a no-op, so when the user taps «Здоровье» while the
  // charts page is open we explicitly dismiss the charts screen back
  // to the tab's main page (the index).
  const onHealthCharts =
    segments.length >= 2 &&
    segments[segments.length - 2] === "health" &&
    segments[segments.length - 1] === "charts";

  // Stage 0024: the same mechanism for the Food tab, whose nested Stack
  // (stage 0021) can hold EITHER sub-screen above its index:
  // `food/foods` ("Мои продукты") or `food/charts` (the stage-0024
  // charts page). Tapping «Еда» while one of them is open dismisses it
  // back to the food log (the tab's index screen).
  const onFoodSubPage =
    segments.length >= 2 &&
    segments[segments.length - 2] === "food" &&
    (segments[segments.length - 1] === "foods" ||
      segments[segments.length - 1] === "charts");

  const onTabPress = (routeName: string, routeKey: string, isFocused: boolean) => {
    if (isFocused && routeName === "health" && onHealthCharts) {
      router.dismissTo("/health");
      return;
    }
    if (isFocused && routeName === "food" && onFoodSubPage) {
      router.dismissTo("/food");
      return;
    }
    navigateToTab(routeKey);
  };

  const bg = dark ? "#171717" : "#FFFFFF";
  const border = dark ? "#2E2E2E" : "#E5E5E5";
  const primary = dark ? "#5182EF" : "#2563EB";
  const inactive = "#808080";

  // Red while the session is live (recording), accent blue otherwise —
  // including "processing", where the spinner + cross carry the state.
  const micLive =
    voiceStatus === "connecting" || voiceStatus === "listening";
  const processing = voiceStatus === "processing";

  return (
    <View
      onLayout={(e) => onHeightChange?.(e.nativeEvent.layout.height)}
      className="flex-row items-center border-t px-1"
      style={{
        backgroundColor: bg,
        borderColor: border,
        borderTopWidth: 1,
        paddingTop: 6,
        paddingBottom: insets.bottom + 6,
      }}
    >
      {state.routes.map((route, i) => {
        const { options } = descriptors[route.key];
        const isFocused = state.index === i;
        const color: ColorValue = isFocused ? primary : inactive;
        const label = typeof options.title === "string" ? options.title : "";
        const icon = options.tabBarIcon;
        return (
          <Pressable
            key={route.key}
            accessibilityState={{ selected: isFocused }}
            onPress={() => onTabPress(route.name, route.key, isFocused)}
            className="flex-1 items-center py-1"
          >
            {icon ? icon({ focused: isFocused, color, size: 22 }) : null}
            <RNText className="mt-0.5 text-[10px] font-medium" style={{ color }}>
              {label}
            </RNText>
          </Pressable>
        );
      })}
      <Pressable
        onPress={() => void toggleVoice()}
        accessibilityLabel={processing ? "cancel voice input" : "voice input"}
        className="ml-1 h-[46px] w-[46px] items-center justify-center rounded-full"
        style={{ backgroundColor: micLive ? "#DC2626" : primary }}
      >
        {processing ? <ProcessingSpinner /> : <Mic size={22} color="#FFFFFF" />}
      </Pressable>
    </View>
  );
}

export default function TabsLayout() {
  const { t } = useLocale();
  const qc = useQueryClient();

  // Refresh local lists whenever the sync engine or a local mutation
  // changes data.
  useEffect(() => onDataChanged(() => qc.invalidateQueries()), [qc]);

  // Sync as soon as the tabs become visible (and again on reconnect).
  useEffect(() => {
    syncNow();
  }, []);

  return (
    <View className="flex-1">
      <Tabs
        tabBar={(props) => <MentatTabBar {...props} />}
        screenOptions={{ headerShown: false }}
      >
        <Tabs.Screen
          name="index"
          options={{ title: t("home"), tabBarIcon: tabIcon(Home) }}
        />
        <Tabs.Screen
          name="tasks"
          options={{ title: t("tasks"), tabBarIcon: tabIcon(ListChecks) }}
        />
        <Tabs.Screen
          name="money"
          options={{ title: t("money"), tabBarIcon: tabIcon(Wallet) }}
        />
        <Tabs.Screen
          name="health"
          options={{ title: t("health"), tabBarIcon: tabIcon(HeartPulse) }}
        />
        <Tabs.Screen
          name="food"
          options={{ title: t("food"), tabBarIcon: tabIcon(Utensils) }}
        />
        <Tabs.Screen
          name="settings"
          options={{ title: t("settings"), tabBarIcon: tabIcon(Settings) }}
        />
      </Tabs>
      <VoiceInput />
    </View>
  );
}
