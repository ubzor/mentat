import { useQuery } from "@tanstack/react-query";
import { Text as RNText, View } from "react-native";
import { AiInput } from "@/components/ai-input";
import { Card, MutedText, SectionTitle } from "@/components/ui-kit";
import { listFood, listMoney, listTasks } from "@/data/local";
import { useLocale } from "@/i18n";
import { localIso, useToday } from "@/lib/use-today";
import { useAuth } from "@/store/auth";
import { placeMoney, useCurrency } from "@/store/currency";

/**
 * Stage 0012: the "Сегодня" card filters rows by the local day, so it
 * must re-render when the calendar rolls over at midnight — `useToday()`
 * flips at 00:00 (and on foreground). (The day stays local-time based:
 * UTC `toISOString().slice(0, 10)` would mislabel the day before 03:00
 * at UTC+3 and desync from the Food page's local-day grouping.)
 */
export default function HomeScreen() {
  const { t, locale } = useLocale();
  const { user } = useAuth();
  const { currency } = useCurrency();
  const today = useToday();

  const { data: tasks = [] } = useQuery({
    queryKey: ["tasks", user?.id],
    queryFn: () => (user ? listTasks(user.id) : []),
    enabled: !!user,
  });
  const { data: money = [] } = useQuery({
    queryKey: ["money", user?.id],
    queryFn: () => (user ? listMoney(user.id) : []),
    enabled: !!user,
  });
  const { data: food = [] } = useQuery({
    queryKey: ["food", user?.id],
    queryFn: () => (user ? listFood(user.id) : []),
    enabled: !!user,
  });

  const t0 = localIso(today);
  const activeTasks = tasks.filter((x) => !x.done).length;
  const moneyToday = money
    .filter((x) => x.date === t0)
    .reduce((s, x) => s + (x.type === "income" ? x.amountCents : -x.amountCents), 0);
  // Stage 0012: group food by the LOCAL day, like the Food tab does —
  // `eatenAt.slice(0, 10)` is the UTC date of the ISO string, which
  // miscounts entries logged between local 00:00 and 03:00 (UTC+3).
  const kcalToday = food
    .filter((x) => localIso(new Date(x.eatenAt)) === t0)
    .reduce((s, x) => s + x.kcal, 0);

  // Stage 0015: the money value carries the user's display currency
  // (symbol + locale formatting; the cents are never converted).
  const moneyTag = locale === "ru" ? "ru-RU" : "en-US";
  const moneyLabel =
    (moneyToday < 0 ? "\u2212" : "") +
    placeMoney(
      moneyTag,
      currency,
      // decimals only when cents are non-zero — integer totals show no
      // ",00" tail (same rule as the Money tab)
      (Math.abs(moneyToday) / 100).toLocaleString(moneyTag, {
        minimumFractionDigits: Math.abs(moneyToday) % 100 !== 0 ? 2 : 0,
        maximumFractionDigits: 2,
      }),
    );

  return (
    <View className="flex-1 gap-3 bg-gray-50 p-4">
      <AiInput />
      <Card>
        <SectionTitle>{t("home_today")}</SectionTitle>
        <View className="flex-row gap-2">
          <View className="flex-1 items-center rounded-xl bg-gray-100 p-3">
            <RNText className="text-2xl font-bold text-gray-900">
              {activeTasks}
            </RNText>
            <MutedText>{t("home_tasks")}</MutedText>
          </View>
          <View className="flex-1 items-center rounded-xl bg-gray-100 p-3">
            <RNText className="text-2xl font-bold text-gray-900">
              {moneyLabel}
            </RNText>
            <MutedText>{t("day_total")}</MutedText>
          </View>
          <View className="flex-1 items-center rounded-xl bg-gray-100 p-3">
            <RNText className="text-2xl font-bold text-gray-900">
              {kcalToday}
            </RNText>
            <MutedText>{t("kcal")}</MutedText>
          </View>
        </View>
      </Card>
    </View>
  );
}
