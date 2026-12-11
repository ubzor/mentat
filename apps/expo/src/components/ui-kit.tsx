import type { ReactNode } from "react";
import { Pressable, Text as RNText, View } from "react-native";

/** Card container used across all screens. */
export function Card({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <View
      className={`rounded-2xl border border-gray-200 bg-white p-4 ${className}`}
    >
      {children}
    </View>
  );
}

export function SectionTitle({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return (
    <RNText className={`text-lg font-semibold text-gray-900 mb-2 ${className}`}>
      {children}
    </RNText>
  );
}

export function MutedText({
  children,
  className = "",
}: {
  children: ReactNode;
  className?: string;
}) {
  return <RNText className={`text-sm text-gray-500 ${className}`}>{children}</RNText>;
}

export function PrimaryButton({
  label,
  onPress,
  disabled,
  className = "",
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  className?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      className={`flex-row items-center justify-center rounded-xl bg-blue-600 px-4 py-3 ${
        disabled ? "opacity-50" : ""
      } ${className}`}
    >
      <RNText className="font-semibold text-white">{label}</RNText>
    </Pressable>
  );
}

export function GhostButton({
  label,
  onPress,
  danger,
  className = "",
}: {
  label: string;
  onPress: () => void;
  danger?: boolean;
  className?: string;
}) {
  return (
    <Pressable
      onPress={onPress}
      className={`rounded-lg border border-gray-200 px-3 py-2 ${className}`}
    >
      <RNText className={danger ? "text-red-600" : "text-gray-700"}>{label}</RNText>
    </Pressable>
  );
}

export function Field({
  label,
  children,
}: {
  label: string;
  children: ReactNode;
}) {
  return (
    <View className="mb-3">
      <RNText className="mb-1 text-sm text-gray-500">{label}</RNText>
      {children}
    </View>
  );
}
