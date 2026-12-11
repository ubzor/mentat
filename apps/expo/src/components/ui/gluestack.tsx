/**
 * gluestack-ui v5 components for this app.
 *
 * Built from the installed creators (`@gluestack-ui/core/<name>/creator`,
 * the same import style as `gluestack-ui-provider`) + `@gluestack-ui/utils`
 * styling helpers, following the official v5 starter-kit pattern
 * (tva-based structural classes, creator-wrapped primitives).
 *
 * Conventions for this module:
 * - structural styling (layout, sizing, shape) lives in the tva classes
 *   below;
 * - brand/semantic colours are NOT baked in — screens pass their palette
 *   through `style`/`className` at the call site (the same palette-object
 *   convention the stage-2/3 patterns use, e.g. `usePalette()` in
 *   `settings.tsx`). This keeps the components reusable by screens with
 *   different palettes.
 */
import { createAvatar } from "@gluestack-ui/core/avatar/creator";
import { createButton } from "@gluestack-ui/core/button/creator";
import { UIIcon } from "@gluestack-ui/core/icon/creator";
import { createInput } from "@gluestack-ui/core/input/creator";
import { Overlay } from "@gluestack-ui/core/overlay/creator";
import {
  createPressable,
} from "@gluestack-ui/core/pressable/creator";
import { createProgress } from "@gluestack-ui/core/progress/creator";
import { createRadio } from "@gluestack-ui/core/radio/creator";
// These are not re-exported from the creator index — deep imports
// (the package has no `exports` map, so subpaths resolve normally).
import { useRadio } from "@gluestack-ui/core/lib/esm/radio/creator/RadioProvider";
import type { InterfaceRadio } from "@gluestack-ui/core/lib/esm/radio/creator/types";
import {
  createTabs,
  TabsContext,
  type LayoutData,
} from "@gluestack-ui/core/tabs/creator";
import {
  createToastHook,
  ToastProvider,
} from "@gluestack-ui/core/toast/creator";
import {
  tva,
  useStyleContext,
  withStyleContext,
  type VariantProps,
} from "@gluestack-ui/utils/nativewind-utils";
import { styled } from "nativewind";
import React from "react";
import {
  ActivityIndicator,
  Image as RNImage,
  Platform,
  Pressable as RNPressable,
  Text as RNText,
  TextInput as RNTextInput,
  View as RNView,
} from "react-native";
import Animated, {
  Easing,
  SlideInUp,
  SharedValue,
  useAnimatedStyle,
  useSharedValue,
  withDelay,
  withTiming,
} from "react-native-reanimated";

const AnimatedView = Animated.createAnimatedComponent(RNView);
const StyledUIIcon = styled(UIIcon, { className: "style" });

// ─── Pressable ──────────────────────────────────────────────────────────────

const UIPressable = createPressable({
  Root: withStyleContext(RNPressable),
});

const pressableStyle = tva({
  base: "data-[disabled=true]:opacity-40",
});

type IPressableProps = React.ComponentProps<typeof UIPressable> & {
  className?: string;
};

export const GPressable = React.forwardRef<
  React.ComponentRef<typeof UIPressable>,
  IPressableProps
>(function GPressable({ className, ...props }, ref) {
  return (
    <UIPressable
      {...props}
      ref={ref}
      className={pressableStyle({ class: className })}
    />
  );
});

// ─── Button ─────────────────────────────────────────────────────────────────

const BTN = "BUTTON";
const ButtonRoot = withStyleContext(RNPressable, BTN);
const UIButton = createButton({
  Root: ButtonRoot,
  Text: RNText,
  Group: RNView,
  Spinner: ActivityIndicator,
  Icon: StyledUIIcon,
});

const buttonStyle = tva({
  base: "flex-row items-center justify-center h-fit gap-1.5 data-[disabled=true]:opacity-40",
  variants: {
    size: {
      sm: "h-8 px-3 rounded-lg",
      md: "h-9 px-4 rounded-lg",
      lg: "h-11 px-5 rounded-xl",
      pill: "h-8 px-3 rounded-full",
      icon: "h-9 w-9",
    },
  },
});

