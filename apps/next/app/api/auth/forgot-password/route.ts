import { randomBytes } from "node:crypto";
import { createApp } from "@/lib/hono";
import { and, eq, isNull } from "drizzle-orm";
import { z } from "zod";
import { newId, passwordResets, users } from "@mentat/db";
import { sendResetEmail } from "@/lib/email";
import { db } from "@/lib/db";

export const runtime = "nodejs";

const RESET_TTL_MS = 15 * 60 * 1000; // 15 minutes

const Body = z.object({
  email: z.string().trim().toLowerCase().email().max(200),
});

function webBaseUrl(): string {
  return (process.env.WEB_BASE_URL ?? "http://localhost:3000").replace(/\/+$/, "");
}

const app = createApp();

app.post("/", async (c) => {
  const raw = await c.req.json().catch(() => null);
  const parsed = Body.safeParse(raw);
  if (!parsed.success) {
    return c.json({ error: "invalid_body", issues: parsed.error.issues }, 400);
  }
  const { email } = parsed.data;
  const d = await db();

  const user = await d.select().from(users).where(eq(users.email, email)).get();
  let devResetUrl: string | undefined;
  if (user) {
    // A fresh request supersedes this user's unused links.
    await d
      .delete(passwordResets)
      .where(and(eq(passwordResets.userId, user.id), isNull(passwordResets.usedAt)))
      .run();

    const token = randomBytes(32).toString("hex");
    const expiresAt = new Date(Date.now() + RESET_TTL_MS);
    await d
      .insert(passwordResets)
      .values({ id: newId(), userId: user.id, token, expiresAt })
      .run();

    devResetUrl = `${webBaseUrl()}/reset-password?token=${token}`;
    await sendResetEmail({ to: user.email, name: user.name, url: devResetUrl });
  }

  // Always 202 with the same shape: an unknown address must not be
  // distinguishable from a known one (anti-enumeration). Outside production
  // the link is echoed back so the loop is testable without an email provider.
  const body: { ok: boolean; devResetUrl?: string } = { ok: true };
  if (process.env.NODE_ENV !== "production" && devResetUrl) {
    body.devResetUrl = devResetUrl;
  }
  return c.json(body, 202);
});

export async function POST(req: Request) {
  return app.fetch(req);
}
