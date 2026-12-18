import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useMemo } from "react";
import { api } from "@/api/client";
import {
  createFood,
  deleteFood,
  findFoodRefByName,
  listFood,
  seedFoodRef,
  updateFood,
} from "@/data/local";
import NutritionLogPattern, {
  matchCatalog,
  rowsToData,
  type Actions,
  type Data,
  type FoodLogEntry,
  type FoodUpdatePatch,
} from "@/components/patterns/nutrition-log";
import { useToday } from "@/lib/use-today";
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
  // Stage 0012: the local day, flipping at midnight — the 7-day window's
  // anchor and a memo dep, so "Сегодня" slides to the new day.
  const today = useToday();

  const { data: food = [] } = useQuery({
    queryKey: ["food", user?.id],
    queryFn: () => (user ? listFood(user.id) : []),
    enabled: !!user,
  });

  const data = useMemo<Data | null>(
    () => (user ? rowsToData(food, today) : null),
    [food, user, today],
  );

  if (!user || !data) return null;

  const invalidate = () => qc.invalidateQueries();

  const on: Actions = {
    onAdd: async ({ title, grams }) => {
      // Stage 0021: a foods-library hit is answered locally and
      // DETERMINISTICALLY from the per-100 g row — no AI call (offline-
      // safe, instant, zero variance). The name key is case- and
      // word-order-insensitive ("индейка жареная" = "жареная индейка").
      const known = findFoodRefByName(user.id, title);
      if (known) {
        const k = grams / 100;
        createFood(user.id, {
          title,
          kcal: Math.round(known.kcalPer100g * k),
          protein: +(known.proteinPer100g * k).toFixed(1),
          fat: +(known.fatPer100g * k).toFixed(1),
          carbs: +(known.carbsPer100g * k).toFixed(1),
          grams,
          eatenAt: new Date().toISOString(),
        });
        invalidate();
        return;
      }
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
      // First-time food → seed the library from the estimate (insert-
      // if-absent; the server's food-estimate route already did the same
      // lookup server-side, so a hit here means a genuinely new food).
      seedFoodRef(user.id, title, {
        kcalPer100g: Math.round((est.kcal * 100) / grams),
        proteinPer100g: +((est.protein * 100) / grams).toFixed(1),
        fatPer100g: +((est.fat * 100) / grams).toFixed(1),
        carbsPer100g: +((est.carbs * 100) / grams).toFixed(1),
      });
      invalidate();
    },

    onUpdate: async (entry: FoodLogEntry, patch: FoodUpdatePatch) => {
      // stage 0008 (optimistic edit): the pattern has ALREADY shown the new
      // title/grams on the row (kcal slot switched to the spinner) and
      // collapsed the form — this function's only job is to produce the
      // COMPLETE new row and persist it (local DB + outbox → server). The
      // DB keeps the last complete row until then, so on a rejection
      // (AI estimate failed) nothing is written and the pattern rolls the
      // row back to its last values.
      //
      // A title that still matches the catalogue re-derives values from
      // the catalogue × grams (deterministic, no AI). ANY non-catalogue
      // change re-estimates via AI — including a pure rename: the food
      // itself changed, so the stored values are stale.
      const title = patch.title ?? entry.title;
      const grams = patch.grams ?? entry.grams;
      const f = matchCatalog(title);
      if (f) {
        const g = grams ?? f.grams;
        const k = f.grams > 0 ? g / f.grams : 1;
        updateFood(user.id, entry.id, {
          title,
          kcal: Math.round(f.kcal * k),
          protein: +(f.p * k).toFixed(1),
          fat: +(f.f * k).toFixed(1),
          carbs: +(f.c * k).toFixed(1),
          grams: Math.round(g),
        });
      } else if (grams != null) {
        // Stage 0021: same split as onAdd — a renamed-onto-library title
        // re-derives values deterministically from the table row; only a
        // genuinely non-library title goes to the AI (and then seeds the
        // library from the estimate).
        const known = findFoodRefByName(user.id, title);
        if (known) {
          const k = grams / 100;
          updateFood(user.id, entry.id, {
            title,
            kcal: Math.round(known.kcalPer100g * k),
            protein: +(known.proteinPer100g * k).toFixed(1),
            fat: +(known.fatPer100g * k).toFixed(1),
            carbs: +(known.carbsPer100g * k).toFixed(1),
            grams,
          });
        } else {
          const est = await api.aiFoodEstimate(title, grams, token!);
          updateFood(user.id, entry.id, {
            title,
            kcal: est.kcal,
            protein: est.protein,
            fat: est.fat,
            carbs: est.carbs,
            grams,
          });
          seedFoodRef(user.id, title, {
            kcalPer100g: Math.round((est.kcal * 100) / grams),
            proteinPer100g: +((est.protein * 100) / grams).toFixed(1),
            fatPer100g: +((est.fat * 100) / grams).toFixed(1),
            carbsPer100g: +((est.carbs * 100) / grams).toFixed(1),
          });
        }
      } else {
        // non-catalogue entry stored without grams — the server estimate
        // requires a positive grams, so only the title can be updated
        // (the stored values stay; they belong to this food's name only
        // in the degenerate no-grams case).
        updateFood(user.id, entry.id, { title });
      }
      invalidate();
    },

    onDelete: (entry: FoodLogEntry) => {
      // per-id delete — same-name duplicates no longer collide (stage-4 bug).
      deleteFood(user.id, entry.id);
      invalidate();
    },

    // Stage 0021: the top-right button in the Food page header pushes
    // the foods-library ("Мои продукты") page INSIDE the Food tab's
    // nested Stack — the bottom tab bar stays attached, and tapping the
    // «Еда» tab item or pressing Android back returns to this page.
    onOpenFoods: () => router.push("/food/foods"),

    // Stage 0024: the header's ChartLine chip (left of the book) pushes
    // the Food charts page (kcal/day + macros/day, dashed limit/goal
    // lines, 7/30/90-day window) inside the same nested Stack.
    onOpenCharts: () => router.push("/food/charts"),
  };

  return <NutritionLogPattern data={data} on={on} />;
}
