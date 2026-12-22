/**
 * Import data rows from a local SQLite `.dump` file into the remote
 * (Turso) database. One-shot operational tool (used for the initial
 * data move off the local file DB — see docs/OPS.md).
 *
 * Usage:
 *   1. The remote DB must already have its schema + migration records —
 *      run `pnpm migrate` (scripts/migrate.mjs) FIRST.
 *   2. TURSO_URL=libsql://… TURSO_AUTH_TOKEN=*** \
 *        node scripts/import-dump.mjs /tmp/mentat-dump.sql
 *
 * What it does:
 *   - reads the dump (standard `sqlite3 db .dump` format: DDL blocks and
 *     one INSERT per line);
 *   - skips DDL (CREATE TABLE …) — the schema comes from migrations;
 *   - skips `__drizzle_migrations` rows — already recorded by migrate.mjs;
 *   - executes all data INSERTs in ONE transaction with foreign keys ON,
 *     so any violation rolls the whole import back.
 *
 * Re-running the script DUPLICATES rows — this is not idempotent.
 */
import fs from "node:fs";

const dumpPath = process.argv[2];
if (!dumpPath) {
  console.error("usage: node scripts/import-dump.mjs <path-to-dump.sql>");
  process.exit(2);
}

const url = process.env.TURSO_URL;
const authToken = process.env.TURSO_AUTH_TOKEN;
if (!url || !authToken) {
  console.error("TURSO_URL and TURSO_AUTH_TOKEN are required");
  process.exit(2);
}

const { createClient } = await import("@libsql/client");

const sql = fs.readFileSync(dumpPath, "utf8");
const inserts = sql
  .split("\n")
  .filter((line) => line.startsWith("INSERT INTO ") && line.endsWith(");"))
  .filter((line) => !line.startsWith("INSERT INTO __drizzle_migrations"));

console.log(`[import-dump] ${inserts.length} data INSERTs to execute`);

const client = createClient({ url, authToken });
await client.execute("PRAGMA foreign_keys = ON");

let done = 0;
try {
  await client.transaction(async (tx) => {
    for (const stmt of inserts) {
      await tx.execute(stmt);
      done += 1;
      if (done % 50 === 0) console.log(`[import-dump] ${done}/${inserts.length}`);
    }
  });
  console.log(`[import-dump] OK — ${done} rows imported`);
} catch (err) {
  console.error(
    "[import-dump] FAILED (rolled back):",
    err instanceof Error ? err.message : err,
  );
  process.exitCode = 1;
} finally {
  await client.close();
}
