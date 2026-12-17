import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { deleteFoodRef, listFoods, saveFoodRef } from "@/data/local";
import FoodLibraryPattern, {
  type FoodLibraryRow,
} from "@/components/patterns/food-library";
import { useAuth } from "@/store/auth";

/**
 * Stage 0021: the "Мои продукты" (foods library) page — the user's
 * per-100 g reference values behind the AI food estimates.
 *
 * Thin screen + pattern-component convention (stages 0006/0011/0017):
 * reads `foods` from the local DB via react-query (the offline-first
 * table the sync engine keeps in step with the server); writes are
 * local-first `saveFoodRef/deleteFoodRef` (DB + outbox → server) with
 * query invalidation.
 *
 * Lives inside the Food tab's nested Stack (see ../_layout.tsx), opened
 * from the top-right button of the Food page — the bottom tab bar stays
 * attached; tapping the «Еда» tab item or Android back returns to the
 * Food page.
 */
export default function FoodsScreen() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: rows = [] } = useQuery({
    queryKey: ["foods", user?.id],
    queryFn: () => (user ? listFoods(user.id) : []),
    enabled: !!user,
  });

  if (!user) return null;

  const invalidate = () => qc.invalidateQueries();

  const mapped: FoodLibraryRow[] = rows.map((f) => ({
    id: f.id,
    name: f.name,
    kcalPer100g: f.kcalPer100g,
    proteinPer100g: f.proteinPer100g,
    fatPer100g: f.fatPer100g,
    carbsPer100g: f.carbsPer100g,
  }));

  return (
    <FoodLibraryPattern
      rows={mapped}
      on={{
        onBack: () => router.back(),
        onSave: (input) => {
          saveFoodRef(
            user.id,
            input.id,
            input.name,
            {
              kcalPer100g: input.kcalPer100g,
              proteinPer100g: input.proteinPer100g,
              fatPer100g: input.fatPer100g,
              carbsPer100g: input.carbsPer100g,
            },
          );
          invalidate();
        },
        onDelete: (id) => {
          deleteFoodRef(user.id, id);
          invalidate();
        },
      }}
    />
  );
}
