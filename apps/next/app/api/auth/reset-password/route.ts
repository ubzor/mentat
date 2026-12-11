import { createApp } from "@/lib/hono";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { passwordResets, sessions, users } from "@mentat/db";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/password";

export const runtime = "nodejs";

const Body = z.object({
  token: z.string().min(16).max(128),
  password: z.string().min(6).max(200),
});

const app = createApp();

app.post("/", async (c) => {
  const raw = await c.req.json().catch(() => null);
  const parsed = Body.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: "invalid_body", issues: parsed.error.issues }, 400);
  }
  const { token, password } = parsed.data;
  const d = await db();

  const row = await d
    .select()
    .from(passwordResets)
    .where(eq(passwordResets.token, token))
    .get();
  // One stable error for unknown, already used, and expired tokens.
  if (!row || row.usedAt !== null || row.expiresAt.getTime() < Date.now()) {
    return c.json({ error: "reset_invalid" }, 400);
  }

  await d
    .update(users)
    .set({ passwordHash: hashPassword(password) })
    .where(eq(users.id, row.userId))
    .run();
  await d
    .update(passwordResets)
    .set({ usedAt: new Date() })
    .where(eq(passwordResets.id, row.id))
    .run();
  // Every session of the user is now suspect: sign them out everywhere.
  await d.delete(sessions).where(eq(sessions.userId, row.userId)).run();

  return c.json({ ok: true });
});

export async function POST(req: Request) {
  return app.fetch(req);
}
