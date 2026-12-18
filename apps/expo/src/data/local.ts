import { and, asc, desc, eq } from "drizzle-orm";
import { newId } from "@mentat/db";
import { getDb } from "@/db";
import {
  foodEntries,
  foods,
  healthEntries,
  meds,
  moneyEntries,
  outbox,
  tasks,
  userGoals,
} from "@/db/schema-client";
import type {
  Food,
  FoodEntry,
  HealthEntry,
  Med,
  MoneyEntry,
  Task,
  UserGoals,
} from "@mentat/db";

/**
 * Local-first data access: every mutation writes to the local database
 * and queues an outbox entry that the sync engine pushes to the server.
 *
 * Note: the expo-sqlite drizzle driver is synchronous.
 */

export type TableName =
  | "tasks"
  | "money"
  | "food"
  | "foods"
  | "meds"
  | "health"
  | "goals";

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
    category?: MoneyEntry["category"];
    note?: string | null;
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
    category: data.category ?? "other",
    note: data.note ?? null,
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
    category?: MoneyEntry["category"];
    note?: string | null;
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

// ── Foods library (stage 0021) ─────────────────────────────────────────────
//
// The user's reference values: name → kcal + macros per 100 g. Two write
// paths: (1) `seedFoodRef` — auto-seed from the FIRST AI estimate of a
// not-yet-known food (insert-if-absent: an existing row is NEVER
// overwritten, so a user-corrected value survives future estimates);
// (2) the "Мои продукты" screen — `saveFoodRef` (create or overwrite)
// and `deleteFoodRef` (user intent, full control).

/** Case- and word-order-insensitive name key (client-side match key). */
export function foodNameKey(name: string): string {
  return name
    .trim()
    .toLowerCase()
    .split(/\s+/)
    .filter(Boolean)
    .sort()
    .join(" ");
}

export function listFoods(userId: string): Food[] {
  const d = getDb();
  const rows = d
    .select()
    .from(foods)
    .where(eq(foods.userId, userId))
    .orderBy(asc(foods.name))
    .all();
  // Stage 0024: SQLite orders by BYTES (BINARY collation) — uppercase
  // names sort before their lowercase spellings, so the user's list
  // looked non-alphabetical ("Гречка" before "арбуз"…). `COLLATE NOCASE`
  // would not help: it only knows ASCII, not Cyrillic case pairs. Fix
  // in JS instead: case-insensitive comparison; the SQL order remains
  // the stable tie-break for byte-identical names (sort is stable).
  return rows.sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: "base" }),
  );
}

/**
 * Find the user's library row by name (case- and word-order-insensitive).
 * Returns null when absent.
 */
export function findFoodRefByName(userId: string, name: string): Food | null {
  const key = foodNameKey(name);
  if (!key) return null;
  const rows = listFoods(userId);
  return rows.find((f) => foodNameKey(f.name) === key) ?? null;
}

/**
 * Insert-if-absent seed from a first AI estimate (stage 0021): when a
 * food NOT in the library is logged, its estimate becomes the library
 * row so the next occurrence is deterministic + editable in the "Мои
 * продукты" screen. An existing row (even an AI-derived one) is left
 * untouched — the user's corrected value wins over a fresh estimate.
 */
export function seedFoodRef(
  userId: string,
  name: string,
  values: {
    kcalPer100g: number;
    proteinPer100g: number;
    fatPer100g: number;
    carbsPer100g: number;
  },
): Food | null {
  if (findFoodRefByName(userId, name)) return null;
  return upsertFoodRef(userId, null, name, values);
}

/**
 * Create-or-update a library row from the "Мои продукты" screen
 * (user intent — values OVERWRITE the stored ones). `existingId` — the
 * row being edited (null = brand-new food). When the (possibly renamed)
 * name collides with ANOTHER row, the collision target's id is kept
 * (its values overwritten) and the original row is deleted, so the
 * library never carries two spellings of one food.
 */
export function saveFoodRef(
  userId: string,
  existingId: string | null,
  name: string,
  values: {
    kcalPer100g: number;
    proteinPer100g: number;
    fatPer100g: number;
    carbsPer100g: number;
  },
): Food | null {
  return upsertFoodRef(userId, existingId, name, values);
}

/**
 * Core upsert: resolves the target row (by existingId, then by name
 * collision) and writes the values with a fresh updatedAt + outbox op.
 */
