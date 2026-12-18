/**
 * Stage 0021 — "Мои продукты" (foods library) pattern.
 *
 * The user's reference values: name → kcal + macros PER 100 G. These are
 * the values behind the AI food estimates (the parse prompt carries the
 * library's names; matched entries are computed deterministically from
 * these rows). The screen is where the user SEES what the AI assigned a
 * new food and CORRECTS it: tap a row → inline edit (name + kcal +
 * P/F/C per 100 g); the header's "+" adds a food manually; delete lives
 * in the edit form (two-tap confirm, the app's delete idiom).
 *
 * Values here affect FUTURE entries only — past food_entries rows are
 * snapshots of what was calculated at log time (stage decision).
 *
 * Stage 0024 additions: a search field below the header (live
 * case-insensitive name-substring filter, X-inside-the-field clears it,
 * a distinct "no matches" state) and case-insensitive alphabetical
 * ordering (done in `listFoods()`, not here — SQLite's BINARY collation
 * put uppercase names before lowercase).
 *
 * Visual language: the Food tab's olive identity (the same palette
 * nutrition-log.tsx ships) so the page reads as part of the same tab.
 */
import {
  GButton,
  GButtonText,
  GInput,
  GInputField,
  GInputSlot,
  GPressable,
  GToast,
  GToastTitle,
  useGToast,
} from "@/components/ui/gluestack";
import { useLocale } from "@/i18n";
import { useAppScheme } from "@/store/theme";
import React, { useCallback, useMemo, useState } from "react";
import {
  KeyboardAvoidingView,
  Platform,
  ScrollView,
  Text as RNText,
  View,
} from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import { ArrowLeft, Plus, Search, Trash2, X } from "lucide-react-native";

// ─── Palette (the Food tab's olive identity — nutrition-log's values) ────

type Palette = ReturnType<typeof usePalette>;

function usePalette() {
  const dark = useAppScheme() === "dark";
  return {
    dark,
    pageBg: dark ? "#090A08" : "#F3F4F1",
    card: dark ? "#141511" : "#FFFFFF",
    nested: dark ? "#23261F" : "#E6E9E2",
    hairline: dark ? "rgba(255,255,255,0.05)" : "rgba(0,0,0,0.06)",
    track: dark ? "#2A2D25" : "#E6E9E2",
    strong: dark ? "#F2F4EE" : "#141710",
    muted: dark ? "#969A8E" : "#6B6F65",
    faint: dark ? "#55555B" : "#B4B4BC",
    brand: dark ? "#9CC25A" : "#6A8D2F",
    brandSoft: dark ? "#CACA70" : "#8CB35A",
    brandTint: dark ? "rgba(156,194,90,0.14)" : "rgba(106,141,47,0.11)",
    olive: dark ? "#6A8D2F" : "#557126",
    protein: dark ? "#F07C96" : "#DD5C7A",
    carbs: dark ? "#F0BE45" : "#DDA41E",
    fat: dark ? "#6CA6F6" : "#4A8BE6",
    danger: dark ? "#FF6369" : "#E5484D",
    overArc: "rgba(255,142,79,0.35)",
  };
}

// ─── Data & actions contract ──────────────────────────────────────────────

export interface FoodLibraryRow {
  id: string;
  name: string;
  kcalPer100g: number;
  proteinPer100g: number;
  fatPer100g: number;
  carbsPer100g: number;
}

export interface FoodLibrarySaveInput {
  /** null = a brand-new food (the header's "+"), otherwise the row id. */
  id: string | null;
  name: string;
  kcalPer100g: number;
  proteinPer100g: number;
  fatPer100g: number;
  carbsPer100g: number;
}

export type FoodLibraryActions = {
  onBack?: () => void;
  onSave?: (input: FoodLibrarySaveInput) => void;
  onDelete?: (id: string) => void;
};

type Props = { rows?: FoodLibraryRow[]; on?: FoodLibraryActions };

