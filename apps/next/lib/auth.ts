import { randomBytes } from "node:crypto";
import { eq } from "drizzle-orm";
import { newId, sessions, users } from "@mentat/db";
import type { User } from "@mentat/db";
import { db } from "./db";

export const SESSION_COOKIE = "mentat_session";
const SESSION_TTL_MS = 30 * 24 * 3600 * 1000;

/** Create a session row for the user and return token + expiry. */
export async function issueSession(
  userId: string,
): Promise<{ token: string; expiresAt: Date }> {
  const token = randomBytes(32).toString("hex");
  const expiresAt = new Date(Date.now() + SESSION_TTL_MS);
  const d = await db();
  await d.insert(sessions).values({ id: newId(), userId, token, expiresAt }).run();
  return { token, expiresAt };
}

/**
 * Resolve the user for a session token, purging expired sessions.
 *
 * Stage 0022 — sliding expiry: while a session is in use, its lifetime is
 * extended by the full TTL whenever less than half of it remains, so a
 * long offline period (phone asleep for weeks) does not kill the session
 * the next time the app opens. At most one UPDATE per ~15 days per
 * session.
 */
export async function getUserByToken(token: string): Promise<User | null> {
  const d = await db();
  const row = await d.select().from(sessions).where(eq(sessions.token, token)).get();
  if (!row) return null;
  if (row.expiresAt.getTime() < Date.now()) {
    await d.delete(sessions).where(eq(sessions.id, row.id)).run();
    return null;
  }
  const remainingMs = row.expiresAt.getTime() - Date.now();
  if (remainingMs < SESSION_TTL_MS / 2) {
    const extended = new Date(Date.now() + SESSION_TTL_MS);
    await d
      .update(sessions)
      .set({ expiresAt: extended })
      .where(eq(sessions.id, row.id))
      .run();
  }
  return (await d.select().from(users).where(eq(users.id, row.userId)).get()) ?? null;
}

/** Delete the session by token. */
export async function revokeSession(token: string): Promise<void> {
  const d = await db();
  await d.delete(sessions).where(eq(sessions.token, token)).run();
}

/**
 * Read the session token from the Authorization header (mobile client)
 * or from the cookie (web client).
 */
export function getAuthToken(req: Request): string | null {
  const header = req.headers.get("authorization");
  if (header?.startsWith("Bearer ")) return header.slice(7);
  const cookie = req.headers.get("cookie");
  if (!cookie) return null;
  const entry = cookie
    .split(/;\s*/)
    .find((c) => c.startsWith(`${SESSION_COOKIE}=`));
  return entry ? decodeURIComponent(entry.slice(SESSION_COOKIE.length + 1)) : null;
}

/** Authenticated user for the request, or null. */
export async function getAuthedUser(req: Request): Promise<User | null> {
  const token = getAuthToken(req);
  return token ? getUserByToken(token) : null;
}

/** Build a Set-Cookie header value for the session. */
export function sessionCookieHeader(token: string, expiresAt: Date): string {
  const maxAge = Math.max(1, Math.floor((expiresAt.getTime() - Date.now()) / 1000));
  const secure = process.env.NODE_ENV === "production" ? "Secure; " : "";
  return `${SESSION_COOKIE}=${token}; Path=/; HttpOnly; SameSite=Lax; Max-Age=${maxAge}; ${secure}`.replace(
    ";  ",
    "; ",
  );
}

/** Build a Set-Cookie header value that clears the session cookie. */
export function clearSessionCookieHeader(): string {
  return `${SESSION_COOKIE}=; Path=/; HttpOnly; SameSite=Lax; Max-Age=0`;
}
