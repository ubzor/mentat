import { sql } from "drizzle-orm";
import { index, integer, real, sqliteTable, text } from "drizzle-orm/sqlite-core";

const now = sql`(datetime('now'))`;

export const users = sqliteTable("users", {
  id: text("id").primaryKey(),
  email: text("email").notNull().unique(),
  /**
   * NULL for OAuth-only accounts (stage 0022): users created via
   * `POST /api/auth/google` have no password. Password login for such
   * accounts is rejected (no hash to verify against).
   */
  passwordHash: text("password_hash"),
  name: text("name").notNull(),
  locale: text("locale", { enum: ["ru", "en"] }).notNull().default("ru"),
  /**
   * Google's stable account ID — the `sub` claim of the Google ID token
   * (stage 0022). UNIQUE: one Google account links to at most one Mentat
   * user; NULL = not linked yet. Same-email identity rule: a Google login
   * whose email matches an existing account is LINKED to it (this column
   * gets set on that row), so one email = one account regardless of the
   * login method.
   */
  googleSub: text("google_sub").unique(),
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

/**
 * The user's foods library (stage 0021): one row per known food name
 * with its per-100 g values. Two sources: (1) auto-seeded from the first
 * AI estimate of a not-yet-known food (never overwritten afterwards —
 * the user's corrected value wins), (2) user edits in the "Мои продукты"
 * screen (Food tab → top-right button). The parse prompt carries the
 * library's NAMES so the LLM can semantically match a phrase's food
 * against them; matched entries' values are computed deterministically
 * from this table (per-100 g × grams) — zero estimate variance.
 *
 * Name matching is application-level (case-insensitive; the client also
 * normalizes word order), so there is no DB-level unique constraint on
 * the name — only a plain index for the per-user lookups.
 */
export const foods = sqliteTable(
  "foods",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .references(() => users.id, { onDelete: "cascade" }),
    /** canonical name in the user's language */
    name: text("name").notNull(),
    /** kilocalories per 100 g */
    kcalPer100g: integer("kcal_per_100g").notNull(),
    /** grams of protein per 100 g */
    proteinPer100g: real("protein_per_100g").notNull().default(0),
    /** grams of fat per 100 g */
    fatPer100g: real("fat_per_100g").notNull().default(0),
    /** grams of carbs per 100 g */
    carbsPer100g: real("carbs_per_100g").notNull().default(0),
    createdAt: text("created_at")
      .notNull()
      .default(now),
    updatedAt: text("updated_at")
      .notNull()
      .default(now),
  },
  (table) => [
    index("foods_user_id_idx").on(table.userId),
    index("foods_user_name_idx").on(table.userId, table.name),
  ],
);

/**
 * The user's personal targets (stage 0026): ONE row per user (user_id
 * UNIQUE) with the goal weight and the "undesirable above" limits for
 * BP / resting pulse. The Health summary card (stage-0026 revision of
 * the Health-charts page) compares the period's MEAN against the
 * limits; the weight row shows the distance to the goal.
 *
 * Created lazily by the app on the first goal edit — there is no
 * phantom row until the user actually saves something. NULL
 * `targetWeightKg` = "no weight goal set yet" (the UI offers to set
 * it); the BP/pulse limits carry clinical-ish schema defaults so the
 * status works out of the box on a pre-seeded row.
 *
 * `kcalMax` is seeded now (default 2100 — the value the Food charts'
 * dashed limit line draws from the hardcoded `GOAL_KCAL`) so the
 * dynamic kcal-target stage later needs no extra migration; nothing
 * reads the column in this stage.
 */
export const userGoals = sqliteTable(
  "user_goals",
  {
    id: text("id").primaryKey(),
    userId: text("user_id")
      .notNull()
      .unique()
      .references(() => users.id, { onDelete: "cascade" }),
    /** kg, NULL = the user has not set a weight goal yet */
    targetWeightKg: real("target_weight_kg"),
    /** the upper "still normal" systolic bound, mmHg */
    bpSysMax: integer("bp_sys_max").notNull().default(130),
    /** the upper "still normal" diastolic bound, mmHg */
    bpDiaMax: integer("bp_dia_max").notNull().default(85),
    /** the upper "still normal" resting pulse, bpm */
    pulseMax: integer("pulse_max").notNull().default(80),
    /** the daily kcal limit for the Food charts (default 2100) */
    kcalMax: integer("kcal_max").notNull().default(2100),
    createdAt: text("created_at")
      .notNull()
      .default(now),
    updatedAt: text("updated_at")
      .notNull()
      .default(now),
  },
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
export type Food = typeof foods.$inferSelect;
export type NewFood = typeof foods.$inferInsert;
export type UserGoals = typeof userGoals.$inferSelect;
export type NewUserGoals = typeof userGoals.$inferInsert;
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
