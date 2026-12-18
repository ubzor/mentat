import { eq } from "drizzle-orm";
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

export const runtime = "nodejs";

/**
 * Returns all of the user's rows. Used by the offline-first
 * mobile client to rebuild its local database.
 */
export async function GET(req: Request) {
  const user = await getAuthedUser(req);
  if (!user) {
    return Response.json({ error: "unauthorized" }, { status: 401 });
  }
  const d = await db();
  const data = {
    tasks: await d.select().from(tasks).where(eq(tasks.userId, user.id)).all(),
    money: await d
      .select()
      .from(moneyEntries)
      .where(eq(moneyEntries.userId, user.id))
      .all(),
    food: await d
      .select()
      .from(foodEntries)
      .where(eq(foodEntries.userId, user.id))
      .all(),
    // Stage 0021 — the user's foods library (per-100 g reference values).
    foods: await d.select().from(foods).where(eq(foods.userId, user.id)).all(),
    meds: await d.select().from(meds).where(eq(meds.userId, user.id)).all(),
    health: await d
      .select()
      .from(healthEntries)
      .where(eq(healthEntries.userId, user.id))
      .all(),
    // Stage 0026 — the user's goals row (0 or 1 rows).
    goals: await d
      .select()
      .from(userGoals)
      .where(eq(userGoals.userId, user.id))
      .all(),
  };
  return Response.json(data);
}