const buttonTextStyle = tva({
  base: "font-sans",
  parentVariants: {
    size: {
      sm: "text-[11px]",
      md: "text-sm",
      lg: "text-sm",
      pill: "text-xs",
      icon: "text-base",
    },
  },
});

type IButtonProps = React.ComponentProps<typeof UIButton> &
  VariantProps<typeof buttonStyle> & { className?: string };

export const GButton = React.forwardRef<
  React.ComponentRef<typeof UIButton>,
  IButtonProps
>(function GButton({ className, size = "md", ...props }, ref) {
  return (
    <UIButton
      ref={ref}
      {...props}
      className={buttonStyle({ size, class: className })}
      context={{ size }}
    />
  );
});

type IButtonTextProps = React.ComponentProps<typeof UIButton.Text> & {
  className?: string;
};

export const GButtonText = React.forwardRef<
  React.ComponentRef<typeof UIButton.Text>,
  IButtonTextProps
>(function GButtonText({ className, ...props }, ref) {
  const { size } = useStyleContext(BTN);
  return (
    <UIButton.Text
      ref={ref}
      {...props}
      className={buttonTextStyle({
        parentVariants: { size },
        class: className,
      })}
    />
  );
});

// ─── Input ──────────────────────────────────────────────────────────────────

const INPUT = "INPUT";
const UIInput = createInput({
  Root: withStyleContext(RNView, INPUT),
  Icon: StyledUIIcon,
  Slot: RNPressable,
  Input: RNTextInput,
});

const inputStyle = tva({
  base: "flex-row items-center h-10 rounded-xl px-3 gap-2",
});

const inputFieldStyle = tva({
  base: "flex-1 h-full text-sm",
});

const inputSlotStyle = tva({
  base: "items-center justify-center h-fit",
});

type IInputProps = React.ComponentProps<typeof UIInput> & {
  className?: string;
};

export const GInput = React.forwardRef<
  React.ComponentRef<typeof UIInput>,
  IInputProps
>(function GInput({ className, ...props }, ref) {
  return (
    <UIInput
      ref={ref}
      {...props}
      className={inputStyle({ class: className })}
      context={{}}
    />
  );
});

type IInputFieldProps = React.ComponentProps<typeof UIInput.Input> & {
  className?: string;
};

export const GInputField = React.forwardRef<
  React.ComponentRef<typeof UIInput.Input>,
  IInputFieldProps
>(function GInputField({ className, ...props }, ref) {
  return (
    <UIInput.Input
      ref={ref}
      {...props}
      className={inputFieldStyle({ class: className })}
    />
  );
});

type IInputSlotProps = React.ComponentProps<typeof UIInput.Slot> & {
  className?: string;
};

export const GInputSlot = React.forwardRef<
  React.ComponentRef<typeof UIInput.Slot>,
  IInputSlotProps
>(function GInputSlot({ className, ...props }, ref) {
  return (
    <UIInput.Slot
      ref={ref}
      {...props}
      className={inputSlotStyle({ class: className })}
    />
  );
});

// ─── Progress ───────────────────────────────────────────────────────────────

const PROG = "PROGRESS";
export const UIProgress = createProgress({
  Root: withStyleContext(RNView, PROG),
  FilledTrack: RNView,
});

const progressStyle = tva({
  base: "relative h-1.5 w-full overflow-hidden rounded-full",
});

const progressFilledTrackStyle = tva({
  base: "h-full rounded-full",
});

type IProgressProps = React.ComponentProps<typeof UIProgress> & {
  className?: string;
};

export const GProgress = React.forwardRef<
  React.ComponentRef<typeof UIProgress>,
  IProgressProps
