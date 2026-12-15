import type { ParsedAction } from "@mentat/ai";
import { createFood, createMoney, createTask } from "@/data/local";

/** "Today" in the device's local time (see the note in (tabs)/index.tsx). */
function today(): string {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/**
 * Writes parsed AI actions to the local database (local-first + outbox,
 * see `data/local.ts`). Individual failures are swallowed on purpose —
 * the sync retry surfaces them. Returns how many rows were written.
 *
 * Shared by the text AiInput (home tab) and the global voice input
 * (stage 0010).
 */
export function applyActions(userId: string, actions: ParsedAction[]): number {
  let written = 0;
  for (const action of actions) {
    try {
      if (action.type === "task") {
        createTask(userId, {
          title: action.title,
          note: action.note,
          date: action.date,
        });
        written++;
      } else if (action.type === "money") {
        createMoney(userId, {
          title: action.title,
          amountCents: action.amountCents,
          type: action.entryType,
          // stage 0014: the LLM classifies the category; absent → "other"
          category: action.category ?? "other",
          date: action.date ?? today(),
        });
        written++;
      } else {
        createFood(userId, {
          title: action.title,
          kcal: action.kcal,
          protein: action.protein,
          fat: action.fat,
          carbs: action.carbs,
          grams: action.grams,
        });
        written++;
      }
    } catch {
      // keep going; individual failures are surfaced by the sync retry
    }
  }
  return written;
}
