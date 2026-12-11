import fs from "node:fs";
import path from "node:path";
import { createClient, type Client } from "@libsql/client";
import { drizzle } from "drizzle-orm/libsql";
import { migrate } from "drizzle-orm/libsql/migrator";
import { newId } from "@mentat/db";
import * as schema from "@mentat/db/schema";
import { hashPassword } from "./password";

type MentatDb = ReturnType<typeof createDrizzle>;

let _db: Promise<MentatDb> | null = null;

function createDrizzle(client: Client) {
  return drizzle(client, { schema });
}

function migrationsFolder(): string {
  if (process.env.DRIZZLE_MIGRATIONS_DIR) {
    return process.env.DRIZZLE_MIGRATIONS_DIR;
  }
  // The app lives in apps/next inside the monorepo; migrations are shipped
  // with the @mentat/db package. Kept as a statically scoped relative path
  // to avoid turbopack tracing the whole project.
  return path.join(process.cwd(), "..", "..", "packages", "db", "src", "migrations");
}

async function seedDemoUser(client: Client): Promise<void> {
  const email = process.env.DEMO_USER_EMAIL;
  const password = process.env.DEMO_USER_PASSWORD;
  if (!email || !password) return;
  const existing = await client.execute(
    "SELECT id FROM users WHERE email = ?",
    [email],
  );
  if (existing.rows.length > 0) return;
  const id = newId();
  await client.execute(
    "INSERT INTO users (id, email, password_hash, name, locale, created_at) VALUES (?, ?, ?, ?, 'ru', datetime('now'))",
    [id, email, hashPassword(password), "Demo"],
  );
}

async function init(): Promise<MentatDb> {
  // Statically scoped to the `data/` subfolder (see turbopack tracing rules).
  const dataDir = path.join(process.cwd(), "data");
  fs.mkdirSync(dataDir, { recursive: true });
  const fileName = path.basename(process.env.DATABASE_FILE ?? "mentat.db");
  const client = createClient({ url: `file:${path.join(dataDir, fileName)}` });
  await client.execute("PRAGMA foreign_keys = ON");
  const db = createDrizzle(client);
  try {
    await migrate(db, { migrationsFolder: migrationsFolder() });
  } catch (err) {
    console.warn("[db] failed to apply migrations:", err);
  }
  await seedDemoUser(client);
  return db;
}

/** Lazily initializes and returns the database instance. */
export function db(): Promise<MentatDb> {
  if (!_db) _db = init();
  return _db;
}