>(function GProgress({ className, ...props }, ref) {
  return (
    <UIProgress
      ref={ref}
      {...props}
      className={progressStyle({ class: className })}
      context={{}}
    />
  );
});

type IProgressFilledTrackProps =
  React.ComponentProps<typeof UIProgress.FilledTrack> & {
    className?: string;
  };

export const GProgressFilledTrack = React.forwardRef<
  React.ComponentRef<typeof UIProgress.FilledTrack>,
  IProgressFilledTrackProps
>(function GProgressFilledTrack({ className, ...props }, ref) {
  return (
    <UIProgress.FilledTrack
      ref={ref}
      {...props}
      className={progressFilledTrackStyle({ class: className })}
    />
  );
});

// ─── Radio ──────────────────────────────────────────────────────────────────

const RADIO = "RADIO";
const UIRadio = createRadio({
  Root: (Platform.OS === "web"
    ? withStyleContext(RNView, RADIO)
    : withStyleContext(RNPressable, RADIO)) as React.ComponentType<any>,
  Group: RNView,
  Icon: StyledUIIcon,
  Indicator: RNView,
  Label: RNText,
});

const radioStyle = tva({
  base: "flex-row items-center gap-2 data-[disabled=true]:opacity-50",
});

const radioGroupStyle = tva({
  base: "gap-3",
});

const radioIndicatorStyle = tva({
  base: "relative h-5 w-5 shrink-0 items-center justify-center rounded-full border",
});

const radioLabelStyle = tva({
  base: "text-sm font-medium",
});

type IRadioProps = InterfaceRadio & { className?: string };

export const GRadio = React.forwardRef<
  React.ComponentRef<typeof UIRadio>,
  IRadioProps
>(function GRadio({ className, value, ...props }, ref) {
  return (
    <UIRadio
      ref={ref}
      value={value}
      {...props}
      className={radioStyle({ class: className })}
      context={{}}
    />
  );
});

type IRadioGroupProps = React.ComponentProps<typeof UIRadio.Group> & {
  className?: string;
};

export const GRadioGroup = React.forwardRef<
  React.ComponentRef<typeof UIRadio.Group>,
  IRadioGroupProps
>(function GRadioGroup({ className, ...props }, ref) {
  return (
    <UIRadio.Group
      ref={ref}
      {...props}
      className={radioGroupStyle({ class: className })}
    />
  );
});

/**
 * Indicator circle. The inner dot (children) is rendered only while the
 * radio is checked — read from the core radio context, so it is correct on
 * every platform without relying on data-attribute CSS.
 */
type IRadioIndicatorProps =
  React.ComponentProps<typeof UIRadio.Indicator> & { className?: string };

export const GRadioIndicator = React.forwardRef<
  React.ComponentRef<typeof UIRadio.Indicator>,
  IRadioIndicatorProps
>(function GRadioIndicator({ className, children, ...props }, ref) {
  const { isChecked } = useRadio("RadioContext");
  return (
    <UIRadio.Indicator
      ref={ref}
      {...props}
      className={radioIndicatorStyle({ class: className })}
    >
      {isChecked ? <RNView>{children}</RNView> : null}
    </UIRadio.Indicator>
  );
});

type IRadioLabelProps = React.ComponentProps<typeof UIRadio.Label> & {
  className?: string;
};

export const GRadioLabel = React.forwardRef<
  React.ComponentRef<typeof UIRadio.Label>,
  IRadioLabelProps
>(function GRadioLabel({ className, ...props }, ref) {
  return (
    <UIRadio.Label
      ref={ref}
      {...props}
      className={radioLabelStyle({ class: className })}
    />
  );
});

// ─── Tabs ───────────────────────────────────────────────────────────────────

const TABS = "TABS";
const UITabs = createTabs({
  Root: withStyleContext(RNView, TABS),
  List: RNView,
  Trigger: RNPressable,
  Content: RNView,
  ContentWrapper: AnimatedView,
  TriggerText: RNText,
  TriggerIcon: StyledUIIcon,
  Indicator: RNView,
});

