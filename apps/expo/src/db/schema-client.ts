/**
 * Full client schema: the shared @mentat/db tables plus local-only ones.
 * Used both by drizzle-kit (migration generation) and the runtime.
 *
 * Imported via relative path into the workspace package source so both
 * drizzle-kit and Metro can bundle it without package "exports" resolution.
 */
import * as core from "../../../../packages/db/src/schema";
import { outbox } from "./local-schema";

// Top-level table exports so drizzle-kit can discover them.
export const {
  users,
  sessions,
  tasks,
  moneyEntries,
  foodEntries,
  foods,
  meds,
  healthEntries,
  userGoals,
} = core;
export { outbox };

export const clientSchema = {
  ...core,
  outbox,
};

export type ClientSchema = typeof clientSchema;
