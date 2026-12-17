/**
 * Stage 0022 one-off data migration: move ALL records from the demo
 * account to the user's own account (forubz@gmail.com), keeping the
 * demo account existing but empty. Row ids are NOT changed, so the
 * device's local replica keeps matching on the next sync pull.
 *
 * Prereq: the target account must already exist (it is created by the
 * user's first Google sign-in).
 *
 * Usage:  node scripts/migrate-demo-to-forubz.mjs [fromEmail] [toEmail]
 *         (defaults: demo@mentat.local -> forubz@gmail.com)
 *
 * Takes a timestamped backup of data/mentat.db before touching anything.
 */
import { createClient } from "@libsql/client";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const dbFile = path.join(here, "..", "data", "mentat.db");

const fromEmail = process.argv[2] ?? "demo@mentat.local";
const toEmail = process.argv[3] ?? "forubz@gmail.com";

const client = createClient({ url: `file:${dbFile}` });

// ── 1. Resolve both users ─────────────────────────────────────────────────
const fromRes = await client.execute("SELECT id, email FROM users WHERE email = ?", [fromEmail]);
const toRes = await client.execute("SELECT id, email FROM users WHERE email = ?", [toEmail]);
if (fromRes.rows.length === 0) {
  console.error(`ABORT: source account ${fromEmail} not found.`);
  process.exit(1);
}
if (toRes.rows.length === 0) {
  console.error(`ABORT: target account ${toEmail} not found (create it first via Google sign-in).`);
  process.exit(1);
}
const fromId = fromRes.rows[0].id;
const toId = toRes.rows[0].id;
console.log(`source: ${fromEmail} (${fromId})`);
console.log(`target: ${toEmail} (${toId})`);

// ── 2. Backup ─────────────────────────────────────────────────────────────
const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const backupFile = `${dbFile}.bak-0022-${stamp}`;
fs.copyFileSync(dbFile, backupFile);
console.log(`backup: ${backupFile}`);

// ── 3. Move the rows (one transaction, row ids unchanged) �────────────────
const TABLES = [
  "tasks",
  "money_entries",
  "food_entries",
  "foods",
  "meds",
  "health_entries",
];

await client.execute("BEGIN IMMEDIATE");
try {
  for (const t of TABLES) {
    const before = (await client.execute(`SELECT count(*) AS n FROM ${t} WHERE user_id = ?`, [fromId])).rows[0].n;
    await client.execute(`UPDATE ${t} SET user_id = ? WHERE user_id = ?`, [toId, fromId]);
    const afterFrom = (await client.execute(`SELECT count(*) AS n FROM ${t} WHERE user_id = ?`, [fromId])).rows[0].n;
    const afterTo = (await client.execute(`SELECT count(*) AS n FROM ${t} WHERE user_id = ?`, [toId])).rows[0].n;
    console.log(`${t}: moved ${before} rows (source now ${afterFrom}, target now ${afterTo})`);
    if (before !== 0 && afterFrom !== 0) throw new Error(`${t}: source still has rows after UPDATE`);
  }
  await client.execute("COMMIT");
} catch (e) {
  await client.execute("ROLLBACK");
  console.error(`ABORT (rolled back): ${e.message}`);
  process.exit(1);
}

// ── 4. Final state ────────────────────────────────────────────────────────
for (const t of TABLES) {
  const rows = await client.execute(`SELECT user_id, count(*) AS n FROM ${t} GROUP BY user_id`);
  const byUser = rows.rows
    .map((r) => `${r.user_id === fromId ? fromEmail : r.user_id === toId ? toEmail : r.user_id}: ${r.n}`)
    .join(", ");
  console.log(`${t} → ${byUser || "empty"}`);
}
console.log("done.");
