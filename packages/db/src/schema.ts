import { sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

const now = sql`(datetime('now'))`;

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  passwordHash: text("password_hash").notNull(),
  name: text("name").notNull(),
  locale: text("locale", { enum: ["ru", "en"] }).notNull().default("ru"),
  createdAt: text("created_at")
    .notNull()
    .default(now),
});

export const sessions = sqliteTable(
  "sessions",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    token: text("token").notNull().unique(),
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(now),
  },
  (table) => [index("sessions_user_id_idx").on(table.userId)],
);

export const tasks = sqliteTable(
  "tasks",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    note: text("note"),
    /** ISO date YYYY-MM-DD, optional */
    date: text("date"),
    done: integer("done", { mode: "boolean" })
      .notNull()
      .default(false),
    createdAt: text("created_at")
      .notNull()
      .default(now),
    updatedAt: text("updated_at")
      .notNull()
      .default(now),
  },
  (table) => [index("tasks_user_id_idx").on(table.userId)],
);

export const moneyEntries = sqliteTable(
  "money_entries",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    /** amount in smallest currency unit (cents) to avoid float issues */
    amountCents: integer("amount_cents").notNull(),
    type: text("type", { enum: ["expense", "purchase", "income"] })
      .notNull()
      .default("expense"),
    /**
     * Expense category (stage 0014) — drives the Money tab's category
     * chips. NOT NULL with a default: pre-0014 rows (web/AI-created)
     * migrate to 'other' without losing anything.
     */
    category: text("category", {
      enum: ["food", "transport", "shopping", "bills", "other"],
    })
      .notNull()
      .default("other"),
    /** optional free-form note (stage 0014) */
    note: text("note"),
    /** ISO date YYYY-MM-DD */
    date: text("date").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(now),
    updatedAt: text("updated_at")
      .notNull()
      .default(now),
  },
  (table) => [
    index("money_user_id_idx").on(table.userId),
    index("money_user_date_idx").on(table.userId, table.date),
  ],
);

export const foodEntries = sqliteTable(
  "food_entries",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    title: text("title").notNull(),
    /** kilocalories */
    kcal: integer("kcal").notNull(),
    /** grams, optional */
    protein: real("protein"),
    fat: real("fat"),
    carbs: real("carbs"),
    /** the logged portion in grams (nullable — not always known) */
    grams: real("grams"),
    /** ISO datetime */
    eatenAt: text("eaten_at").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(now),
    updatedAt: text("updated_at")
      .notNull()
      .default(now),
  },
  (table) => [
    index("food_user_id_idx").on(table.userId),
    index("food_user_eaten_at_idx").on(table.userId, table.eatenAt),
  ],
);

/**
 * The user's med regimen (stage 0011): one row per scheduled dose —
 * "which med, how many, in which daily slot, at what time". The user
 * manages these rows from the Health screen (add/edit/delete); the
 * `health_entries` kind="med" rows are the per-day "taken" events that
 * reference them.
 */
export const meds = sqliteTable(
  "meds",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** display name */
    name: text("name").notNull(),
    /**
     * number of units per dose (stage-0013: fractions — 0.25 / 0.5 /
     * 0.75 = quarter / half / three-quarter units; the UI renders whole
     * + fractional dose icons from this value)
     */
    qty: real("qty").notNull().default(1),
    /** "tablet" | "capsule" | "puff" | "drop" */
    unit: text("unit", {
      enum: ["tablet", "capsule", "puff", "drop"],
    })
      .notNull()
      .default("tablet"),
    /** optional dose descriptor, e.g. "50 mg" */
    amount: text("amount"),
    /**
     * Remaining stock in units (user-set in the app; NULL = not
     * tracked). The client decrements it by the dose qty when a
     * "taken" event is logged (stage-0013 user-feedback round: the
     * "in stock" section). REAL, like qty, so fractional doses
     * (¼ / ½ tablet) keep the count exact.
     */
    stockCount: real("stock_count"),
    /** morning | evening (2 h before sleep) | bedtime */
    slot: text("slot", { enum: ["morning", "evening", "bedtime"] }).notNull(),
    /** scheduled time, "HH:MM" (24 h, local) — orders rows within the slot */
    time: text("time").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(now),
    updatedAt: text("updated_at")
      .notNull()
      .default(now),
  },
  (table) => [index("meds_user_id_idx").on(table.userId)],
);

