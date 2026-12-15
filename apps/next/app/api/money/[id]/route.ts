import { and, eq } from "drizzle-orm";
import { z } from "zod";
import { moneyEntries, moneyUpdateSchema } from "@mentat/db";
import { getAuthedUser } from "@/lib/auth";
import { db } from "@/lib/db";

export const runtime = "nodejs";

export async function PATCH(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getAuthedUser(req);
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await params;

  const raw = await req.json().catch(() => null);
  const parsed = moneyUpdateSchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json({ error: "invalid_body" }, { status: 400 });
  }

  const patch: {
    title?: string;
    type?: "expense" | "purchase" | "income";
    category?: "food" | "transport" | "shopping" | "bills" | "other";
    note?: string | null;
    date?: string;
    amountCents?: number;
  } = {};
  if (parsed.data.title !== undefined) patch.title = parsed.data.title;
  if (parsed.data.type !== undefined) patch.type = parsed.data.type;
  if (parsed.data.category !== undefined) patch.category = parsed.data.category;
  if (parsed.data.note !== undefined) patch.note = parsed.data.note;
  if (parsed.data.date !== undefined) patch.date = parsed.data.date;
  // Accept either `amount` (main unit) or `amountCents` directly.
  const amount = (raw as { amount?: unknown })?.amount;
  if (typeof amount === "number" && Number.isFinite(amount)) {
    patch.amountCents = Math.round(amount * 100);
  } else if (parsed.data.amountCents !== undefined) {
    patch.amountCents = parsed.data.amountCents;
  }

  const d = await db();
  const rows = await d
    .update(moneyEntries)
    .set({ ...patch, updatedAt: new Date().toISOString() })
    .where(and(eq(moneyEntries.id, id), eq(moneyEntries.userId, user.id)))
    .returning()
    .all();
  if (rows.length === 0) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }
  return Response.json({ entry: rows[0] });
}

export async function DELETE(
  req: Request,
  { params }: { params: Promise<{ id: string }> },
) {
  const user = await getAuthedUser(req);
  if (!user) return Response.json({ error: "unauthorized" }, { status: 401 });
  const { id } = await params;
  const d = await db();
  const rows = await d
    .delete(moneyEntries)
    .where(and(eq(moneyEntries.id, id), eq(moneyEntries.userId, user.id)))
    .returning()
    .all();
  if (rows.length === 0) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }
  return Response.json({ ok: true });
}
