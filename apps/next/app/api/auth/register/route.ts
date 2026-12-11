import { createApp } from "@/lib/hono";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { newId, users } from "@mentat/db";
import { issueSession, sessionCookieHeader } from "@/lib/auth";
import { db } from "@/lib/db";
import { hashPassword } from "@/lib/password";
import type { SafeUser } from "@/lib/types";

export const runtime = "nodejs";

const Body = z.object({
  name: z.string().trim().min(1).max(100),
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(6).max(200),
});

const app = createApp();

app.post("/", async (c) => {
  const raw = await c.req.json().catch(() => null);
  const parsed = Body.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: "invalid_body", issues: parsed.error.issues }, 400);
  }
  const { name, email, password } = parsed.data;
  const d = await db();

  const exists = await d
    .select({ id: users.id })
    .from(users)
    .where(eq(users.email, email))
    .get();
  if (exists) return c.json({ error: "email_taken" }, 409);

  const id = newId();
  await d
    .insert(users)
    .values({ id, email, passwordHash: hashPassword(password), name, locale: "ru" })
    .run();

  const { token, expiresAt } = await issueSession(id);
  const user: SafeUser = { id, email, name, locale: "ru" };
  const res = c.json({ user, token }, 201);
  res.headers.append("Set-Cookie", sessionCookieHeader(token, expiresAt));
  return res;
});

export async function POST(req: Request) {
  return app.fetch(req);
}
