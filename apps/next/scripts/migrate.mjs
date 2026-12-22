/**
 * Apply Drizzle migrations to the remote (Turso) database at BUILD time.
 *
 * Wired into the Vercel build command: `next build && node scripts/migrate.mjs`
 *
 * Why build time instead of runtime:
 *  - Vercel serverless bundles do not reliably ship the SQL files under
 *    packages/db/src/migrations (they are read from disk at runtime),
 *    so runtime `migrate()` against Turso would silently no-op or warn.
 *  - Concurrently starting function instances would race the migrator.
 *  - A failing migration fails the deploy (red build) instead of the
 *    first production request.
 *  - Preview deployments are a safe no-op: the migrator records applied
 *    migrations in `_drizzle_migrations` and skips what is already there.
 *
 * Local development does NOT use this script — the file-based SQLite DB
 * gets its migrations at startup (see lib/db.ts). To run it manually
 * against Turso from a machine that has the repo checked out:
 *   TURSO_URL=libsql://… TURSO_AUTH_TOKEN=*** node apps/next/scripts/migrate.mjs
 */
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const appRoot = path.resolve(here, "..");

const url = process.env.TURSO_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;

if (!url || !authToken) {
  console.log("[migrate] TURSO_URL/TURSO_AUTH_TOKEN not set — nothing to do.");
  process.exit(0);
}

const { createClient } = await import("@libsql/client");
const { drizzle } = await import("drizzle-orm/libsql");
const { migrate } = await import("drizzle-orm/libsql/migrator");

const client = createClient({ url, authToken });
const db = drizzle(client);

const migrationsFolder =
  process.env.DRIZZLE_MIGRATIONS_DIR ??
  path.resolve(appRoot, "..", "..", "packages", "db", "src", "migrations");

try {
  await migrate(db, { migrationsFolder });
  console.log(`[migrate] migrations OK → ${url}`);
} catch (err) {
  console.error("[migrate] FAILED:", err);
  process.exitCode = 1;
} finally {
  await client.close();
}
