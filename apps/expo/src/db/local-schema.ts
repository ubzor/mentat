import { sqliteTable, text } from "drizzle-orm/sqlite-core";

/**
 * Local-only table: a queue of changes that must be pushed to the server.
 * Lives only in the mobile client database (not part of the shared schema).
 */
export const outbox = sqliteTable("outbox", {
  id: text("id").primaryKey(),
  /** which shared table the change belongs to */
  table: text("table").notNull(),
  /** "upsert" or "delete" */
  op: text("op").notNull(),
  /** row id (for delete ops) */
  rowId: text("row_id"),
  /** full row as JSON (for upsert ops) */
  payload: text("payload"),
  createdAt: text("created_at").notNull(),
});

export type OutboxEntry = typeof outbox.$inferSelect;
