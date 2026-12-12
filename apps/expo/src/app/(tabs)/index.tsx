import { useQuery } from "@tanstack/react-query";
import { Text as RNText, View } from "react-native";
import { AiInput } from "@/components/ai-input";
import { Card, MutedText, SectionTitle } from "@/components/ui-kit";
import { listFood, listMoney, listTasks } from "@/data/local";
import { useLocale } from "@/i18n";
import { useAuth } from "@/store/auth";

/**
 * "Today" in the device's local time (stage 6): the UTC-based
 * `toISOString().slice(0, 10)` would mislabel the day before 03:00 at
 * UTC+3 and desync from the Food page's local-day grouping.
 */
function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

export default function HomeScreen() {
  const { t } = useLocale();
  const { user } = useAuth();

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

  const t0 = today();
  const activeTasks = tasks.filter((x) => !x.done).length;
  const moneyToday = money
    .filter((x) => x.date === t0)
    .reduce((s, x) => s + (x.type === "income" ? x.amountCents : -x.amountCents), 0);
  const kcalToday = food
    .filter((x) => x.eatenAt.slice(0, 10) === t0)
    .reduce((s, x) => s + x.kcal, 0);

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
              {(moneyToday / 100).toFixed(2)}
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
