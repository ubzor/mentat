import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  Pressable,
  ScrollView,
  Text as RNText,
  TextInput,
  View,
} from "react-native";
import type { MoneyType } from "@mentat/db";
import {
  createMoney,
  deleteMoney,
  listMoney,
  updateMoney,
} from "@/data/local";
import { useLocale } from "@/i18n";
import { useAuth } from "@/store/auth";
import { Card, MutedText, SectionTitle } from "@/components/ui-kit";

const inputStyle =
  "rounded-xl border border-gray-300 bg-white px-3 py-2 text-gray-900";

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/** "1 234,56" -> 123456 (cents) */
function parseAmount(raw: string): number {
  const norm = raw.replace(/\s/g, "").replace(",", ".");
  const n = Number(norm);
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100);
}

function formatCents(cents: number): string {
  return (cents / 100).toFixed(2).replace(".", ",");
}

const typeLabels: Record<MoneyType, string> = {
  expense: "expense",
  purchase: "purchase",
  income: "income",
};

const typeColors: Record<MoneyType, string> = {
  expense: "bg-red-50 text-red-700",
  purchase: "bg-amber-50 text-amber-700",
  income: "bg-green-50 text-green-700",
};

export default function MoneyScreen() {
  const { t } = useLocale();
  const { user } = useAuth();
  const qc = useQueryClient();

  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [type, setType] = useState<MoneyType>("expense");
  const [date, setDate] = useState(today());

  const { data: money = [] } = useQuery({
    queryKey: ["money", user?.id],
    queryFn: () => (user ? listMoney(user.id) : []),
    enabled: !!user,
  });

  const t0 = today();
  const todayTotal = money
    .filter((x) => x.date === t0)
    .reduce((s, x) => s + (x.type === "income" ? x.amountCents : -x.amountCents), 0);

  const add = () => {
    if (!user || !title.trim() || !amount.trim()) return;
    createMoney(user.id, {
      title: title.trim(),
      amountCents: parseAmount(amount),
      type,
      date: date.trim() || t0,
    });
    qc.invalidateQueries();
    setTitle("");
    setAmount("");
    setType("expense");
    setDate(t0);
    setAdding(false);
  };

  const remove = (id: string) => {
    if (!user) return;
    deleteMoney(user.id, id);
    qc.invalidateQueries();
  };

  return (
    <ScrollView className="flex-1 gap-3 bg-gray-50 p-4">
      <Card>
        <View className="flex-row items-center justify-between">
          <SectionTitle className="mb-0">{t("day_total")}</SectionTitle>
          <RNText
            className={`text-lg font-bold ${
              todayTotal < 0 ? "text-red-600" : "text-green-600"
            }`}
          >
            {todayTotal < 0 ? "-" : ""}
            {formatCents(Math.abs(todayTotal))}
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
            placeholder={t("title")}
            placeholderTextColor="#9ca3af"
            value={title}
            onChangeText={setTitle}
          />
          <View className="mt-2 flex-row gap-2">
            <TextInput
              className={`flex-1 ${inputStyle}`}
              placeholder={t("amount")}
              placeholderTextColor="#9ca3af"
              keyboardType="decimal-pad"
              value={amount}
              onChangeText={setAmount}
            />
            <TextInput
              className={`w-32 ${inputStyle}`}
              placeholder="YYYY-MM-DD"
              placeholderTextColor="#9ca3af"
              value={date}
              onChangeText={setDate}
            />
          </View>
          <View className="mt-2 flex-row gap-2">
            {(Object.keys(typeLabels) as MoneyType[]).map((k) => (
              <Pressable
                key={k}
                onPress={() => setType(k)}
                className={`flex-1 items-center rounded-xl py-2 ${
                  type === k ? "bg-blue-600" : "bg-gray-100"
                }`}
              >
                <RNText
                  className={`text-sm ${
                    type === k ? "font-semibold text-white" : "text-gray-600"
                  }`}
                >
                  {t(typeLabels[k])}
                </RNText>
              </Pressable>
            ))}
          </View>
          <View className="mt-3 flex-row gap-2">
            <Pressable
              onPress={add}
              disabled={!title.trim() || !amount.trim()}
              className={`flex-1 items-center rounded-xl bg-blue-600 py-2 ${
                !title.trim() || !amount.trim() ? "opacity-50" : ""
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

      {money.length === 0 && (
        <MutedText className="text-center">{t("empty_money")}</MutedText>
      )}

      {money.map((m) => (
        <MoneyRow
          key={m.id}
          id={m.id}
          title={m.title}
          amountCents={m.amountCents}
          type={m.type}
          date={m.date}
          onEdit={(patch) => {
            if (!user) return;
            updateMoney(user.id, m.id, patch);
            qc.invalidateQueries();
          }}
          onDelete={() => remove(m.id)}
        />
      ))}
    </ScrollView>
  );
}

function MoneyRow({
  id,
  title,
  amountCents,
  type,
  date,
  onEdit,
  onDelete,
}: {
  id: string;
  title: string;
  amountCents: number;
  type: MoneyType;
  date: string;
  onEdit: (patch: {
    title?: string;
    amountCents?: number;
    type?: MoneyType;
    date?: string;
  }) => void;
  onDelete: () => void;
}) {
  const { t } = useLocale();
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(title);
  const [draftAmount, setDraftAmount] = useState(
    (amountCents / 100).toFixed(2).replace(".", ","),
  );
  const [draftType, setDraftType] = useState<MoneyType>(type);
  const [draftDate, setDraftDate] = useState(date);

  const sign = type === "income" ? "+" : "-";

  return (
    <Card>
      {!editing ? (
        <View className="flex-row items-center gap-2">
          <View className="flex-1">
            <RNText className="text-base text-gray-900">{title}</RNText>
            <View className="mt-0.5 flex-row items-center gap-2">
              <MutedText>{date}</MutedText>
              <RNText className={`rounded-full px-2 py-0.5 text-xs ${typeColors[type]}`}>
                {t(typeLabels[type])}
              </RNText>
            </View>
          </View>
          <RNText
            className={`text-base font-semibold ${
              type === "income" ? "text-green-600" : "text-gray-900"
            }`}
          >
            {sign}
            {formatCents(Math.abs(amountCents))}
          </RNText>
          <Pressable
            onPress={() => {
              setDraftTitle(title);
              setDraftAmount((amountCents / 100).toFixed(2).replace(".", ","));
              setDraftType(type);
              setDraftDate(date);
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
              placeholder={t("amount")}
              placeholderTextColor="#9ca3af"
              keyboardType="decimal-pad"
              value={draftAmount}
              onChangeText={setDraftAmount}
            />
            <TextInput
              className={`w-32 ${inputStyle}`}
              placeholder="YYYY-MM-DD"
              placeholderTextColor="#9ca3af"
              value={draftDate}
              onChangeText={setDraftDate}
            />
          </View>
          <View className="mt-2 flex-row gap-2">
            {(Object.keys(typeLabels) as MoneyType[]).map((k) => (
              <Pressable
                key={k}
                onPress={() => setDraftType(k)}
                className={`flex-1 items-center rounded-xl py-2 ${
                  draftType === k ? "bg-blue-600" : "bg-gray-100"
                }`}
              >
                <RNText
                  className={`text-sm ${
                    draftType === k ? "font-semibold text-white" : "text-gray-600"
                  }`}
                >
                  {t(typeLabels[k])}
                </RNText>
              </Pressable>
            ))}
          </View>
          <View className="mt-3 flex-row gap-2">
            <Pressable
              onPress={() => {
                onEdit({
                  title: draftTitle.trim() || title,
                  amountCents: parseAmount(draftAmount) || amountCents,
                  type: draftType,
                  date: draftDate.trim() || date,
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
