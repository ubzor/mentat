import type { ParsedAction } from "@mentat/ai";
import {
  createFood,
  createMoney,
  createTask,
  listMeds,
  logVital,
  seedFoodRef,
  setMedStockByName,
} from "@/data/local";

function localIsoOf(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** "Today" in the device's local time (see the note in (tabs)/index.tsx).
 *  Exported: the AI action UI compares it with the resolved vital target
 *  (stage 0016). */
export function today(): string {
  return localIsoOf(new Date());
}

/**
 * Stage 0016: the (date, slot) a vital is saved to when the phrase does
 * not name a time of day. The windows mirror the Health tab's editing
 * rules (medication-reminders.tsx, LATE_EVENING_HOUR = 6):
 *   06:00–14:59 local → today's "morning" (Утро);
 *   15:00–23:59 local → today's "bedtime" (Перед сном);
 *   00:00–05:59 local → YESTERDAY's "bedtime" — the tab keeps the
 *   previous day's evening + bedtime sections editable until 06:00, so
 *   a pre-06:00 measurement belongs to the previous night's row, not
 *   the new day's.
 */
export function resolveVitalTarget(
  explicit?: "morning" | "bedtime",
): { date: string; slot: "morning" | "bedtime" } {
  if (explicit) return { date: today(), slot: explicit };
  const d = new Date();
  const h = d.getHours();
  if (h >= 6 && h < 15) return { date: today(), slot: "morning" };
  if (h >= 15) return { date: today(), slot: "bedtime" };
  const y = new Date(d.getFullYear(), d.getMonth(), d.getDate() - 1);
  return { date: localIsoOf(y), slot: "bedtime" };
}

export interface ApplyActionsResult {
  written: number;
  /** i18n keys of the rejected actions (out-of-range vitals, stage 0016). */
  errors: string[];
}

/**
 * Writes parsed AI actions to the local database (local-first + outbox,
 * see `data/local.ts`). Individual write failures are swallowed on
 * purpose — the sync retry surfaces them.
 *
 * Shared by the text AiInput (home tab) and the global voice input
 * (stage 0010). Stage 0016 adds `health` actions (bp / pulse / weight):
 * they are validated with the SAME ranges as the manual vital form
 * (medication-reminders.tsx submit()) — out-of-range values are NOT
 * written, the i18n key is reported via `errors` instead. Stage 0016
 * round 2 adds `stock` actions (medication supply top-ups): the spoken
 * med name is matched against the regimen (exact, then containment —
 * ASR noise tolerant), "add" sums onto the current shared supply,
 * "set" replaces it; an unmatched name reports `stock_med_not_found`.
 */
export function applyActions(
  userId: string,
  actions: ParsedAction[],
): ApplyActionsResult {
  let written = 0;
  const errors: string[] = [];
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
      } else if (action.type === "health") {
        // Date + slot from the phrase (explicit time of day) or the
        // wall-clock windows (see resolveVitalTarget): pre-06:00 writes
        // to YESTERDAY's bedtime row, which the Health tab keeps
        // editable until 06:00 (the "late evening" rule).
        const { date, slot } = resolveVitalTarget(action.slot);
        if (action.kind === "bp") {
          const s = action.systolic ?? NaN;
          const d = action.diastolic ?? NaN;
          if (
            !Number.isInteger(s) ||
            !Number.isInteger(d) ||
            s < 50 ||
            s > 300 ||
            d < 30 ||
            d > 200
          ) {
            errors.push("health_bp_invalid");
            continue;
          }
          logVital(userId, "bp", date, slot, { systolic: s, diastolic: d });
        } else if (action.kind === "pulse") {
          const b = action.bpm ?? NaN;
          if (!Number.isInteger(b) || b < 20 || b > 300) {
            errors.push("health_pulse_invalid");
            continue;
          }
          logVital(userId, "pulse", date, slot, { bpm: b });
        } else {
          const w = action.weightKg ?? NaN;
          if (!Number.isFinite(w) || w < 20 || w > 400) {
            errors.push("health_weight_invalid");
            continue;
          }
          logVital(userId, "weight", date, slot, { weightKg: +w.toFixed(1) });
        }
        written++;
      } else if (action.type === "stock") {
        // Stage 0016 round 2: refill a medication's remaining supply —
        // "add" tops it up BY amount («Пополни Золофт на 28»), "set"
        // sets the remaining count TO amount («Установи ... равное 29»).
        const norm = (s: string) =>
          s.trim().toLowerCase().replace(/\s+/g, " ");
        const spoken = norm(action.medName);
        const meds = listMeds(userId);
        // exact (case/space-insensitive) first, then containment either
        // way — ASR clips or adds syllables ("Золот" → "Золофт")
        if (!Number.isFinite(action.amount) || action.amount < 0) {
          errors.push("stock_invalid");
          continue;
        }
        const med =
          meds.find((m) => norm(m.name) === spoken) ??
          (spoken
            ? meds.find(
                (m) =>
                  norm(m.name).includes(spoken) ||
                  spoken.includes(norm(m.name)),
              )
            : undefined);
        if (!med) {
          errors.push("stock_med_not_found");
          continue;
        }
        if (action.op === "add" && action.amount <= 0) {
          errors.push("stock_invalid");
          continue;
        }
        // same-name rows share one supply (see setMedStockByName): the
        // "add" base is the supply's current total
        const current = meds
          .filter((m) => m.name === med.name)
          .reduce((sum, m) => sum + (m.stockCount ?? 0), 0);
        const next =
          action.op === "add" ? current + action.amount : action.amount;
        setMedStockByName(
          userId,
          med.name,
          Math.round(next * 100) / 100,
        );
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
        // Stage 0021: a NOT-yet-known food (no `knownFood` — its values
        // are an AI estimate) seeds the user's foods library from that
        // estimate, so the next occurrence is deterministic + editable
        // in the "Мои продукты" screen. Insert-if-absent: an existing
        // row (user-corrected or not) is never overwritten here. Needs
        // a gram amount to derive the per-100 g values.
        if (!action.knownFood && action.grams && action.grams > 0) {
          const k = 100 / action.grams;
          seedFoodRef(userId, action.title, {
            kcalPer100g: Math.round(action.kcal * k),
            proteinPer100g: +((action.protein ?? 0) * k).toFixed(1),
            fatPer100g: +((action.fat ?? 0) * k).toFixed(1),
            carbsPer100g: +((action.carbs ?? 0) * k).toFixed(1),
          });
        }
        written++;
      }
    } catch {
      // keep going; individual failures are surfaced by the sync retry
    }
  }
  return { written, errors };
}
