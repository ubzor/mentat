import { eq } from "drizzle-orm";
import NetInfo from "@react-native-community/netinfo";
import { api, ApiError, type SyncPayload } from "@/api/client";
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
import { signOutLocal, useAuth } from "@/store/auth";

/**
 * Offline-first sync (last-write-wins):
 *  1. push all queued outbox ops to the server (PUT /api/sync),
 *  2. pull the full state from the server (GET /api/sync/all)
 *     and replace the local tables.
 *
 * If the push fails (offline), the outbox is kept for the next attempt.
 */

let syncing = false;
let listeners = new Set<() => void>();

/** Subscribe to "data changed" notifications (for list refresh). */
export function onDataChanged(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

function notify(): void {
  listeners.forEach((l) => l());
}

async function isOnline(): Promise<boolean> {
  const state = await NetInfo.fetch().catch(() => null);
  return !!state && state.isConnected === true;
}

export async function syncNow(): Promise<boolean> {
  const { user, token } = useAuth.getState();
  if (!user || !token || syncing) return false;
  syncing = true;
  try {
    const d = getDb();

    // 1. Push local changes.
    const ops = d.select().from(outbox).all();
    if (ops.length > 0) {
      const payload: SyncPayload = {
        upserts: {
          tasks: [],
          money: [],
          food: [],
          foods: [],
          meds: [],
          health: [],
          goals: [],
        },
        deletes: {
          tasks: [],
          money: [],
          food: [],
          foods: [],
          meds: [],
          health: [],
          goals: [],
        },
      };
      for (const op of ops) {
        if (op.op === "upsert" && op.payload) {
          const row = JSON.parse(op.payload);
          if (op.table === "tasks") payload.upserts.tasks.push(row);
          else if (op.table === "money") payload.upserts.money.push(row);
          else if (op.table === "food") payload.upserts.food.push(row);
          else if (op.table === "foods") payload.upserts.foods.push(row);
          else if (op.table === "meds") payload.upserts.meds.push(row);
          else if (op.table === "goals") payload.upserts.goals.push(row);
          else payload.upserts.health.push(row);
        } else if (op.op === "delete" && op.rowId) {
          if (op.table === "tasks") payload.deletes.tasks.push(op.rowId);
          else if (op.table === "money")
            payload.deletes.money.push(op.rowId);
          else if (op.table === "food")
            payload.deletes.food.push(op.rowId);
          else if (op.table === "foods") payload.deletes.foods.push(op.rowId);
          else if (op.table === "meds") payload.deletes.meds.push(op.rowId);
          else if (op.table === "goals")
            payload.deletes.goals.push(op.rowId);
          else payload.deletes.health.push(op.rowId);
        }
      }
      await api.sync(payload, token);
      const ids = ops.map((o) => o.id);
      for (const id of ids) {
        d.delete(outbox).where(eq(outbox.id, id)).run();
      }
    }

    // 2. Pull server state and replace local tables. The replacement
    //    is ONE transaction: if any insert fails, the deletes roll
    //    back and the local data survives the sync cycle (the last
    //    good local state is kept rather than an empty one).
    //
    //    Stage 0019: skip the replace if fresh local writes landed
    //    DURING this cycle (their outbox ops arrived after the
    //    snapshot above — e.g. the med group's checkbox marks every
    //    med of the slot in one synchronous loop, or the 30 s interval
    //    cycle overlapped a user action). The server state would lack
    //    those rows, so the replace would clobber them locally while
    //    their ops survive in the outbox; re-doing the action then
    //    creates NEW row ids → duplicate rows on the server (the
    //    2026-12-17 incident). The rows are still local and visible;
    //    the next cycle pushes the fresh ops and pulls the full state.
    const pending = d.select().from(outbox).all();
    if (pending.length > 0) {
      notify();
      return true;
    }
    const data = await api.syncAll(token);
    d.transaction((tx) => {
      tx.delete(tasks).where(eq(tasks.userId, user.id)).run();
      tx.delete(moneyEntries).where(eq(moneyEntries.userId, user.id)).run();
      tx.delete(foodEntries).where(eq(foodEntries.userId, user.id)).run();
      // Stage 0021 — the foods library replaces like every other table
      // (a locally-seeded row that has not been pushed yet would lack in
      // the server state — but the stage-0019 fresh-ops check above
      // already skips the whole replace in that case).
      tx.delete(foods).where(eq(foods.userId, user.id)).run();
      tx.delete(meds).where(eq(meds.userId, user.id)).run();
      tx.delete(healthEntries).where(eq(healthEntries.userId, user.id)).run();
      // Stage 0026 — the goals row replaces like every other table (a
      // locally-saved edit not pushed yet would lack in the server
      // state — but the stage-0019 fresh-ops check above already skips
      // the whole replace in that case).
      tx.delete(userGoals).where(eq(userGoals.userId, user.id)).run();
      for (const row of data.tasks) tx.insert(tasks).values(row).run();
      for (const row of data.money) tx.insert(moneyEntries).values(row).run();
      for (const row of data.food) tx.insert(foodEntries).values(row).run();
      for (const row of data.foods ?? []) tx.insert(foods).values(row).run();
      for (const row of data.meds) tx.insert(meds).values(row).run();
      for (const row of data.health) tx.insert(healthEntries).values(row).run();
      for (const row of data.goals ?? []) tx.insert(userGoals).values(row).run();
    });

    notify();
    return true;
  } catch (e) {
    // Stage 0022: a definitive 401 means the session is dead (expired or
    // revoked server-side) — sign out locally so the app lands on the
    // login screen. Any other failure (offline, server down/error): keep
    // the outbox and the session, retry on the next cycle.
    if (e instanceof ApiError && e.status === 401) {
      void signOutLocal();
      return false;
    }
    return false;
  } finally {
    syncing = false;
  }
}

/**
 * Starts the sync listeners: on network change (when back online) and
 * periodically while signed in. Call once from the root layout.
 */
export function startSyncWatcher(): () => void {
  const unsubscribe = NetInfo.addEventListener((state) => {
    if (state.isConnected) {
      syncNow();
    }
  });
  const interval = setInterval(() => {
    if (useAuth.getState().token) {
      syncNow();
    }
  }, 30_000);
  return () => {
    unsubscribe();
    clearInterval(interval);
  };
}

export { isOnline };