// ─── Helpers ──────────────────────────────────────────────────────────────

/** "numeric" keyboards show "," as the decimal key on RU-locale devices. */
function parseNum(s: string): number | null {
  const v = Number.parseFloat(s.trim().replace(",", "."));
  return Number.isFinite(v) && v >= 0 ? v : null;
}

function oneDecimal(n: number): string {
  return (Math.round(n * 10) / 10).toString().replace(".", ",");
}

// ─── Edit form (inline, in a row) ─────────────────────────────────────────

function EditForm({
  pal,
  row,
  onSave,
  onDelete,
}: {
  pal: Palette;
  /** null = manual add (header's "+") — no delete, values start empty. */
  row: FoodLibraryRow | null;
  onSave: (input: FoodLibrarySaveInput) => void;
  onDelete?: (id: string) => void;
}) {
  const { t } = useLocale();
  const [name, setName] = useState(row?.name ?? "");
  const [kcalStr, setKcalStr] = useState(row ? String(row.kcalPer100g) : "");
  const [pStr, setPStr] = useState(row ? oneDecimal(row.proteinPer100g) : "");
  const [fStr, setFStr] = useState(row ? oneDecimal(row.fatPer100g) : "");
  const [cStr, setCStr] = useState(row ? oneDecimal(row.carbsPer100g) : "");
  const [confirmingDelete, setConfirmingDelete] = useState(false);

  const inputStyle = {
    backgroundColor: pal.nested,
    borderWidth: 1,
    borderColor: pal.hairline,
  } as const;

  const save = () => {
    const kcal = parseNum(kcalStr);
    if (!name.trim() || kcal == null) return;
    onSave({
      id: row?.id ?? null,
      name: name.trim(),
      kcalPer100g: Math.round(kcal),
      proteinPer100g: parseNum(pStr) ?? 0,
      fatPer100g: parseNum(fStr) ?? 0,
      carbsPer100g: parseNum(cStr) ?? 0,
    });
  };

  return (
    <View className="px-3" style={{ paddingTop: 12, paddingBottom: 16 }}>
      <RNText
        style={{
          color: pal.muted,
          fontSize: 11,
          fontWeight: "700",
          textTransform: "uppercase",
          letterSpacing: 0.6,
        }}
      >
        {t("foods_name_ph")}
      </RNText>
      <View style={{ marginTop: 6 }}>
        <GInput style={inputStyle}>
          <GInputField
            placeholder={t("foods_name_ph")}
            placeholderTextColor={pal.faint}
            style={{ color: pal.strong }}
            value={name}
            onChangeText={setName}
          />
        </GInput>
      </View>

      <RNText
        style={{
          color: pal.muted,
          fontSize: 11,
          fontWeight: "700",
          textTransform: "uppercase",
          letterSpacing: 0.6,
          marginTop: 12,
        }}
      >
        {t("foods_kcal_label")}
      </RNText>
      <View style={{ marginTop: 6 }}>
        <GInput style={inputStyle}>
          <GInputField
            placeholder={t("foods_kcal_ph")}
            placeholderTextColor={pal.faint}
            keyboardType="numeric"
            style={{ color: pal.strong }}
            value={kcalStr}
            onChangeText={setKcalStr}
          />
        </GInput>
      </View>

      <RNText
        style={{
          color: pal.muted,
          fontSize: 11,
          fontWeight: "700",
          textTransform: "uppercase",
          letterSpacing: 0.6,
          marginTop: 12,
        }}
      >
        {t("foods_macros_label")}
      </RNText>
      <View
        className="flex-row"
        style={{ marginTop: 6, gap: 8 }}
      >
        <View className="flex-1">
          <GInput style={inputStyle}>
            <GInputField
              placeholder={t("protein")}
              placeholderTextColor={pal.faint}
              keyboardType="numeric"
              style={{ color: pal.strong }}
              value={pStr}
              onChangeText={setPStr}
            />
          </GInput>
        </View>
        <View className="flex-1">
          <GInput style={inputStyle}>
            <GInputField
              placeholder={t("fat")}
              placeholderTextColor={pal.faint}
              keyboardType="numeric"
              style={{ color: pal.strong }}
              value={fStr}
              onChangeText={setFStr}
            />
          </GInput>
        </View>
        <View className="flex-1">
          <GInput style={inputStyle}>
            <GInputField
              placeholder={t("carbs")}
              placeholderTextColor={pal.faint}
              keyboardType="numeric"
              style={{ color: pal.strong }}
              value={cStr}
              onChangeText={setCStr}
            />
          </GInput>
        </View>
      </View>

      {confirmingDelete ? (
        // Two-tap confirm (the app's delete idiom): "Отмена" drops back,
        // the danger button deletes.
        <View className="flex-row" style={{ marginTop: 14, gap: 10 }}>
          <GButton
            size="lg"
            onPress={() => setConfirmingDelete(false)}
            accessibilityLabel={t("cancel")}
            className="flex-1"
            style={{ backgroundColor: pal.nested }}
          >
            <GButtonText style={{ color: pal.strong, fontWeight: "700" }}>
              {t("cancel")}
            </GButtonText>
          </GButton>
          <GButton
            size="lg"
            onPress={() => row && onDelete?.(row.id)}
            accessibilityLabel={t("delete")}
            className="flex-1"
            style={{ backgroundColor: pal.danger }}
          >
            <GButtonText style={{ color: "#FFFFFF", fontWeight: "700" }}>
              {t("delete")}
            </GButtonText>
          </GButton>
        </View>
      ) : (
        <View className="flex-row" style={{ marginTop: 14, gap: 10 }}>
          {row && onDelete ? (
            <GPressable
              onPress={() => setConfirmingDelete(true)}
              accessibilityLabel={t("delete")}
              className="items-center justify-center rounded-full"
              style={{
                width: 44,
                height: 44,
                backgroundColor: pal.nested,
                borderWidth: 1,
                borderColor: pal.hairline,
              }}
            >
              <Trash2 size={17} color={pal.danger} strokeWidth={2.2} />
            </GPressable>
          ) : null}
          <GButton
            size="lg"
            onPress={save}
            accessibilityLabel={t("save")}
            className="flex-1"
            style={{ backgroundColor: pal.brand }}
          >
            <GButtonText
              style={{ color: pal.dark ? "#0D1206" : "#FFFFFF", fontWeight: "700" }}
            >
              {t("save")}
            </GButtonText>
          </GButton>
        </View>
      )}
    </View>
  );
}

