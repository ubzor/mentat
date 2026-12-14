import type { ParsedAction } from "@mentat/ai";
import { useState } from "react";
import { Pressable, Text as RNText, TextInput, View } from "react-native";
import { useLocale } from "@/i18n";

/**
 * Editable preview of parsed AI actions with confirm/cancel (stage
 * 0010). Shared by the text AiInput (home tab) and the global voice
 * overlay; edited values are kept locally and passed to `onConfirm`.
 */
export function ActionsPreview({
  actions,
  onConfirm,
  onCancel,
}: {
  actions: ParsedAction[];
  onConfirm: (actions: ParsedAction[]) => void;
  onCancel: () => void;
}) {
  const { t } = useLocale();
  const [items, setItems] = useState<ParsedAction[]>(actions);

  const inputStyle = "rounded-xl border border-gray-300 bg-white px-3 py-2 text-gray-900";

  const update = (index: number, key: string, value: unknown) => {
    setItems((prev) =>
      prev.map((a, i) => (i === index ? ({ ...a, [key]: value } as ParsedAction) : a)),
    );
  };

  return (
    <View className="mt-3 rounded-xl bg-gray-50 p-3">
      <RNText className="mb-2 text-sm font-semibold text-gray-800">{t("ai_preview")}</RNText>
      {items.map((action, i) => (
        <View key={i} className="mb-2 flex-row flex-wrap gap-2">
          <RNText className="w-16 text-xs text-gray-500">{action.type}</RNText>
          <TextInput
            className={`flex-1 min-w-[120px] ${inputStyle}`}
            value={action.title}
            onChangeText={(v) => update(i, "title", v)}
          />
          {action.type === "task" && (
            <>
              <TextInput
                className={`w-32 ${inputStyle}`}
                placeholder={t("note")}
                placeholderTextColor="#9ca3af"
                value={action.note ?? ""}
                onChangeText={(v) => update(i, "note", v || undefined)}
              />
              <TextInput
                className={`w-32 ${inputStyle}`}
                placeholder={t("date")}
                placeholderTextColor="#9ca3af"
                value={action.date ?? ""}
                onChangeText={(v) => update(i, "date", v || undefined)}
              />
            </>
          )}
          {action.type === "money" && (
            <>
              <TextInput
                className={`w-24 ${inputStyle}`}
                placeholder={t("amount")}
                placeholderTextColor="#9ca3af"
                keyboardType="numeric"
                value={String(action.amountCents / 100)}
                onChangeText={(v) =>
                  update(i, "amountCents", Math.round(Number(v || 0) * 100))
                }
              />
              <TextInput
                className={`w-32 ${inputStyle}`}
                placeholder={t("date")}
                placeholderTextColor="#9ca3af"
                value={action.date ?? ""}
                onChangeText={(v) => update(i, "date", v || undefined)}
              />
            </>
          )}
          {action.type === "food" && (
            <>
              <TextInput
                className={`w-20 ${inputStyle}`}
                placeholder={t("kcal")}
                placeholderTextColor="#9ca3af"
                keyboardType="numeric"
                value={String(action.kcal)}
                onChangeText={(v) => update(i, "kcal", Number(v || 0))}
              />
              <TextInput
                className={`w-20 ${inputStyle}`}
                placeholder={`${t("protein")}, ${t("grams")}`}
                placeholderTextColor="#9ca3af"
                keyboardType="numeric"
                value={action.protein != null ? String(action.protein) : ""}
                onChangeText={(v) =>
                  update(i, "protein", v === "" ? undefined : Number(v))
                }
              />
              <TextInput
                className={`w-20 ${inputStyle}`}
                placeholder={`${t("fat")}, ${t("grams")}`}
                placeholderTextColor="#9ca3af"
                keyboardType="numeric"
                value={action.fat != null ? String(action.fat) : ""}
                onChangeText={(v) =>
                  update(i, "fat", v === "" ? undefined : Number(v))
                }
              />
              <TextInput
                className={`w-20 ${inputStyle}`}
                placeholder={`${t("carbs")}, ${t("grams")}`}
                placeholderTextColor="#9ca3af"
                keyboardType="numeric"
                value={action.carbs != null ? String(action.carbs) : ""}
                onChangeText={(v) =>
                  update(i, "carbs", v === "" ? undefined : Number(v))
                }
              />
            </>
          )}
        </View>
      ))}
      <View className="mt-2 flex-row gap-2">
        <Pressable
          onPress={() => onConfirm(items)}
          className="flex-1 flex-row items-center justify-center rounded-xl bg-blue-600 px-4 py-2"
        >
          <RNText className="font-semibold text-white">{t("ai_confirm")}</RNText>
        </Pressable>
        <Pressable
          onPress={onCancel}
          className="flex-row items-center justify-center rounded-xl border border-gray-300 px-4 py-2"
        >
          <RNText className="text-gray-700">{t("cancel")}</RNText>
        </Pressable>
      </View>
    </View>
  );
}
