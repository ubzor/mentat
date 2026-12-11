import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  Pressable,
  ScrollView,
  Text as RNText,
  TextInput,
  View,
} from "react-native";
import {
  createFood,
  deleteFood,
  listFood,
  updateFood,
} from "@/data/local";
import { useLocale } from "@/i18n";
import { useAuth } from "@/store/auth";
import { Card, MutedText, SectionTitle } from "@/components/ui-kit";

const inputStyle =
  "rounded-xl border border-gray-300 bg-white px-3 py-2 text-gray-900";

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function parseNum(raw: string): number | null {
  const n = Number(raw.replace(",", "."));
  return Number.isFinite(n) ? n : null;
}

export default function FoodScreen() {
  const { t } = useLocale();
  const { user } = useAuth();
  const qc = useQueryClient();

  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [kcal, setKcal] = useState("");
  const [protein, setProtein] = useState("");
  const [fat, setFat] = useState("");
  const [carbs, setCarbs] = useState("");

  const { data: food = [] } = useQuery({
    queryKey: ["food", user?.id],
    queryFn: () => (user ? listFood(user.id) : []),
    enabled: !!user,
  });

  const t0 = today();
  const kcalToday = food
    .filter((x) => x.eatenAt.slice(0, 10) === t0)
    .reduce((s, x) => s + x.kcal, 0);

  const add = () => {
    if (!user || !title.trim()) return;
    createFood(user.id, {
      title: title.trim(),
      kcal: parseNum(kcal) ?? 0,
      protein: parseNum(protein),
      fat: parseNum(fat),
      carbs: parseNum(carbs),
    });
    qc.invalidateQueries();
    setTitle("");
    setKcal("");
    setProtein("");
    setFat("");
    setCarbs("");
    setAdding(false);
  };

  const remove = (id: string) => {
    if (!user) return;
    deleteFood(user.id, id);
    qc.invalidateQueries();
  };

  return (
    <ScrollView className="flex-1 gap-3 bg-gray-50 p-4">
      <Card>
        <View className="flex-row items-center justify-between">
          <SectionTitle className="mb-0">{t("day_kcal")}</SectionTitle>
          <RNText className="text-lg font-bold text-gray-900">
            {kcalToday}
          </RNText>
        </View>
      </Card>

      {!adding ? (
        <Pressable
          onPress={() => setAdding(true)}
          className="rounded-xl border border-dashed border-gray-300 bg-white px-4 py-3"
        >
          <RNText className="text-gray-500">+ {t("add")}</RNText>
        </Pressable>
      ) : (
        <Card>
          <TextInput
            className={inputStyle}
            placeholder={t("what")}
            placeholderTextColor="#9ca3af"
            value={title}
            onChangeText={setTitle}
          />
          <View className="mt-2 flex-row gap-2">
            <TextInput
              className={`flex-1 ${inputStyle}`}
              placeholder={`${t("kcal")}`}
              placeholderTextColor="#9ca3af"
              keyboardType="numeric"
              value={kcal}
              onChangeText={setKcal}
            />
            <TextInput
              className={`flex-1 ${inputStyle}`}
              placeholder={`${t("protein")}, ${t("grams")}`}
              placeholderTextColor="#9ca3af"
              keyboardType="numeric"
              value={protein}
              onChangeText={setProtein}
            />
            <TextInput
              className={`flex-1 ${inputStyle}`}
              placeholder={`${t("fat")}, ${t("grams")}`}
              placeholderTextColor="#9ca3af"
              keyboardType="numeric"
              value={fat}
              onChangeText={setFat}
            />
          </View>
          <TextInput
            className={`mt-2 ${inputStyle}`}
            placeholder={`${t("carbs")}, ${t("grams")}`}
            placeholderTextColor="#9ca3af"
            keyboardType="numeric"
            value={carbs}
            onChangeText={setCarbs}
          />
          <View className="mt-3 flex-row gap-2">
            <Pressable
              onPress={add}
              disabled={!title.trim()}
              className={`flex-1 items-center rounded-xl bg-blue-600 py-2 ${
                !title.trim() ? "opacity-50" : ""
              }`}
            >
              <RNText className="font-semibold text-white">{t("save")}</RNText>
            </Pressable>
            <Pressable
              onPress={() => setAdding(false)}
              className="flex-1 items-center rounded-xl border border-gray-300 py-2"
            >
              <RNText className="text-gray-700">{t("cancel")}</RNText>
            </Pressable>
          </View>
        </Card>
      )}

      {food.length === 0 && (
        <MutedText className="text-center">{t("empty_food")}</MutedText>
      )}

      {food.map((f) => (
        <FoodRow
          key={f.id}
          id={f.id}
          title={f.title}
          kcal={f.kcal}
          protein={f.protein}
          fat={f.fat}
          carbs={f.carbs}
          eatenAt={f.eatenAt}
          onEdit={(patch) => {
            if (!user) return;
            updateFood(user.id, f.id, patch);
            qc.invalidateQueries();
          }}
          onDelete={() => remove(f.id)}
        />
      ))}
    </ScrollView>
  );
}

