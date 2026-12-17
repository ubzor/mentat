/**
 * Stage 0021 one-off backfill: seed the server `foods` table from
 * existing `food_entries` — latest row per user per lower(title),
 * only rows with a gram amount, values scaled to per-100 g.
 *
 *   node scripts/backfill-foods.mjs
 */
import { createClient } from "@libsql/client";
import { randomUUID } from "node:crypto";
import path from "node:path";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const dbFile = path.join(here, "..", "data", "mentat.db");

const client = createClient({ url: `file:${dbFile}` });

const res = await client.execute(`
  WITH ranked AS (
    SELECT user_id, title, kcal, protein, fat, carbs, grams,
           ROW_NUMBER() OVER (
             PARTITION BY user_id, lower(title) ORDER BY eaten_at DESC
           ) AS rn
    FROM food_entries
    WHERE grams IS NOT NULL AND grams > 0
  )
  SELECT user_id, title, kcal, protein, fat, carbs, grams
  FROM ranked WHERE rn = 1
`);

const now = new Date().toISOString().replace("T", " ").substring(0, 19);
let seeded = 0;
for (const row of res.rows) {
  const { user_id: userId, title, kcal, protein, fat, carbs, grams } = row;
  const k = 100 / grams;
  await client.execute(
    `INSERT INTO foods
       (id, user_id, name, kcal_per_100g, protein_per_100g,
        fat_per_100g, carbs_per_100g, created_at, updated_at)
     VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
    [
      randomUUID(),
      userId,
      title,
      Math.round(kcal * k),
      Math.round((protein ?? 0) * k * 10) / 10,
      Math.round((fat ?? 0) * k * 10) / 10,
      Math.round((carbs ?? 0) * k * 10) / 10,
      now,
      now,
    ],
  );
  seeded++;
}

const check = await client.execute("SELECT count(*) AS n FROM foods");
console.log(`seeded ${seeded} foods rows (table total: ${check.rows[0].n})`);
