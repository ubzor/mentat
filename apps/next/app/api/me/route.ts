import { eq } from "drizzle-orm";
import { z } from "zod";
import { users } from "@mentat/db";
import { getAuthedUser } from "@/lib/auth";
import { db } from "@/lib/db";
import type { SafeUser } from "@/lib/types";

export const runtime = "nodejs";

function safeUser(id: string, email: string, name: string, locale: "ru" | "en"): SafeUser {
  return { id, email, name, locale };
}

export async function GET(req: Request) {
  const user = await getAuthedUser(req);
  if (!user) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  return Response.json({
    user: safeUser(user.id, user.email, user.name, user.locale),
  });
}

export async function PATCH(req: Request) {
  const user = await getAuthedUser(req);
  if (!user) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const raw = await req.json().catch(() => null);
  const parsed = z
    .object({ locale: z.enum(["ru", "en"]) })
    .partial()
    .safeParse(raw);
  if (!parsed.success) {
    return Response.json({ error: "invalid_body" }, { status: 400 });
  }
  const locale = parsed.data.locale;
  if (locale) {
    const d = await db();
    await d.update(users).set({ locale }).where(eq(users.id, user.id)).run();
  }
  return Response.json({
    user: safeUser(user.id, user.email, user.name, locale ?? user.locale),
  });
}