function FoodRow({
  id,
  title,
  kcal,
  protein,
  fat,
  carbs,
  eatenAt,
  onEdit,
  onDelete,
}: {
  id: string;
  title: string;
  kcal: number;
  protein: number | null;
  fat: number | null;
  carbs: number | null;
  eatenAt: string;
  onEdit: (patch: {
    title?: string;
    kcal?: number;
    protein?: number | null;
    fat?: number | null;
    carbs?: number | null;
  }) => void;
  onDelete: () => void;
}) {
  const { t } = useLocale();
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(title);
  const [draftKcal, setDraftKcal] = useState(String(kcal));
  const [draftProtein, setDraftProtein] = useState(
    protein != null ? String(protein) : "",
  );
  const [draftFat, setDraftFat] = useState(fat != null ? String(fat) : "");
  const [draftCarbs, setDraftCarbs] = useState(
    carbs != null ? String(carbs) : "",
  );

  const macro =
    protein != null || fat != null || carbs != null
      ? `${t("protein")}: ${protein ?? "–"} · ${t("fat")}: ${fat ?? "–"} · ${t(
          "carbs",
        )}: ${carbs ?? "–"}`
      : null;

  return (
    <Card>
      {!editing ? (
        <View className="flex-row items-center gap-2">
          <View className="flex-1">
            <RNText className="text-base text-gray-900">{title}</RNText>
            <MutedText>
              {eatenAt.slice(0, 16).replace("T", " ")} · {kcal} {t("kcal")}
            </MutedText>
            {macro && <MutedText className="mt-0.5">{macro}</MutedText>}
          </View>
          <Pressable
            onPress={() => {
              setDraftTitle(title);
              setDraftKcal(String(kcal));
              setDraftProtein(protein != null ? String(protein) : "");
              setDraftFat(fat != null ? String(fat) : "");
              setDraftCarbs(carbs != null ? String(carbs) : "");
              setEditing(true);
            }}
            className="rounded-lg px-2 py-1"
          >
            <RNText className="text-sm text-blue-600">{t("edit")}</RNText>
          </Pressable>
          <Pressable onPress={onDelete} className="rounded-lg px-2 py-1">
            <RNText className="text-sm text-red-600">{t("delete")}</RNText>
          </Pressable>
        </View>
      ) : (
        <View>
          <TextInput
            className={inputStyle}
            value={draftTitle}
            onChangeText={setDraftTitle}
          />
          <View className="mt-2 flex-row gap-2">
            <TextInput
              className={`flex-1 ${inputStyle}`}
              placeholder={`${t("kcal")}`}
              placeholderTextColor="#9ca3af"
              keyboardType="numeric"
              value={draftKcal}
              onChangeText={setDraftKcal}
            />
            <TextInput
              className={`flex-1 ${inputStyle}`}
              placeholder={`${t("protein")}, ${t("grams")}`}
              placeholderTextColor="#9ca3af"
              keyboardType="numeric"
              value={draftProtein}
              onChangeText={setDraftProtein}
            />
            <TextInput
              className={`flex-1 ${inputStyle}`}
              placeholder={`${t("fat")}, ${t("grams")}`}
              placeholderTextColor="#9ca3af"
              keyboardType="numeric"
              value={draftFat}
              onChangeText={setDraftFat}
            />
          </View>
          <TextInput
            className={`mt-2 ${inputStyle}`}
            placeholder={`${t("carbs")}, ${t("grams")}`}
            placeholderTextColor="#9ca3af"
            keyboardType="numeric"
            value={draftCarbs}
            onChangeText={setDraftCarbs}
          />
          <View className="mt-3 flex-row gap-2">
            <Pressable
              onPress={() => {
                onEdit({
                  title: draftTitle.trim() || title,
                  kcal: parseNum(draftKcal) ?? kcal,
                  protein: draftProtein.trim() ? parseNum(draftProtein) : null,
                  fat: draftFat.trim() ? parseNum(draftFat) : null,
                  carbs: draftCarbs.trim() ? parseNum(draftCarbs) : null,
                });
                setEditing(false);
              }}
              disabled={!draftTitle.trim()}
              className={`flex-1 items-center rounded-xl bg-blue-600 py-2 ${
                !draftTitle.trim() ? "opacity-50" : ""
              }`}
            >
              <RNText className="font-semibold text-white">{t("save")}</RNText>
            </Pressable>
            <Pressable
              onPress={() => setEditing(false)}
              className="flex-1 items-center rounded-xl border border-gray-300 py-2"
            >
              <RNText className="text-gray-700">{t("cancel")}</RNText>
            </Pressable>
          </View>
        </View>
      )}
    </Card>
  );
}