function upsertFoodRef(
  userId: string,
  existingId: string | null,
  name: string,
  values: {
    kcalPer100g: number;
    proteinPer100g: number;
    fatPer100g: number;
    carbsPer100g: number;
  },
): Food | null {
  const d = getDb();
  const now = nowIso();
  const cleanName = name.trim();
  if (!cleanName) return null;

  let target: Food | undefined = existingId
    ? d.select().from(foods).where(eq(foods.id, existingId)).get()
    : undefined;
  const collision = findFoodRefByName(userId, cleanName);
  if (target && collision && collision.id !== target.id) {
    // Rename onto an existing row: keep the collision's id, drop the
    // original row.
    deleteFoodRef(userId, target.id);
    target = collision;
  } else if (!target && collision) {
    target = collision;
  }

  if (target) {
    const rows = d
      .update(foods)
      .set({
        name: cleanName,
        kcalPer100g: values.kcalPer100g,
        proteinPer100g: values.proteinPer100g,
        fatPer100g: values.fatPer100g,
        carbsPer100g: values.carbsPer100g,
        updatedAt: now,
      })
      .where(eq(foods.id, target.id))
      .returning()
      .all();
    if (rows.length === 0) return null;
    queueOp("foods", "upsert", rows[0].id, rows[0]);
    return rows[0];
  }

  const id = newId();
  const row: Food = {
    id,
    userId,
    name: cleanName,
    kcalPer100g: values.kcalPer100g,
    proteinPer100g: values.proteinPer100g,
    fatPer100g: values.fatPer100g,
    carbsPer100g: values.carbsPer100g,
    createdAt: now,
    updatedAt: now,
  };
  d.insert(foods).values(row).run();
  queueOp("foods", "upsert", id, row);
  return row;
}

export function deleteFoodRef(userId: string, id: string): void {
  const d = getDb();
  d.delete(foods)
    .where(and(eq(foods.id, id), eq(foods.userId, userId)))
    .run();
  queueOp("foods", "delete", id);
}

// ── Meds (regimen, stage 0011) ───────────────────────────────────────────

export function listMeds(userId: string): Med[] {
  const d = getDb();
  return d
    .select()
    .from(meds)
    .where(eq(meds.userId, userId))
    .orderBy(asc(meds.slot), asc(meds.time), asc(meds.createdAt))
    .all();
}

export function createMed(
  userId: string,
  data: {
    name: string;
    qty?: number;
    unit?: Med["unit"];
    amount?: string | null;
    /** remaining stock units; omit / null = not tracked */
    stockCount?: number | null;
    slot: Med["slot"];
    time: string;
  },
): Med {
  const id = newId();
  const now = nowIso();
  const row: Med = {
    id,
    userId,
    name: data.name,
    qty: data.qty ?? 1,
    unit: data.unit ?? "tablet",
    amount: data.amount ?? null,
    stockCount: data.stockCount ?? null,
    slot: data.slot,
    time: data.time,
    createdAt: now,
    updatedAt: now,
  };
  const d = getDb();
  d.insert(meds).values(row).run();
  queueOp("meds", "upsert", id, row);
  return row;
}

export function updateMed(
  userId: string,
  id: string,
  patch: {
    name?: string;
    qty?: number;
    unit?: Med["unit"];
    amount?: string | null;
    /** remaining stock units; null = stop tracking */
    stockCount?: number | null;
    slot?: Med["slot"];
    time?: string;
  },
): Med | null {
  const d = getDb();
  const rows = d
    .update(meds)
    .set({ ...patch, updatedAt: nowIso() })
    .where(and(eq(meds.id, id), eq(meds.userId, userId)))
    .returning()
    .all();
  if (rows.length === 0) return null;
  queueOp("meds", "upsert", id, rows[0]);
  return rows[0];
}

export function deleteMed(userId: string, id: string): void {
  const d = getDb();
  d.delete(meds)
    .where(and(eq(meds.id, id), eq(meds.userId, userId)))
    .run();
  queueOp("meds", "delete", id);
}

/**
 * Set the shared remaining supply of a med name (stage 0016 round 2:
 * the "Пополнить" form on the Health tab + the voice/text `stock`
 * actions). Same-name rows share ONE physical stock (see consumeStock)
 * tracked on ONE row — the write lands on the row that already carries
 * stock, or on the FIRST row of that name when none does (starting the
 * tracking). Returns false when the name has no regimen rows.
 */
