import { createApp } from "@/lib/hono";
import { desc, eq } from "drizzle-orm";
import { foodCreateSchema, foodEntries, newId } from "@mentat/db";
import { getAuthedUser } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";

const app = createApp();

app.get("/", async (c) => {
  const user = await getAuthedUser(c.req.raw);
  if (!user) return c.json({ error: "unauthorized" }, 401);
  const d = await db();
  const rows = await d
    .select()
    .from(foodEntries)
    .where(eq(foodEntries.userId, user.id))
    .orderBy(desc(foodEntries.eatenAt))
    .all();
  return c.json({ entries: rows });
});

app.post("/", async (c) => {
  const user = await getAuthedUser(c.req.raw);
  if (!user) return c.json({ error: "unauthorized" }, 401);
  const raw = await c.req.json().catch(() => null);
  const parsed = foodCreateSchema.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: "invalid_body", issues: parsed.error.issues }, 400);
  }
  const id = newId();
  const d = await db();
  await d
    .insert(foodEntries)
    .values({
      id,
      userId: user.id,
      title: parsed.data.title,
      kcal: parsed.data.kcal,
      protein: parsed.data.protein ?? null,
      fat: parsed.data.fat ?? null,
      carbs: parsed.data.carbs ?? null,
      grams: parsed.data.grams ?? null,
      eatenAt: parsed.data.eatenAt ?? new Date().toISOString(),
    })
    .run();
  const created = await d
    .select()
    .from(foodEntries)
    .where(eq(foodEntries.id, id))
    .get();
  return c.json({ entry: created }, 201);
});

export async function GET(req: Request) {
  return app.fetch(req);
}

export async function POST(req: Request) {
  return app.fetch(req);
}
