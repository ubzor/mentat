import type { ParsedAction } from "@mentat/ai";
import { useState } from "react";
import { Pressable, Text as RNText, TextInput, View } from "react-native";
import { resolveVitalTarget, today } from "@/data/actions";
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
      {items.map((action, i) => {
        // Stage 0016: where the health action will be written (slot
        // label + the date when it differs from today — the pre-06:00
        // window targets yesterday's bedtime row).
        const vitalTarget =
          action.type === "health" ? resolveVitalTarget(action.slot) : null;
        const vitalLabel = vitalTarget
          ? `${t(
              vitalTarget.slot === "morning" ? "med_morning" : "health_bedtime",
            )}${vitalTarget.date !== today() ? ` · ${vitalTarget.date}` : ""}`
          : null;
        return (
        <View key={i} className="mb-2 flex-row flex-wrap gap-2">
          <RNText className="w-16 text-xs text-gray-500">{action.type}</RNText>
          {/* Stage 0016: a health action's title is a decorative label
              (the numeric fields are what gets saved) — shown read-only. */}
          {action.type === "health" ? (
            <RNText className="flex-1 min-w-[120px] px-3 py-2 text-sm font-semibold text-gray-900">
              {action.title}
            </RNText>
          ) : (
            <TextInput
              className={`flex-1 min-w-[120px] ${inputStyle}`}
              value={action.title}
              onChangeText={(v) => update(i, "title", v)}
            />
          )}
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
          {/* Stage 0016 round 2: a stock action's medName is matched
              against the regimen app-side (editable — ASR may have
              misheard the name), amount is what gets written; the op
              ("на" = top up BY / "равно" = set TO) is read-only. */}
          {action.type === "stock" && (
            <>
              <TextInput
                className={`w-32 ${inputStyle}`}
                placeholder={t("health_med_name_ph")}
                placeholderTextColor="#9ca3af"
                value={action.medName}
                onChangeText={(v) => update(i, "medName", v)}
              />
              <RNText className="self-center text-xs font-semibold text-gray-500">
                {action.op === "add" ? t("stock_preview_add") : t("stock_preview_set")}
              </RNText>
              <TextInput
                className={`w-20 ${inputStyle}`}
                placeholder={t("amount")}
                placeholderTextColor="#9ca3af"
                keyboardType="decimal-pad"
                value={String(action.amount)}
                onChangeText={(v) => update(i, "amount", Number(v || 0))}
              />
            </>
          )}
          {/* Stage 0016: vitals — editable numbers (the saved values) +
              the slot label they will be written to. */}
          {action.type === "health" && (
            <>
              {action.kind === "bp" && (
                <>
                  <TextInput
                    className={`w-16 ${inputStyle}`}
                    placeholder={t("health_sys_label")}
                    placeholderTextColor="#9ca3af"
                    keyboardType="numeric"
                    value={action.systolic != null ? String(action.systolic) : ""}
                    onChangeText={(v) =>
                      update(i, "systolic", v === "" ? undefined : Math.round(Number(v)))
                    }
                  />
                  <TextInput
                    className={`w-16 ${inputStyle}`}
                    placeholder={t("health_dia_label")}
                    placeholderTextColor="#9ca3af"
                    keyboardType="numeric"
                    value={action.diastolic != null ? String(action.diastolic) : ""}
                    onChangeText={(v) =>
                      update(i, "diastolic", v === "" ? undefined : Math.round(Number(v)))
                    }
                  />
                </>
              )}
              {action.kind === "pulse" && (
                <TextInput
                  className={`w-20 ${inputStyle}`}
                  placeholder={t("health_pulse")}
                  placeholderTextColor="#9ca3af"
                  keyboardType="numeric"
                  value={action.bpm != null ? String(action.bpm) : ""}
                  onChangeText={(v) =>
                    update(i, "bpm", v === "" ? undefined : Math.round(Number(v)))
                  }
                />
              )}
              {action.kind === "weight" && (
                <TextInput
                  className={`w-20 ${inputStyle}`}
                  placeholder={t("health_weight")}
                  placeholderTextColor="#9ca3af"
                  keyboardType="decimal-pad"
                  value={action.weightKg != null ? String(action.weightKg) : ""}
                  onChangeText={(v) =>
                    update(i, "weightKg", v === "" ? undefined : Number(v))
                  }
                />
              )}
              {vitalLabel && (
                <RNText className="self-center text-xs text-gray-500">
                  {vitalLabel}
                </RNText>
              )}
            </>
          )}
        </View>
        );
      })}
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
