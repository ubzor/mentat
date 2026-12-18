import { and, eq, inArray } from "drizzle-orm";
import { z } from "zod";
import {
  foodEntries,
  foods,
  healthEntries,
  meds,
  moneyEntries,
  tasks,
  userGoals,
} from "@mentat/db";
import { getAuthedUser } from "@/lib/auth";
import { db } from "@/lib/db";
import type {
  Food,
  FoodEntry,
  HealthEntry,
  Med,
  MoneyEntry,
  Task,
  UserGoals,
} from "@mentat/db";

export const runtime = "nodejs";

const taskRow = z.object({
  id: z.string(),
  userId: z.string(),
  title: z.string(),
  note: z.string().nullable(),
  date: z.string().nullable(),
  done: z.boolean(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const moneyRow = z.object({
  id: z.string(),
  userId: z.string(),
  title: z.string(),
  amountCents: z.number().int(),
  type: z.enum(["expense", "purchase", "income"]),
  // stage-0014: expense category + optional note (defaults keep payloads
  // from pre-0014 clients — which lack the columns — valid)
  category: z
    .enum(["food", "transport", "shopping", "bills", "other"])
    .default("other"),
  note: z.string().nullable().default(null),
  date: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const foodRow = z.object({
  id: z.string(),
  userId: z.string(),
  title: z.string(),
  kcal: z.number().int(),
  protein: z.number().nullable(),
  fat: z.number().nullable(),
  carbs: z.number().nullable(),
  grams: z.number().nullable(),
  eatenAt: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/** Stage 0021 — foods-library row (per-100 g reference values). */
const foodRefRow = z.object({
  id: z.string(),
  userId: z.string(),
  name: z.string(),
  kcalPer100g: z.number().int(),
  proteinPer100g: z.number(),
  fatPer100g: z.number(),
  carbsPer100g: z.number(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const medRow = z.object({
  id: z.string(),
  userId: z.string(),
  name: z.string(),
  // stage-0013: fractional doses (0.25 / 0.5 = quarter / half units)
  qty: z.number().positive().max(99),
  unit: z.enum(["tablet", "capsule", "puff", "drop"]),
  amount: z.string().nullable(),
  // stage-0013 user-feedback round: remaining stock (NULL = not tracked)
  stockCount: z.number().nullable(),
  slot: z.enum(["morning", "evening", "bedtime"]),
  time: z.string(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const healthRow = z.object({
  id: z.string(),
  userId: z.string(),
  kind: z.enum(["bp", "pulse", "weight", "med"]),
  date: z.string(),
  slot: z.enum(["morning", "evening", "bedtime"]),
  systolic: z.number().int().nullable(),
  diastolic: z.number().int().nullable(),
  bpm: z.number().int().nullable(),
  weightKg: z.number().nullable(),
  medId: z.string().nullable(),
  medName: z.string().nullable(),
  recordedAt: z.string().nullable(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

/** Stage 0026 — the user's goals row (one per user, edit-only, no deletes from the UI). */
const goalRow = z.object({
  id: z.string(),
  userId: z.string(),
  targetWeightKg: z.number().nullable(),
  bpSysMax: z.number().int(),
  bpDiaMax: z.number().int(),
  pulseMax: z.number().int(),
  kcalMax: z.number().int(),
  createdAt: z.string(),
  updatedAt: z.string(),
});

const Body = z.object({
  upserts: z
    .object({
      tasks: z.array(taskRow).default([]),
      money: z.array(moneyRow).default([]),
      food: z.array(foodRow).default([]),
      // stage-0021: foods-library rows (defaults keep payloads from
      // pre-0021 clients — which lack the key — valid)
      foods: z.array(foodRefRow).default([]),
      meds: z.array(medRow).default([]),
      health: z.array(healthRow).default([]),
      // stage-0026: the goals row (same pre-feature-client defaulting)
      goals: z.array(goalRow).default([]),
    })
    .default({
      tasks: [],
      money: [],
      food: [],
      foods: [],
      meds: [],
      health: [],
      goals: [],
    }),
  deletes: z
    .object({
      tasks: z.array(z.string()).default([]),
      money: z.array(z.string()).default([]),
      food: z.array(z.string()).default([]),
      foods: z.array(z.string()).default([]),
      meds: z.array(z.string()).default([]),
      health: z.array(z.string()).default([]),
      goals: z.array(z.string()).default([]),
    })
    .default({
      tasks: [],
      money: [],
      food: [],
      foods: [],
      meds: [],
      health: [],
      goals: [],
    }),
});

/**
 * Last-write-wins push endpoint for the offline-first mobile client.
 * Rows with a foreign userId are ignored; existing rows are replaced
 * only when the incoming `updatedAt` is not older.
 */
export async function PUT(req: Request) {
  const user = await getAuthedUser(req);
  if (!user) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }

  const raw = await req.json().catch(() => null);
  const parsed = Body.safeParse(raw);
  if (!parsed.success) {
    return Response.json({ error: "invalid_body" }, { status: 400 });
  }
  const { upserts, deletes } = parsed.data;

  const d = await db();
  const applied = {
    tasks: 0,
    money: 0,
    food: 0,
    foods: 0,
    meds: 0,
    health: 0,
    goals: 0,
    deleted: 0,
  };

  for (const row of upserts.tasks) {
    if (row.userId !== user.id) continue;
    const existing = await d.select().from(tasks).where(eq(tasks.id, row.id)).get();
    if (!existing) {
      await d.insert(tasks).values(row as Task).run();
    } else if (existing.updatedAt <= row.updatedAt) {
      await d.update(tasks).set(row as Task).where(eq(tasks.id, row.id)).run();
    }
    applied.tasks++;
  }
  for (const row of upserts.money) {
    if (row.userId !== user.id) continue;
    const existing = await d
      .select()
      .from(moneyEntries)
      .where(eq(moneyEntries.id, row.id))
      .get();
    if (!existing) {
      await d.insert(moneyEntries).values(row as MoneyEntry).run();
    } else if (existing.updatedAt <= row.updatedAt) {
      await d
        .update(moneyEntries)
        .set(row as MoneyEntry)
        .where(eq(moneyEntries.id, row.id))
        .run();
    }
    applied.money++;
  }
  for (const row of upserts.food) {
    if (row.userId !== user.id) continue;
    const existing = await d
      .select()
      .from(foodEntries)
      .where(eq(foodEntries.id, row.id))
      .get();
    if (!existing) {
      await d.insert(foodEntries).values(row as FoodEntry).run();
    } else if (existing.updatedAt <= row.updatedAt) {
      await d
        .update(foodEntries)
        .set(row as FoodEntry)
        .where(eq(foodEntries.id, row.id))
        .run();
    }
    applied.food++;
  }
  // Stage 0021 — foods-library rows (same LWW-by-updatedAt semantics).
  for (const row of upserts.foods) {
    if (row.userId !== user.id) continue;
    const existing = await d.select().from(foods).where(eq(foods.id, row.id)).get();
    if (!existing) {
      await d.insert(foods).values(row as Food).run();
    } else if (existing.updatedAt <= row.updatedAt) {
      await d.update(foods).set(row as Food).where(eq(foods.id, row.id)).run();
    }
    applied.foods++;
  }
  for (const row of upserts.meds) {
    if (row.userId !== user.id) continue;
    const existing = await d
      .select()
      .from(meds)
      .where(eq(meds.id, row.id))
      .get();
    if (!existing) {
      await d.insert(meds).values(row as Med).run();
    } else if (existing.updatedAt <= row.updatedAt) {
      await d.update(meds).set(row as Med).where(eq(meds.id, row.id)).run();
    }
    applied.meds++;
  }
  for (const row of upserts.health) {
    if (row.userId !== user.id) continue;
    const existing = await d
      .select()
      .from(healthEntries)
      .where(eq(healthEntries.id, row.id))
      .get();
    if (!existing) {
      await d.insert(healthEntries).values(row as HealthEntry).run();
    } else if (existing.updatedAt <= row.updatedAt) {
      await d
        .update(healthEntries)
        .set(row as HealthEntry)
        .where(eq(healthEntries.id, row.id))
        .run();
    }
    applied.health++;
  }
  // Stage 0026 — the goals row (same LWW-by-updatedAt semantics).
  for (const row of upserts.goals) {
    if (row.userId !== user.id) continue;
    const existing = await d
      .select()
      .from(userGoals)
      .where(eq(userGoals.id, row.id))
      .get();
    if (!existing) {
      await d.insert(userGoals).values(row as UserGoals).run();
    } else if (existing.updatedAt <= row.updatedAt) {
      await d
        .update(userGoals)
        .set(row as UserGoals)
        .where(eq(userGoals.id, row.id))
        .run();
    }
    applied.goals++;
  }

  if (deletes.tasks.length) {
    const res = await d
      .delete(tasks)
      .where(and(inArray(tasks.id, deletes.tasks), eq(tasks.userId, user.id)))
      .returning()
      .all();
    applied.deleted += res.length;
  }
  if (deletes.money.length) {
    const res = await d
      .delete(moneyEntries)
      .where(
        and(inArray(moneyEntries.id, deletes.money), eq(moneyEntries.userId, user.id)),
      )
      .returning()
      .all();
    applied.deleted += res.length;
  }
  if (deletes.food.length) {
    const res = await d
      .delete(foodEntries)
      .where(and(inArray(foodEntries.id, deletes.food), eq(foodEntries.userId, user.id)))
      .returning()
      .all();
    applied.deleted += res.length;
  }
  if (deletes.foods.length) {
    const res = await d
      .delete(foods)
      .where(and(inArray(foods.id, deletes.foods), eq(foods.userId, user.id)))
      .returning()
      .all();
    applied.deleted += res.length;
  }
  if (deletes.meds.length) {
    const res = await d
      .delete(meds)
      .where(and(inArray(meds.id, deletes.meds), eq(meds.userId, user.id)))
      .returning()
      .all();
    applied.deleted += res.length;
  }
  if (deletes.health.length) {
    const res = await d
      .delete(healthEntries)
      .where(
        and(inArray(healthEntries.id, deletes.health), eq(healthEntries.userId, user.id)),
      )
      .returning()
      .all();
    applied.deleted += res.length;
  }
  if (deletes.goals.length) {
    const res = await d
      .delete(userGoals)
      .where(and(inArray(userGoals.id, deletes.goals), eq(userGoals.userId, user.id)))
      .returning()
      .all();
    applied.deleted += res.length;
  }

  return Response.json({ ok: true, applied });
}