// ─── Row (collapsed) ──────────────────────────────────────────────────────

function Row({
  pal,
  row,
  expanded,
  onExpand,
}: {
  pal: Palette;
  row: FoodLibraryRow;
  expanded: boolean;
  onExpand: () => void;
}) {
  const { t } = useLocale();
  return (
    <GPressable
      onPress={onExpand}
      accessibilityLabel={`${row.name}, ${row.kcalPer100g} ${t("foods_kcal_label")}`}
      accessibilityState={{ expanded }}
      className="rounded-2xl"
      style={{
        backgroundColor: pal.card,
        borderWidth: 1,
        borderColor: expanded ? pal.brandSoft : pal.hairline,
        paddingLeft: 14,
        paddingRight: 14,
        paddingTop: 12,
        paddingBottom: 12,
      }}
    >
      <View className="flex-row items-center">
        <RNText
          numberOfLines={1}
          style={{
            color: pal.strong,
            fontSize: 15,
            fontWeight: "700",
            flexShrink: 1,
          }}
        >
          {row.name}
        </RNText>
        <View style={{ marginHorizontal: 8 }} />
        <RNText style={{ color: pal.brand, fontSize: 17, fontWeight: "800" }}>
          {row.kcalPer100g}
        </RNText>
        <RNText
          style={{ color: pal.muted, fontSize: 11, fontWeight: "600", marginLeft: 5 }}
        >
          {t("kcal")}
        </RNText>
      </View>
      <RNText style={{ color: pal.muted, fontSize: 12.5, marginTop: 4 }}>
        {t("protein")} {oneDecimal(row.proteinPer100g)} · {t("fat")}{" "}
        {oneDecimal(row.fatPer100g)} · {t("carbs")} {oneDecimal(row.carbsPer100g)}{" "}
        {t("grams")} / 100 {t("grams")}
      </RNText>
    </GPressable>
  );
}

