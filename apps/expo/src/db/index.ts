import * as SQLite from "expo-sqlite";
import { drizzle, type ExpoSQLiteDatabase } from "drizzle-orm/expo-sqlite";
import { clientSchema } from "./schema-client";
import { migrations } from "./migrations.gen";

export type MentatDb = ExpoSQLiteDatabase<typeof clientSchema>;

let _db: MentatDb | null = null;

/** Applies generated SQL migrations, tracking applied tags in a local table. */
function applyMigrations(sqlite: SQLite.SQLiteDatabase): void {
  sqlite.execSync(
    "CREATE TABLE IF NOT EXISTS __mentat_migrations (id TEXT PRIMARY KEY, applied_at TEXT NOT NULL)",
  );
  const rows = sqlite.getAllSync<{ id: string }>("SELECT id FROM __mentat_migrations");
  const applied = new Set(rows.map((r) => r.id));
  for (const m of migrations) {
    if (applied.has(m.id)) continue;
    sqlite.execSync(m.sql);
    sqlite.runSync("INSERT INTO __mentat_migrations (id, applied_at) VALUES (?, datetime('now'))", [
      m.id,
    ]);
  }
}

/**
 * Opens (once) the local database and returns the drizzle instance.
 * The expo-sqlite drizzle driver is fully synchronous.
 */
export function getDb(): MentatDb {
  if (_db) return _db;
  const sqlite = SQLite.openDatabaseSync("mentat.db");
  applyMigrations(sqlite);
  // Keep foreign-key enforcement OFF on this connection. The local DB
  // is a replica of the server state — referential integrity is
  // enforced server-side (the server connection runs
  // `PRAGMA foreign_keys = ON`), and the sync pull inserts rows for
  // users that have NO local `users` row (the login flow only stores
  // the token, it never writes to the DB). With FK enforcement on,
  // every pulled insert would throw SQLITE_CONSTRAINT after the
  // pull's deletes had already run, wiping the local tables without
  // restoring them (stage-0013 incident: the 0003 table-rebuild
  // migration ends with `PRAGMA foreign_keys=ON`, which flipped the
  // connection's state and made the user's data "disappear").
  sqlite.execSync("PRAGMA foreign_keys = OFF");
  _db = drizzle(sqlite, { schema: clientSchema });
  return _db;
}
