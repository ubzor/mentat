import { eq } from "drizzle-orm";
import { z } from "zod";
import { parsePhrase } from "@mentat/ai";
import { foods } from "@mentat/db";
import { getAuthedUser } from "@/lib/auth";
import { db } from "@/lib/db";
import { createApp } from "@/lib/hono";

export const runtime = "nodejs";

const Body = z.object({
  text: z.string().trim().min(1).max(2000),
});

const app = createApp();

/**
 * Stage 0021: the user's foods library names go into the parse prompt
 * (parsePhrase's third argument) so the model can mark a food action
 * with `knownFood` (exact library name) when the phrase's food matches
 * one of them. Matched actions' kcal/macros are then filled
 * DETERMINISTICALLY from the library row (per-100 g × grams / 100) —
 * the model's own numbers are discarded, so known foods have zero
 * estimate variance. The match is case-insensitive and requires the
 * model's string to exist in the library verbatim (a hallucinated name
 * simply misses the lookup and falls back to the estimate path).
 */
app.post("/", async (c) => {
  const user = await getAuthedUser(c.req.raw);
  if (!user) return c.json({ error: "unauthorized" }, 401);

  const raw = await c.req.json().catch(() => null);
  const parsed = Body.safeParse(raw);
  if (!parsed.success) return c.json({ error: "invalid_body" }, 400);

  try {
    const d = await db();
    const userFoods = await d
      .select()
      .from(foods)
      .where(eq(foods.userId, user.id))
      .all();
    const names = userFoods.map((f) => f.name);

    const actions = await parsePhrase(parsed.data.text, user.locale, names);

    for (const action of actions) {
      if (action.type !== "food" || !action.knownFood) continue;
      const row = userFoods.find(
        (f) => f.name.toLowerCase() === action.knownFood!.trim().toLowerCase(),
      );
      // Deterministic fill — only when the portion weight is known.
      // Without grams there is no portion to scale the per-100 g values
      // to, so the LLM's portion estimate (stage-0020 guarded) stands.
      if (row && action.grams && action.grams > 0) {
        const k = action.grams / 100;
        action.kcal = Math.round(row.kcalPer100g * k);
        action.protein = +(row.proteinPer100g * k).toFixed(1);
        action.fat = +(row.fatPer100g * k).toFixed(1);
        action.carbs = +(row.carbsPer100g * k).toFixed(1);
      }
    }
    return c.json({ actions });
  } catch (err) {
    const message = err instanceof Error ? err.message : String(err);
    const isConfig = /AI_BASE_URL/.test(message);
    return c.json(
      { error: isConfig ? "ai_not_configured" : "ai_error", message },
      isConfig ? 503 : 502,
    );
  }
});

export async function POST(req: Request) {
  return app.fetch(req);
}