/**
 * Dated health records (stage 0011): vitals (bp / pulse / weight) and
 * "dose taken" events (med). One row per (kind, date, slot) for vitals
 * and per (medId, date, slot) for doses — re-measuring / re-logging
 * updates the existing row (last value wins, id is kept so the
 * last-write-wins sync stays per-row).
 */
export const healthEntries = sqliteTable(
  "health_entries",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** bp / pulse / weight — vitals; med — a dose-taken event */
    kind: text("kind", { enum: ["bp", "pulse", "weight", "med"] }).notNull(),
    /** local calendar day YYYY-MM-DD */
    date: text("date").notNull(),
    /** morning | evening (2 h before sleep) | bedtime */
    slot: text("slot", { enum: ["morning", "evening", "bedtime"] }).notNull(),
    /** bp, mmHg */
    systolic: integer("systolic"),
    diastolic: integer("diastolic"),
    /** pulse, bpm */
    bpm: integer("bpm"),
    /** weight, kg */
    weightKg: real("weight_kg"),
    /** the regimen row this event belongs to (kind = "med") */
    medId: text("med_id"),
    /**
     * med name snapshot (kind = "med") — history keeps the name if the
     * regimen row is renamed or deleted later
     */
    medName: text("med_name"),
    /** when the dose was logged / the value recorded (ISO datetime) */
    recordedAt: text("recorded_at"),
    createdAt: text("created_at")
      .notNull()
      .default(now),
    updatedAt: text("updated_at")
      .notNull()
      .default(now),
  },
  (table) => [
    index("health_user_id_idx").on(table.userId),
    index("health_user_date_idx").on(table.userId, table.date),
  ],
);

export const passwordResets = sqliteTable(
  "password_resets",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** opaque random token, matched by exact value */
    token: text("token").notNull().unique(),
    /** when the link stops working (integer ms since epoch) */
    expiresAt: integer("expires_at", { mode: "timestamp_ms" }).notNull(),
    /** set once the token has been used */
    usedAt: integer("used_at", { mode: "timestamp_ms" }),
    createdAt: text("created_at")
      .notNull()
      .default(now),
  },
  (table) => [index("password_resets_user_id_idx").on(table.userId)],
);

export type User = typeof users.$inferSelect;
export type NewUser = typeof users.$inferInsert;
export type Session = typeof sessions.$inferSelect;
export type NewSession = typeof sessions.$inferInsert;
export type Task = typeof tasks.$inferSelect;
export type NewTask = typeof tasks.$inferInsert;
export type MoneyEntry = typeof moneyEntries.$inferSelect;
export type NewMoneyEntry = typeof moneyEntries.$inferInsert;
export type FoodEntry = typeof foodEntries.$inferSelect;
export type NewFoodEntry = typeof foodEntries.$inferInsert;
export type Med = typeof meds.$inferSelect;
export type NewMed = typeof meds.$inferInsert;
export type HealthEntry = typeof healthEntries.$inferSelect;
export type NewHealthEntry = typeof healthEntries.$inferInsert;
export type MedUnit = Med["unit"];
export type HealthSlot = Med["slot"];
export type HealthKind = HealthEntry["kind"];
export type PasswordReset = typeof passwordResets.$inferSelect;
export type NewPasswordReset = typeof passwordResets.$inferInsert;

export type MoneyType = MoneyEntry["type"];
export type MoneyCategory = MoneyEntry["category"];