export function setMedStockByName(
  userId: string,
  name: string,
  stockCount: number,
): boolean {
  const d = getDb();
  const rows = d
    .select()
    .from(meds)
    .where(and(eq(meds.userId, userId), eq(meds.name, name)))
    .all();
  if (rows.length === 0) return false;
  const target = rows.find((r) => r.stockCount != null) ?? rows[0];
  updateMed(userId, target.id, { stockCount });
  return true;
}

/**
 * Consume `units` from the med's remaining stock after a "taken" dose
 * is logged (stage-0013 user-feedback round: the "in stock" section
 * shows how much is left). `stockCount` NULL = not tracked → no-op;
 * the count never goes below zero.
 *
 * Stage-0013 round 6 — SHARED supply: one physical stock of a med is
 * shared by ALL of its slot rows (Миртазапин ½ "2 h before sleep" +
 * ½ "before sleep" is one bottle, tracked on ONE row). When the taken
 * row itself doesn't track stock, decrement the tracked same-name
 * sibling instead, so marking EITHER window counts the dose off the
 * shared supply (½ + ½ → the count drops by a whole tablet/day).
 * If both rows track stock the row itself is used (the fallback only
 * fires for an untracked row).
 */
export function consumeStock(
  userId: string,
  medId: string,
  units: number,
): void {
  if (!Number.isFinite(units) || units <= 0) return;
  const d = getDb();
  let row = d
    .select()
    .from(meds)
    .where(and(eq(meds.id, medId), eq(meds.userId, userId)))
    .get();
  if (row && row.stockCount == null) {
    const siblings = d
      .select()
      .from(meds)
      .where(and(eq(meds.userId, userId), eq(meds.name, row.name)))
      .all();
    row = siblings.find((s) => s.stockCount != null);
  }
  if (!row || row.stockCount == null) return;
  const next = Math.max(0, row.stockCount - units);
  const rows = d
    .update(meds)
    .set({ stockCount: next, updatedAt: nowIso() })
    .where(eq(meds.id, row.id))
    .returning()
    .all();
  if (rows.length > 0) queueOp("meds", "upsert", row.id, rows[0]);
}

// ── Health entries (stage 0011) ──────────────────────────────────────────

/**
 * One row per (kind, date, slot) for vitals and per (medId, date, slot)
 * for dose events — re-measuring / re-logging updates the existing row
 * (last value wins, the id is kept so the last-write-wins sync stays
 * per-row).
 */

export function listHealth(userId: string): HealthEntry[] {
  const d = getDb();
  return d
    .select()
    .from(healthEntries)
    .where(eq(healthEntries.userId, userId))
    .orderBy(asc(healthEntries.date), asc(healthEntries.slot))
    .all();
}

/**
 * Upsert a vital (bp / pulse / weight) for (date, slot). `values` carries
 * exactly the columns of `kind` (systolic+diastolic / bpm / weightKg).
 */
export function logVital(
  userId: string,
  kind: "bp" | "pulse" | "weight",
  date: string,
  slot: "morning" | "evening" | "bedtime",
  values: {
    systolic?: number;
    diastolic?: number;
    bpm?: number;
    weightKg?: number;
  },
): HealthEntry {
  const d = getDb();
  const now = nowIso();
  const existing = d
    .select()
    .from(healthEntries)
    .where(
      and(
        eq(healthEntries.userId, userId),
        eq(healthEntries.kind, kind),
        eq(healthEntries.date, date),
        eq(healthEntries.slot, slot),
      ),
    )
    .get();
  if (existing) {
    const rows = d
      .update(healthEntries)
      .set({
        systolic: values.systolic ?? existing.systolic,
        diastolic: values.diastolic ?? existing.diastolic,
        bpm: values.bpm ?? existing.bpm,
        weightKg: values.weightKg ?? existing.weightKg,
        recordedAt: now,
        updatedAt: now,
      })
      .where(eq(healthEntries.id, existing.id))
      .returning()
      .all();
    queueOp("health", "upsert", existing.id, rows[0]);
    return rows[0];
  }
  const id = newId();
  const row: HealthEntry = {
    id,
    userId,
    kind,
    date,
    slot,
    systolic: values.systolic ?? null,
    diastolic: values.diastolic ?? null,
    bpm: values.bpm ?? null,
    weightKg: values.weightKg ?? null,
    medId: null,
    medName: null,
    recordedAt: now,
    createdAt: now,
    updatedAt: now,
  };
  d.insert(healthEntries).values(row).run();
  queueOp("health", "upsert", id, row);
  return row;
}

