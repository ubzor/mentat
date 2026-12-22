import { OAuth2Client } from "google-auth-library";
import { createApp } from "@/lib/hono";
import { eq } from "drizzle-orm";
import { z } from "zod";
import { newId, users } from "@mentat/db";
import type { User } from "@mentat/db";
import { issueSession, sessionCookieHeader } from "@/lib/auth";
import { db } from "@/lib/db";
import type { SafeUser } from "@/lib/types";

export const runtime = "nodejs";

/**
 * Stage 0022 (mobile) / 0023 (web) — Google sign-in.
 *
 * The client performs native Google sign-in (mobile:
 * @react-native-google-signin/google-signin; web: Google Identity
 * Services) and posts the resulting ID token here. The token's audience
 * is the WEB client ID the client passes to the Google sign-in SDK, so
 * we verify against GOOGLE_CLIENT_ID_WEB and resolve the user:
 *
 *   1. by `google_sub` — an already-linked Google account;
 *   2. by email        — an existing email+password account, which we
 *                        LINK (set google_sub) — same email = same
 *                        account regardless of login method;
 *   3. otherwise create a new account (passwordHash NULL — no password).
 *
 * Returns the same `{ user, token }` shape as /api/auth/login.
 */

const Body = z.object({ idToken: z.string().min(1).max(20000) });

const app = createApp();

app.post("/", async (c) => {
  const audience = process.env.GOOGLE_CLIENT_ID_WEB;
  if (!audience) {
    console.log("[google-auth][DEBUG] google_not_configured: GOOGLE_CLIENT_ID_WEB env var is UNSET");
    return c.json({ error: "google_not_configured" }, 503);
  }
  const raw = await c.req.json().catch(() => null);
  const parsed = Body.safeParse(raw);
  if (!parsed.success) {
    console.log("[google-auth][DEBUG] invalid_body:", JSON.stringify(parsed.error.issues));
    return c.json({ error: "invalid_body", issues: parsed.error.issues }, 400);
  }
  // TEMP DIAGNOSTICS (2026-12-22): web Google login bounced to /login in
  // prod. These logs land in Vercel function logs and pin down which step
  // fails. Remove once the issue is fixed.
  console.log(
    "[google-auth][DEBUG] POST received: id_token length",
    parsed.data.idToken.length,
    "| expected audience first 12 chars:",
    audience.slice(0, 12) + "...",
  );

  let payload;
  try {
    const client = new OAuth2Client(audience);
    const ticket = await client.verifyIdToken({
      idToken: parsed.data.idToken,
      audience,
    });
    payload = ticket.getPayload();
    console.log(
      "[google-auth][DEBUG] token VERIFIED ok | sub:",
      String(payload?.sub ?? "").slice(0, 12) + "...",
      "| email:",
      payload?.email,
      "| token aud:",
      payload?.aud,
    );
  } catch (e) {
    console.log(
      "[google-auth][DEBUG] verifyIdToken FAILED:",
      e instanceof Error ? e.message : String(e),
    );
    return c.json({ error: "google_invalid_token" }, 401);
  }
  const sub = typeof payload?.sub === "string" ? payload.sub : "";
  const email =
    typeof payload?.email === "string" ? payload.email.trim().toLowerCase() : "";
  const name = typeof payload?.name === "string" ? payload.name : "";
  const emailVerified = payload?.email_verified === true;
  if (!sub || !email) {
    console.log("[google-auth][DEBUG] token payload missing sub/email");
    return c.json({ error: "google_invalid_token" }, 401);
  }

  const d = await db();

  // 1) Already linked via a previous Google login.
  let user: User | undefined = await d
    .select()
    .from(users)
    .where(eq(users.googleSub, sub))
    .get();
  console.log("[google-auth][DEBUG] step1: user found by googleSub:", !!user);

  // 2) Existing account with the same email → link it. Only when Google
  //    verified the email claim, so an unverified (spoofable) email can
  //    never hijack someone else's account.
  if (!user && emailVerified) {
    user = await d.select().from(users).where(eq(users.email, email)).get();
    console.log("[google-auth][DEBUG] step2: user found by email:", !!user);
    if (user) {
      await d
        .update(users)
        .set({ googleSub: sub })
        .where(eq(users.id, user.id))
        .run();
      user = { ...user, googleSub: sub };
    }
  }

  // 3) New account (no password).
  if (!user) {
    console.log("[google-auth][DEBUG] step3: creating NEW account for", email);
    const id = newId();
    await d
      .insert(users)
      .values({
        id,
        email,
        passwordHash: null,
        name: name || email.split("@")[0],
        locale: "ru",
        googleSub: sub,
      })
      .run();
    user = await d.select().from(users).where(eq(users.id, id)).get();
    if (!user) return c.json({ error: "internal" }, 500);
  }

  const { token, expiresAt } = await issueSession(user.id);
  console.log(
    "[google-auth][DEBUG] SUCCESS: session issued for user",
    user.id,
    "| email:",
    user.email,
    "| Set-Cookie length:",
    sessionCookieHeader(token, expiresAt).length,
    "(token value NOT logged)",
  );
  const safeUser: SafeUser = {
    id: user.id,
    email: user.email,
    name: user.name,
    locale: user.locale,
  };
  const res = c.json({ user: safeUser, token });
  // Stage 0023: the web client authenticates via this session cookie
  // (same mechanism as /api/auth/login). The mobile client ignores the
  // header and uses the `token` field directly.
  res.headers.append("Set-Cookie", sessionCookieHeader(token, expiresAt));
  return res;
});

export async function POST(req: Request) {
  return app.fetch(req);
}