const tabsStyle = tva({
  base: "w-full gap-1",
});

const tabsListStyle = tva({
  base: "flex relative z-10 p-1 rounded-xl",
  variants: {
    orientation: {
      horizontal: "flex-row",
      vertical: "flex-col",
    },
  },
});

const tabsTriggerStyle = tva({
  base: "justify-center relative z-30 items-center px-3 py-1.5 flex-row gap-1 data-[disabled=true]:opacity-40",
});

const tabsTriggerTextStyle = tva({
  base: "text-foreground/70 data-[selected=true]:text-foreground text-xs font-medium",
});

const tabsContentStyle = tva({
  base: "p-2 h-auto",
});

const tabsIndicatorStyle = tva({
  base: "pointer-events-none z-20 rounded-lg",
});

/**
 * Sliding indicator for horizontal tabs (mirrors the official v5
 * `TabsAnimatedIndicator`; inlined to keep this module a single file).
 */
export const GTabsAnimatedIndicator = React.forwardRef<
  any,
  {
    selectedKey: any;
    orientation: "horizontal" | "vertical";
    triggerLayouts: Map<any, LayoutData>;
    scrollOffset?: number;
    animatedScrollOffset?: SharedValue<number>;
    className?: string;
    style?: any;
  }
>(function GTabsAnimatedIndicator(
  {
    selectedKey,
    orientation,
    triggerLayouts,
    scrollOffset = 0,
    animatedScrollOffset,
    className,
    style,
  },
  ref,
) {
  const animatedX = useSharedValue(0);
  const animatedY = useSharedValue(0);
  const animatedWidth = useSharedValue(0);
  const animatedHeight = useSharedValue(0);
  const [hasLayout, setHasLayout] = React.useState(false);
  const scrollOffsetShared = useSharedValue(scrollOffset);

  React.useEffect(() => {
    if (!animatedScrollOffset) {
      scrollOffsetShared.value = scrollOffset;
    }
  }, [scrollOffset, scrollOffsetShared, animatedScrollOffset]);

  React.useEffect(() => {
    if (selectedKey && triggerLayouts.has(selectedKey)) {
      const layout = triggerLayouts.get(selectedKey);
      if (layout && layout.width > 0) {
        const isFirstRender = !hasLayout;
        const duration = isFirstRender ? 0 : 200;
        animatedX.value = withDelay(
          20,
          withTiming(layout.x, { duration, easing: Easing.ease }),
        );
        animatedY.value = withTiming(layout.y, { duration, easing: Easing.ease });
        animatedWidth.value = withTiming(layout.width, {
          duration,
          easing: Easing.ease,
        });
        animatedHeight.value = withTiming(layout.height, {
          duration,
          easing: Easing.ease,
        });
        if (!hasLayout) setHasLayout(true);
      }
    }
  }, [selectedKey, triggerLayouts, hasLayout, animatedX, animatedY, animatedWidth, animatedHeight]);

  const animatedStyle = useAnimatedStyle(() => {
    "worklet";
    const scrollOffsetValue = animatedScrollOffset
      ? animatedScrollOffset.value
      : scrollOffsetShared.value;
    const xPos = orientation === "horizontal" ? animatedX.value - scrollOffsetValue : animatedX.value;
    if (Platform.OS === "web") {
      return {
        left: xPos,
        top: animatedY.value,
        width: animatedWidth.value,
        height: animatedHeight.value,
      };
    }
    return {
      transform: [
        { translateX: xPos } as { translateX: number },
        { translateY: animatedY.value } as { translateY: number },
      ],
      width: animatedWidth.value,
      height: animatedHeight.value,
    };
  }, [orientation, animatedX, animatedY, animatedWidth, animatedHeight]);

  if (!hasLayout) return null;

  return (
    <Animated.View
      ref={ref}
      className={className}
      style={[
        animatedStyle,
        style,
        { position: "absolute" as const, zIndex: 1 },
      ]}
    />
  );
});