// ─── Screen pattern ───────────────────────────────────────────────────────

export default function FoodLibraryPattern({ rows = [], on = {} }: Props) {
  const pal = usePalette();
  const { t } = useLocale();
  const insets = useSafeAreaInsets();
  const toast = useGToast();

  /** The row id currently expanded into the edit form; "new" = manual add. */
  const [expandedId, setExpandedId] = useState<string | null>(null);

  // Stage 0024: the search field's text — a live, case-insensitive
  // substring filter on the name. The list comes pre-sorted from
  // `listFoods()` (case-insensitive alphabetical), so filtering keeps
  // the order.
  const [query, setQuery] = useState("");

  const visibleRows = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return rows;
    return rows.filter((r) => r.name.toLowerCase().includes(q));
  }, [rows, query]);

  const notify = useCallback(
    (node: React.ReactNode, duration = 2600) => {
      toast.show({ placement: "top", render: () => node, duration });
    },
    [toast],
  );

  const toastCard = useMemo(
    () => ({
      backgroundColor: pal.card,
      borderColor: pal.hairline,
      borderWidth: 1,
      marginTop: insets.top + 4,
    }),
    [pal, insets.top],
  );

  const handleSave = (input: FoodLibrarySaveInput) => {
    on.onSave?.(input);
    setExpandedId(null);
    notify(
      <GToast style={toastCard}>
        <GToastTitle style={{ color: pal.strong }}>{t("foods_saved")}</GToastTitle>
      </GToast>,
    );
  };

  const handleDelete = (id: string) => {
    on.onDelete?.(id);
    setExpandedId(null);
    notify(
      <GToast style={toastCard}>
        <GToastTitle style={{ color: pal.strong }}>{t("foods_deleted")}</GToastTitle>
      </GToast>,
    );
  };

  return (
    <View className="flex-1" style={{ backgroundColor: pal.pageBg }}>
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === "ios" ? "padding" : "height"}
      >
        <ScrollView
          contentContainerStyle={{
            paddingTop: insets.top + 12,
            paddingBottom: insets.bottom + 28,
            paddingHorizontal: 16,
            gap: 10,
          }}
          showsVerticalScrollIndicator={false}
          keyboardShouldPersistTaps="handled"
        >
          {/* header row: back chip + title + add button */}
          <View
            style={{ flexDirection: "row", alignItems: "center", gap: 12 }}
          >
            <GPressable
              accessibilityLabel={t("charts_back")}
              onPress={() => on.onBack?.()}
              style={{
                width: 44,
                height: 44,
                borderRadius: 14,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: pal.card,
                borderWidth: 1,
                borderColor: pal.hairline,
              }}
            >
              <ArrowLeft size={20} color={pal.strong} strokeWidth={2.2} />
            </GPressable>
            <View className="flex-1">
              <RNText
                style={{
                  fontSize: 19,
                  fontWeight: "700",
                  letterSpacing: -0.4,
                  color: pal.strong,
                }}
              >
                {t("foods_title")}
              </RNText>
              <RNText style={{ fontSize: 12, color: pal.muted, marginTop: 2 }}>
                {t("foods_subtitle")}
              </RNText>
            </View>
            <GPressable
              onPress={() => setExpandedId((v) => (v === "new" ? null : "new"))}
              accessibilityLabel={t("foods_add")}
              className="items-center justify-center rounded-full"
              style={{
                width: 36,
                height: 36,
                backgroundColor: pal.brand,
              }}
            >
              <Plus
                size={18}
                color={pal.dark ? "#0D1206" : "#FFFFFF"}
                strokeWidth={2.4}
              />
            </GPressable>
          </View>

          {/* stage 0024: search — a live case-insensitive substring
              filter on the name; the X inside the field on the right
              clears it (user decision: inside the field, not beside) */}
          <GInput
            className="h-[44px] rounded-[14px] px-[12px]"
            style={{
              backgroundColor: pal.card,
              borderWidth: 1,
              borderColor: pal.hairline,
            }}
          >
            <GInputSlot>
              <Search size={16} color={pal.muted} />
            </GInputSlot>
            <GInputField
              style={{ color: pal.strong }}
              placeholder={t("foods_search_ph")}
              placeholderTextColor={pal.faint}
              accessibilityLabel={t("foods_search_ph")}
              autoCapitalize="none"
              value={query}
              onChangeText={setQuery}
            />
            {query.length > 0 ? (
              <GInputSlot>
                <GPressable
                  onPress={() => setQuery("")}
                  accessibilityLabel={t("foods_search_clear")}
                  className="items-center justify-center rounded-full"
                  style={{ width: 22, height: 22 }}
                >
                  <X size={14} color={pal.muted} strokeWidth={2.4} />
                </GPressable>
              </GInputSlot>
            ) : null}
          </GInput>

          {/* manual-add form (the header's "+") */}
          {expandedId === "new" ? (
            <View
              className="rounded-2xl"
              style={{
                backgroundColor: pal.card,
                borderWidth: 1,
                borderColor: pal.brandSoft,
              }}
            >
              <EditForm
                pal={pal}
                row={null}
                onSave={handleSave}
              />
            </View>
          ) : null}

          {/* stage 0024: the search matched nothing (the library itself
              is NOT empty — that state is below) */}
          {rows.length > 0 && visibleRows.length === 0 && expandedId !== "new" ? (
            <View
              className="items-center rounded-2xl"
              style={{
                backgroundColor: pal.card,
                borderWidth: 1,
                borderColor: pal.hairline,
                padding: 28,
                marginTop: 8,
              }}
            >
              <RNText
                style={{ color: pal.strong, fontSize: 15, fontWeight: "700" }}
              >
                {t("foods_search_empty")}
              </RNText>
              <RNText
                style={{
                  color: pal.muted,
                  fontSize: 13,
                  marginTop: 6,
                  textAlign: "center",
                }}
              >
                {t("foods_search_empty_hint")}
              </RNText>
            </View>
          ) : null}

          {rows.length === 0 && expandedId !== "new" ? (
            <View
              className="items-center rounded-2xl"
              style={{
                backgroundColor: pal.card,
                borderWidth: 1,
                borderColor: pal.hairline,
                padding: 28,
                marginTop: 8,
              }}
            >
              <RNText
                style={{ color: pal.strong, fontSize: 15, fontWeight: "700" }}
              >
                {t("foods_empty")}
              </RNText>
              <RNText
                style={{
                  color: pal.muted,
                  fontSize: 13,
                  marginTop: 6,
                  textAlign: "center",
                }}
              >
                {t("foods_empty_hint")}
              </RNText>
            </View>
          ) : null}

          {visibleRows.map((row) =>
            expandedId === row.id ? (
              <View
                key={row.id}
                className="rounded-2xl"
                style={{
                  backgroundColor: pal.card,
                  borderWidth: 1,
                  borderColor: pal.brandSoft,
                }}
              >
                <EditForm
                  pal={pal}
                  row={row}
                  onSave={handleSave}
                  onDelete={handleDelete}
                />
              </View>
            ) : (
              <Row
                key={row.id}
                pal={pal}
                row={row}
                expanded={false}
                onExpand={() => setExpandedId(row.id)}
              />
            ),
          )}
        </ScrollView>
      </KeyboardAvoidingView>
    </View>
  );
}
