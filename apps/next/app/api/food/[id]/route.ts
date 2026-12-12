import { and, eq } from "drizzle-orm";
import { foodEntries, foodUpdateSchema } from "@mentat/db";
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
  const parsed = foodUpdateSchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json({ error: "invalid_body" }, { status: 400 });
  }

  const patch: {
    title?: string;
    kcal?: number;
    protein?: number | null;
    fat?: number | null;
    carbs?: number | null;
    grams?: number | null;
    eatenAt?: string;
  } = {};
  if (parsed.data.title !== undefined) patch.title = parsed.data.title;
  if (parsed.data.kcal !== undefined) patch.kcal = parsed.data.kcal;
  if (parsed.data.protein !== undefined) patch.protein = parsed.data.protein;
  if (parsed.data.fat !== undefined) patch.fat = parsed.data.fat;
  if (parsed.data.carbs !== undefined) patch.carbs = parsed.data.carbs;
  if (parsed.data.grams !== undefined) patch.grams = parsed.data.grams;
  if (parsed.data.eatenAt !== undefined) patch.eatenAt = parsed.data.eatenAt;

  const d = await db();
  const rows = await d
    .update(foodEntries)
    .set({ ...patch, updatedAt: new Date().toISOString() })
    .where(and(eq(foodEntries.id, id), eq(foodEntries.userId, user.id)))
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
    .delete(foodEntries)
    .where(and(eq(foodEntries.id, id), eq(foodEntries.userId, user.id)))
    .returning()
    .all();
  if (rows.length === 0) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }
  return Response.json({ ok: true });
}