GTabsAnimatedIndicator.displayName = "GTabsAnimatedIndicator";

type ITabsProps = React.ComponentPropsWithoutRef<typeof UITabs> & {
  className?: string;
  variant?: "underlined" | "filled";
};

export const GTabs = React.forwardRef<
  React.ComponentRef<typeof UITabs>,
  ITabsProps
>(function GTabs({ className, variant = "filled", ...props }, ref) {
  return (
    <UITabs
      ref={ref}
      {...props}
      className={tabsStyle({ class: className })}
      // @ts-ignore - pass variants to context
      context={{ variant }}
    />
  );
});

type ITabsListProps = React.ComponentPropsWithoutRef<typeof UITabs.List>;

/**
 * List for the triggers. The reference's Recent/Frequent control is a
 * fixed two-segment control (it never scrolls), so this is a plain View
 * — no FlatList. The core trigger measures itself against the context
 * `listRef` for the sliding indicator, and the installed core's own
 * `TabsList` only attaches an *internal* ref (used for web keyboard
 * nav), so the context ref must be attached here.
 */
export const GTabsList = React.forwardRef<
  React.ComponentRef<typeof UITabs.List>,
  ITabsListProps
>(function GTabsList({ className, style, children, ...props }, ref) {
  const context = React.useContext(TabsContext);
  const setRefs = React.useCallback(
    (node: any) => {
      if (context?.listRef) context.listRef.current = node;
      if (typeof ref === "function") ref(node);
      else if (ref) ref.current = node;
    },
    [context, ref],
  );

  if (!context) return null;

  const { orientation } = context;

  return (
    <UITabs.List
      ref={setRefs}
      {...props}
      className={tabsListStyle({ orientation, class: className })}
      style={style}
    >
      {children}
    </UITabs.List>
  );
});

type ITabsTriggerProps = React.ComponentPropsWithoutRef<typeof UITabs.Trigger>;

export const GTabsTrigger = React.forwardRef<
  React.ComponentRef<typeof UITabs.Trigger>,
  ITabsTriggerProps
>(function GTabsTrigger({ className, ...props }, ref) {
  const { variant } = useStyleContext(TABS);
  return (
    <UITabs.Trigger
      ref={ref}
      {...props}
      className={tabsTriggerStyle({
        parentVariants: { variant },
        class: className,
      })}
    />
  );
});

type ITabsTriggerTextProps = React.ComponentPropsWithoutRef<
  typeof UITabs.TriggerText
>;

export const GTabsTriggerText = React.forwardRef<
  React.ComponentRef<typeof UITabs.TriggerText>,
  ITabsTriggerTextProps
>(function GTabsTriggerText({ className, ...props }, ref) {
  return (
    <UITabs.TriggerText
      ref={ref}
      {...props}
      className={tabsTriggerTextStyle({ class: className })}
    />
  );
});

type ITabsContentProps = React.ComponentPropsWithoutRef<typeof UITabs.Content>;

export const GTabsContent = React.forwardRef<
  React.ComponentRef<typeof UITabs.Content>,
  ITabsContentProps
>(function GTabsContent({ className, ...props }, ref) {
  return (
    <UITabs.Content
      ref={ref}
      {...props}
      className={tabsContentStyle({ class: className })}
    />
  );
});

type ITabsIndicatorProps = React.ComponentPropsWithoutRef<typeof UITabs.Indicator>;

export const GTabsIndicator = React.forwardRef<
  React.ComponentRef<typeof UITabs.Indicator>,
  ITabsIndicatorProps
