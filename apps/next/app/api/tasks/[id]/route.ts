import { and, eq } from "drizzle-orm";
import { taskUpdateSchema, tasks } from "@mentat/db";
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
  const parsed = taskUpdateSchema.safeParse(raw);
  if (!parsed.success) {
    return Response.json({ error: "invalid_body" }, { status: 400 });
  }

  const patch: {
    title?: string;
    note?: string | null;
    date?: string | null;
    done?: boolean;
  } = {};
  if (parsed.data.title !== undefined) patch.title = parsed.data.title;
  if (parsed.data.note !== undefined) patch.note = parsed.data.note;
  if (parsed.data.date !== undefined) patch.date = parsed.data.date;
  if (parsed.data.done !== undefined) patch.done = parsed.data.done;

  const d = await db();
  const rows = await d
    .update(tasks)
    .set({ ...patch, updatedAt: new Date().toISOString() })
    .where(and(eq(tasks.id, id), eq(tasks.userId, user.id)))
    .returning()
    .all();
  if (rows.length === 0) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }
  return Response.json({ task: rows[0] });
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
    .delete(tasks)
    .where(and(eq(tasks.id, id), eq(tasks.userId, user.id)))
    .returning()
    .all();
  if (rows.length === 0) {
    return Response.json({ error: "not_found" }, { status: 404 });
  }
  return Response.json({ ok: true });
}
