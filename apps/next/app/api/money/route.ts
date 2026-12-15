import { createApp } from "@/lib/hono";
import { desc, eq } from "drizzle-orm";
import { z } from "zod";
import { moneyCreateSchema, moneyEntries, newId } from "@mentat/db";
import { getAuthedUser } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

const app = createApp();

app.get("/", async (c) => {
  const user = await getAuthedUser(c.req.raw);
  if (!user) return c.json({ error: "unauthorized" }, 401);
  const d = await db();
  const rows = await d
    .select()
    .from(moneyEntries)
    .where(eq(moneyEntries.userId, user.id))
    .orderBy(desc(moneyEntries.date), desc(moneyEntries.createdAt))
    .all();
  return c.json({ entries: rows });
});

app.post("/", async (c) => {
  const user = await getAuthedUser(c.req.raw);
  if (!user) return c.json({ error: "unauthorized" }, 401);
  const raw = await c.req.json().catch(() => null);
  const parsed = moneyCreateSchema.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: "invalid_body", issues: parsed.error.issues }, 400);
  }
  const id = newId();
  const d = await db();
  await d
    .insert(moneyEntries)
    .values({
      id,
      userId: user.id,
      title: parsed.data.title,
      amountCents: Math.round(parsed.data.amount * 100),
      type: parsed.data.type ?? "expense",
      category: parsed.data.category ?? "other",
      note: parsed.data.note ?? null,
      date: parsed.data.date ?? today(),
    })
    .run();
  const created = await d
    .select()
    .from(moneyEntries)
    .where(eq(moneyEntries.id, id))
    .get();
  return c.json({ entry: created }, 201);
});

export async function GET(req: Request) {
  return app.fetch(req);
}

export async function POST(req: Request) {
  return app.fetch(req);
}
