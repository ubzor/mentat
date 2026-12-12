import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import { api } from "@/api/client";
import { createFood, deleteFood, listFood, updateFood } from "@/data/local";
import NutritionLogPattern, {
  matchCatalog,
  rowsToData,
  type Actions,
  type Data,
  type FoodLogEntry,
  type FoodUpdatePatch,
} from "@/components/patterns/nutrition-log";
import { useAuth } from "@/store/auth";

/**
 * Stage 0006: the Food tab runs on real data.
 *
 * Reads: `food_entries` from the local DB (react-query, Home/tasks
 * convention) — the offline-first table the sync engine keeps in step with
 * the server. Writes: local-first `createFood/updateFood/deleteFood`
 * (DB + outbox → server) with query invalidation; the global
 * `onDataChanged → invalidateQueries()` in the tabs layout picks up
 * server pulls.
 *
 * Manual add = name + grams only: the server AI estimates kcal + macros
 * (`/api/ai/food-estimate`), so the app has no macro inputs.
 */
export default function FoodScreen() {
  const { user, token } = useAuth();
  const qc = useQueryClient();

  const { data: food = [] } = useQuery({
    queryKey: ["food", user?.id],
    queryFn: () => (user ? listFood(user.id) : []),
    enabled: !!user,
  });

  const data = useMemo<Data | null>(
    () => (user ? rowsToData(food) : null),
    [food, user],
  );

  if (!user || !data) return null;

  const invalidate = () => qc.invalidateQueries();

  const on: Actions = {
    onAdd: async ({ title, grams }) => {
      const est = await api.aiFoodEstimate(title, grams, token!);
      createFood(user.id, {
        title,
        kcal: est.kcal,
        protein: est.protein,
        fat: est.fat,
        carbs: est.carbs,
        grams,
        eatenAt: new Date().toISOString(),
      });
      invalidate();
    },

    onUpdate: async (entry: FoodLogEntry, patch: FoodUpdatePatch) => {
      // round 3: grams are the only quantity and the name is editable for
      // EVERY entry — the catalogue match follows the (possibly new) title:
      // a name that still matches the catalogue re-derives values from the
      // grams (canonical kcal model); a renamed entry leaves the catalogue
      // and becomes an AI-estimated one.
      const title = patch.title ?? entry.title;
      const f = matchCatalog(title);
      if (f) {
        const g = patch.grams ?? entry.grams ?? f.grams;
        const k = f.grams > 0 ? g / f.grams : 1;
        updateFood(user.id, entry.id, {
          title,
          kcal: Math.round(f.kcal * k),
          protein: +(f.p * k).toFixed(1),
          fat: +(f.f * k).toFixed(1),
          carbs: +(f.c * k).toFixed(1),
          grams: Math.round(g),
        });
      } else {
        // non-catalogue (or renamed out of the catalogue): name + grams; a
        // grams change re-estimates via AI.
        const grams = patch.grams ?? entry.grams;
        if (grams != null && grams !== entry.grams) {
          const est = await api.aiFoodEstimate(title, grams, token!);
          updateFood(user.id, entry.id, {
            title,
            kcal: est.kcal,
            protein: est.protein,
            fat: est.fat,
            carbs: est.carbs,
            grams,
          });
        } else {
          updateFood(user.id, entry.id, { title });
        }
      }
      invalidate();
    },

    onDelete: (entry: FoodLogEntry) => {
      // per-id delete — same-name duplicates no longer collide (stage-4 bug).
      deleteFood(user.id, entry.id);
      invalidate();
    },
  };

  return <NutritionLogPattern data={data} on={on} />;
}
