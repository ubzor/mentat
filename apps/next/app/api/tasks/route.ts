import { createApp } from "@/lib/hono";
import { desc, eq } from "drizzle-orm";
import { newId, taskCreateSchema, tasks } from "@mentat/db";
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
    .from(tasks)
    .where(eq(tasks.userId, user.id))
    .orderBy(desc(tasks.createdAt))
    .all();
  return c.json({ tasks: rows });
});

app.post("/", async (c) => {
  const user = await getAuthedUser(c.req.raw);
  if (!user) return c.json({ error: "unauthorized" }, 401);
  const raw = await c.req.json().catch(() => null);
  const parsed = taskCreateSchema.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: "invalid_body", issues: parsed.error.issues }, 400);
  }
  const id = newId();
  const d = await db();
  await d
    .insert(tasks)
    .values({
      id,
      userId: user.id,
      title: parsed.data.title,
      note: parsed.data.note ?? null,
      date: parsed.data.date ?? null,
      done: parsed.data.done ?? false,
    })
    .run();
  const created = await d.select().from(tasks).where(eq(tasks.id, id)).get();
  return c.json({ task: created }, 201);
});

export async function GET(req: Request) {
  return app.fetch(req);
}

export async function POST(req: Request) {
  return app.fetch(req);
}
