import { createApp } from "@/lib/hono";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { users } from "@mentat/db";
import { issueSession, sessionCookieHeader } from "@/lib/auth";
import { db } from "@/lib/db";
import { verifyPassword } from "@/lib/password";
import type { SafeUser } from "@/lib/types";

export const runtime = "nodejs";

const Body = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
  password: z.string().min(1).max(200),
});

const app = createApp();

app.post("/", async (c) => {
  const raw = await c.req.json().catch(() => null);
  const parsed = Body.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: "invalid_body", issues: parsed.error.issues }, 400);
  }
  const { email, password } = parsed.data;
  const d = await db();

  const user = await d.select().from(users).where(eq(users.email, email)).get();
  // Stage 0022: OAuth-only accounts have no password hash (NULL) — they
  // can only sign in through their provider's button.
  if (!user || !user.passwordHash || !verifyPassword(password, user.passwordHash)) {
    return c.json({ error: "login_failed" }, 401);
  }

  const { token, expiresAt } = await issueSession(user.id);
  const safeUser: SafeUser = {
    id: user.id,
    email: user.email,
    name: user.name,
    locale: user.locale,
  };
  const res = c.json({ user: safeUser, token });
  res.headers.append("Set-Cookie", sessionCookieHeader(token, expiresAt));
  return res;
});

export async function POST(req: Request) {
  return app.fetch(req);
}
