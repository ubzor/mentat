import { eq } from "drizzle-orm";
import { createApp } from "@/lib/hono";
import { z } from "zod";
import { estimateFoodValues } from "@mentat/ai";
import { foods } from "@mentat/db";
import { getAuthedUser } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";

const Body = z.object({
  title: z.string().trim().min(1).max(200),
  grams: z.number().finite().positive().max(100_000),
});

const app = createApp();

/**
 * Manual food add: the client sends only the name and the amount in grams;
 * the AI estimates kcal + macros (stage 0006 — no macro inputs in the app).
 */
app.post("/", async (c) => {
  const user = await getAuthedUser(c.req.raw);
  if (!user) return c.json({ error: "unauthorized" }, 401);

  const raw = await c.req.json().catch(() => null);
  const parsed = Body.safeParse(raw);
  if (!parsed.success) return c.json({ error: "invalid_body" }, 400);

  const { title, grams } = parsed.data;

  // Stage 0021: a library hit is answered DETERMINISTICALLY from the
  // table row (per-100 g × grams / 100) — no LLM call, zero variance.
  // The client already does the same lookup against its local replica
  // before calling this endpoint (offline + instant); this is the
  // server-side backstop for a stale/empty local replica.
  const d = await db();
  const userFoods = await d.select().from(foods).where(eq(foods.userId, user.id)).all();
  const known = userFoods.find(
    (f) => f.name.toLowerCase() === title.trim().toLowerCase(),
  );
  if (known) {
    const k = grams / 100;
    return c.json({
      kcal: Math.round(known.kcalPer100g * k),
      protein: +(known.proteinPer100g * k).toFixed(1),
      fat: +(known.fatPer100g * k).toFixed(1),
      carbs: +(known.carbsPer100g * k).toFixed(1),
    });
  }

  try {
    const estimate = await estimateFoodValues(title, grams, user.locale);
    return c.json(estimate);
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
