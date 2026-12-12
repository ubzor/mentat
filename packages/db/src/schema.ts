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
export type PasswordReset = typeof passwordResets.$inferSelect;
export type NewPasswordReset = typeof passwordResets.$inferInsert;

export type MoneyType = MoneyEntry["type"];
