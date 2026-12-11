import NutritionLogPattern from "@/components/patterns/nutrition-log";

// Stage 0004: the Food tab is the reconstructed gluestack "Nutrition log"
// pattern screen (sample data, self-contained). The old local-CRUD surface is
// removed for this stage — it will be reworked against this surface later.
// The Home tab's "today, kcal" card still reads the local `food` table.
export default function FoodScreen() {
  return <NutritionLogPattern />;
}
