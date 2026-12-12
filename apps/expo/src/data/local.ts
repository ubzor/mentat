import { and, desc, eq } from "drizzle-orm";
import { newId } from "@mentat/db";
import { getDb } from "@/db";
import {
  foodEntries,
  moneyEntries,
  outbox,
  tasks,
} from "@/db/schema-client";
import type { FoodEntry, MoneyEntry, Task } from "@mentat/db";

/**
 * Local-first data access: every mutation writes to the local database
 * and queues an outbox entry that the sync engine pushes to the server.
 *
 * Note: the expo-sqlite drizzle driver is synchronous.
 */

export type TableName = "tasks" | "money" | "food";

function queueOp(
  table: TableName,
  op: "upsert" | "delete",
  rowId?: string,
  payload?: unknown,
): void {
  const d = getDb();
  d.insert(outbox)
    .values({
      id: newId(),
      table,
      op,
      rowId: rowId ?? null,
      payload: payload ? JSON.stringify(payload) : null,
      createdAt: new Date().toISOString(),
    })
    .run();
}

function nowIso(): string {
  return new Date().toISOString();
}

// ── Tasks ────────────────────────────────────────────────────────────────

export function listTasks(userId: string): Task[] {
  const d = getDb();
  return d
    .select()
    .from(tasks)
    .where(eq(tasks.userId, userId))
    .orderBy(desc(tasks.createdAt))
    .all();
}

export function createTask(
  userId: string,
  data: { title: string; note?: string | null; date?: string | null },
): Task {
  const id = newId();
  const now = nowIso();
  const row: Task = {
    id,
    userId,
    title: data.title,
    note: data.note ?? null,
    date: data.date ?? null,
    done: false,
    createdAt: now,
    updatedAt: now,
  };
  const d = getDb();
  d.insert(tasks).values(row).run();
  queueOp("tasks", "upsert", id, row);
  return row;
}

export function updateTask(
  userId: string,
  id: string,
  patch: { title?: string; note?: string | null; done?: boolean },
): Task | null {
  const d = getDb();
  const rows = d
    .update(tasks)
    .set({ ...patch, updatedAt: nowIso() })
    .where(and(eq(tasks.id, id), eq(tasks.userId, userId)))
    .returning()
    .all();
  if (rows.length === 0) return null;
  queueOp("tasks", "upsert", id, rows[0]);
  return rows[0];
}

export function deleteTask(userId: string, id: string): void {
  const d = getDb();
  d.delete(tasks).where(and(eq(tasks.id, id), eq(tasks.userId, userId))).run();
  queueOp("tasks", "delete", id);
}

// ── Money ────────────────────────────────────────────────────────────────

export function listMoney(userId: string): MoneyEntry[] {
  const d = getDb();
  return d
    .select()
    .from(moneyEntries)
    .where(eq(moneyEntries.userId, userId))
    .orderBy(desc(moneyEntries.date), desc(moneyEntries.createdAt))
    .all();
}

export function createMoney(
  userId: string,
  data: {
    title: string;
    amountCents: number;
    type?: MoneyEntry["type"];
    date: string;
  },
): MoneyEntry {
  const id = newId();
  const now = nowIso();
  const row: MoneyEntry = {
    id,
    userId,
    title: data.title,
    amountCents: data.amountCents,
    type: data.type ?? "expense",
    date: data.date,
    createdAt: now,
    updatedAt: now,
  };
  const d = getDb();
  d.insert(moneyEntries).values(row).run();
  queueOp("money", "upsert", id, row);
  return row;
}

export function updateMoney(
  userId: string,
  id: string,
  patch: {
    title?: string;
    amountCents?: number;
    type?: MoneyEntry["type"];
    date?: string;
  },
): MoneyEntry | null {
  const d = getDb();
  const rows = d
    .update(moneyEntries)
    .set({ ...patch, updatedAt: nowIso() })
    .where(and(eq(moneyEntries.id, id), eq(moneyEntries.userId, userId)))
    .returning()
    .all();
  if (rows.length === 0) return null;
  queueOp("money", "upsert", id, rows[0]);
  return rows[0];
}

export function deleteMoney(userId: string, id: string): void {
  const d = getDb();
  d.delete(moneyEntries)
    .where(and(eq(moneyEntries.id, id), eq(moneyEntries.userId, userId)))
    .run();
  queueOp("money", "delete", id);
}

// ── Food ─────────────────────────────────────────────────────────────────

export function listFood(userId: string): FoodEntry[] {
  const d = getDb();
  return d
    .select()
    .from(foodEntries)
    .where(eq(foodEntries.userId, userId))
    .orderBy(desc(foodEntries.eatenAt))
    .all();
}

export function createFood(
  userId: string,
  data: {
    title: string;
    kcal: number;
    protein?: number | null;
    fat?: number | null;
    carbs?: number | null;
    grams?: number | null;
    eatenAt?: string;
  },
): FoodEntry {
  const id = newId();
  const now = nowIso();
  const row: FoodEntry = {
    id,
    userId,
    title: data.title,
    kcal: data.kcal,
    protein: data.protein ?? null,
    fat: data.fat ?? null,
    carbs: data.carbs ?? null,
    grams: data.grams ?? null,
    eatenAt: data.eatenAt ?? now,
    createdAt: now,
    updatedAt: now,
  };
  const d = getDb();
  d.insert(foodEntries).values(row).run();
  queueOp("food", "upsert", id, row);
  return row;
}

export function updateFood(
  userId: string,
  id: string,
  patch: {
    title?: string;
    kcal?: number;
    protein?: number | null;
    fat?: number | null;
    carbs?: number | null;
    grams?: number | null;
    eatenAt?: string;
  },
): FoodEntry | null {
  const d = getDb();
  const rows = d
    .update(foodEntries)
    .set({ ...patch, updatedAt: nowIso() })
    .where(and(eq(foodEntries.id, id), eq(foodEntries.userId, userId)))
    .returning()
    .all();
  if (rows.length === 0) return null;
  queueOp("food", "upsert", id, rows[0]);
  return rows[0];
}

export function deleteFood(userId: string, id: string): void {
  const d = getDb();
  d.delete(foodEntries)
    .where(and(eq(foodEntries.id, id), eq(foodEntries.userId, userId)))
    .run();
  queueOp("food", "delete", id);
}