/** Upsert the "dose taken" event for (date, slot, medId). */
export function logDose(
  userId: string,
  medId: string,
  medName: string,
  slot: "morning" | "evening" | "bedtime",
  date: string,
): HealthEntry {
  const d = getDb();
  const now = nowIso();
  const existing = d
    .select()
    .from(healthEntries)
    .where(
      and(
        eq(healthEntries.userId, userId),
        eq(healthEntries.kind, "med"),
        eq(healthEntries.date, date),
        eq(healthEntries.slot, slot),
        eq(healthEntries.medId, medId),
      ),
    )
    .get();
  if (existing) {
    const rows = d
      .update(healthEntries)
      .set({ medName, recordedAt: now, updatedAt: now })
      .where(eq(healthEntries.id, existing.id))
      .returning()
      .all();
    queueOp("health", "upsert", existing.id, rows[0]);
    return rows[0];
  }
  const id = newId();
  const row: HealthEntry = {
    id,
    userId,
    kind: "med",
    date,
    slot,
    systolic: null,
    diastolic: null,
    bpm: null,
    weightKg: null,
    medId,
    medName,
    recordedAt: now,
    createdAt: now,
    updatedAt: now,
  };
  d.insert(healthEntries).values(row).run();
  queueOp("health", "upsert", id, row);
  return row;
}

/** Delete a health entry by id (undo a dose / clear a vital). */
export function deleteHealth(userId: string, id: string): void {
  const d = getDb();
  d.delete(healthEntries)
    .where(and(eq(healthEntries.id, id), eq(healthEntries.userId, userId)))
    .run();
  queueOp("health", "delete", id);
}

// ── User goals (stage 0026) ───────────────────────────────────────────────
//
// ONE row per user: the goal weight + the "undesirable above" limits for
// BP / resting pulse (+ kcalMax, seeded now for the future dynamic kcal
// target of the Food charts — nothing reads it in this stage). The row
// is created LAZILY on the first saved edit — `getGoals` returns null
// until then and the UI falls back to the schema defaults (130/85/80),
// so no user gets a phantom goals row just by opening the page.

/** The user's goals row, or null when never saved (UI uses the defaults). */
export function getGoals(userId: string): UserGoals | null {
  const d = getDb();
  return (
    d.select().from(userGoals).where(eq(userGoals.userId, userId)).get() ?? null
  );
}

export type GoalsPatch = Partial<
  Pick<
    UserGoals,
    "targetWeightKg" | "bpSysMax" | "bpDiaMax" | "pulseMax" | "kcalMax"
  >
>;

/**
 * Create-or-update the user's goals row from the Health summary card's
 * inline edit (user intent — the GIVEN fields overwrite the stored
 * ones; omitted fields keep their current value, or the schema default
 * when the row is created by this call).
 */
export function saveGoals(userId: string, patch: GoalsPatch): UserGoals {
  const d = getDb();
  const now = nowIso();
  const existing = d
    .select()
    .from(userGoals)
    .where(eq(userGoals.userId, userId))
    .get();
  if (existing) {
    const rows = d
      .update(userGoals)
      .set({ ...patch, updatedAt: now })
      .where(eq(userGoals.id, existing.id))
      .returning()
      .all();
    const row = rows[0] as UserGoals;
    queueOp("goals", "upsert", row.id, row);
    return row;
  }
  const row: UserGoals = {
    id: newId(),
    userId,
    targetWeightKg: patch.targetWeightKg ?? null,
    // Omitted limit fields fall back to the same constants the schema
    // defaults carry (130 / 85 / 80 / 2100).
    bpSysMax: patch.bpSysMax ?? 130,
    bpDiaMax: patch.bpDiaMax ?? 85,
    pulseMax: patch.pulseMax ?? 80,
    kcalMax: patch.kcalMax ?? 2100,
    createdAt: now,
    updatedAt: now,
  };
  d.insert(userGoals).values(row).run();
  queueOp("goals", "upsert", row.id, row);
  return row;
}