>(function GTabsIndicator({ className, ...props }, ref) {
  const context = React.useContext(TabsContext);
  const { variant } = useStyleContext(TABS);

  if (!context) return null;

  const { selectedKey, orientation, triggerLayouts, scrollOffset } = context;
  // @ts-ignore - set by GTabsList
  const animatedScrollOffset = context.animatedScrollOffset;

  return (
    <GTabsAnimatedIndicator
      ref={ref}
      selectedKey={selectedKey}
      orientation={orientation}
      triggerLayouts={triggerLayouts}
      scrollOffset={scrollOffset}
      animatedScrollOffset={animatedScrollOffset}
      className={tabsIndicatorStyle({
        parentVariants: { variant },
        class: className,
      })}
      {...props}
    />
  );
});

// ─── Avatar ─────────────────────────────────────────────────────────────────

const AVATAR = "AVATAR";
const UIAvatar = createAvatar({
  Root: withStyleContext(RNView, AVATAR),
  Badge: RNView,
  Group: RNView,
  Image: RNImage,
  FallbackText: RNText,
});

const avatarStyle = tva({
  base: "relative flex shrink-0 items-center justify-center rounded-full",
});

const avatarFallbackTextStyle = tva({
  base: "text-xs font-medium uppercase",
});

type IAvatarProps = React.ComponentPropsWithoutRef<typeof UIAvatar> & {
  className?: string;
};

export const GAvatar = React.forwardRef<
  React.ComponentRef<typeof UIAvatar>,
  IAvatarProps
>(function GAvatar({ className, ...props }, ref) {
  return (
    <UIAvatar
      ref={ref}
      {...props}
      className={avatarStyle({ class: className })}
      context={{}}
    />
  );
});

type IAvatarFallbackTextProps =
  React.ComponentPropsWithoutRef<typeof UIAvatar.FallbackText> & {
    className?: string;
  };

export const GAvatarFallbackText = React.forwardRef<
  React.ComponentRef<typeof UIAvatar.FallbackText>,
  IAvatarFallbackTextProps
>(function GAvatarFallbackText({ className, ...props }, ref) {
  return (
    <UIAvatar.FallbackText
      ref={ref}
      {...props}
      className={avatarFallbackTextStyle({ class: className })}
    />
  );
});

// ─── Toast ──────────────────────────────────────────────────────────────────

const TOAST = "TOAST";
const useGToast = createToastHook(RNView);
const ToastRoot = withStyleContext(
  Animated.createAnimatedComponent(RNView),
  TOAST,
);

const toastStyle = tva({
  base: "p-3 m-1 rounded-xl gap-1",
});

const toastTitleStyle = tva({
  base: "font-medium text-left text-sm",
});

const toastDescriptionStyle = tva({
  base: "font-normal text-left text-xs",
});

type IToastProps = React.ComponentProps<typeof ToastRoot> & {
  className?: string;
};

export const GToast = React.forwardRef<
  React.ComponentRef<typeof ToastRoot>,
  IToastProps
>(function GToast({ className, ...props }, ref) {
  return (
    <ToastRoot
      ref={ref}
      entering={SlideInUp}
      className={toastStyle({ class: className })}
      context={{}}
      {...props}
    />
  );
});

type IToastTitleProps = React.ComponentProps<typeof RNText> & {
  className?: string;
};

export const GToastTitle = React.forwardRef<
  React.ComponentRef<typeof RNText>,
  IToastTitleProps
>(function GToastTitle({ className, children, ...props }, ref) {
  return (
    <RNText
      {...props}
      ref={ref}
      aria-live="assertive"
      aria-atomic="true"
      role="alert"
      className={toastTitleStyle({ class: className })}
    >
      {children}
    </RNText>
  );
});

type IToastDescriptionProps = React.ComponentProps<typeof RNText> & {
  className?: string;
};

export const GToastDescription = React.forwardRef<
  React.ComponentRef<typeof RNText>,
  IToastDescriptionProps
>(function GToastDescription({ className, ...props }, ref) {
  return (
    <RNText
      ref={ref}
      {...props}
      className={toastDescriptionStyle({ class: className })}
    />
  );
});

export { Overlay, useGToast, ToastProvider };
