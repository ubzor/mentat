import { z } from "zod";
import { createInsertSchema, createUpdateSchema } from "drizzle-zod";
import * as schema from "./schema";

/** Create-task payload (userId and ids are set by the server). */
export const taskCreateSchema = createInsertSchema(schema.tasks).pick({
  title: true,
  note: true,
  date: true,
  done: true,
});

/** Update-task payload (all fields except id are optional). */
export const taskUpdateSchema = createUpdateSchema(schema.tasks)
  .pick({
    id: true,
    title: true,
    note: true,
    date: true,
    done: true,
  })
  .partial({
    title: true,
    note: true,
    date: true,
    done: true,
  });

/**
 * Create-money payload.
 * `amount` is the main currency unit (e.g. 250 = 250.00);
 * the API layer converts it to `amountCents`.
 * `date` is optional — the API defaults it to today.
 */
export const moneyCreateSchema = createInsertSchema(schema.moneyEntries)
  .pick({
    title: true,
    type: true,
    category: true,
    note: true,
    date: true,
  })
  .partial({ date: true })
  .extend({
    amount: z
      .number()
      .finite()
      .refine((v) => v !== 0, "amount must be non-zero"),
  });

/** Update-money payload (all fields except id are optional). */
export const moneyUpdateSchema = createUpdateSchema(schema.moneyEntries)
  .pick({
    id: true,
    title: true,
    type: true,
    category: true,
    note: true,
    date: true,
    amountCents: true,
  })
  .partial({
    title: true,
    type: true,
    category: true,
    note: true,
    date: true,
    amountCents: true,
  });

/**
 * Create-food payload.
 * `eatenAt` is optional — the API defaults it to now.
 */
export const foodCreateSchema = createInsertSchema(schema.foodEntries)
  .pick({
    title: true,
    kcal: true,
    protein: true,
    fat: true,
    carbs: true,
    grams: true,
    eatenAt: true,
  })
  .partial({ eatenAt: true });

/** Update-food payload (all fields except id are optional). */
export const foodUpdateSchema = createUpdateSchema(schema.foodEntries)
  .pick({
    id: true,
    title: true,
    kcal: true,
    protein: true,
    fat: true,
    carbs: true,
    grams: true,
    eatenAt: true,
  })
  .partial({
    title: true,
    kcal: true,
    protein: true,
    fat: true,
    carbs: true,
    grams: true,
    eatenAt: true,
  });
