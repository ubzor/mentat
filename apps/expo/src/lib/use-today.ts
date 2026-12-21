import { AppState } from "react-native";
import { useEffect, useState } from "react";

/**
 * Stage 0012: the local calendar day flips at midnight — without an app
 * restart. "Today" everywhere in the app (the Home "Сегодня" card, the
 * Health and Food 7-day windows) is otherwise evaluated from
 * `new Date()` at render/map time only: nothing recomputes it when the
 * day changes, so an app kept alive across midnight keeps showing
 * yesterday as "Сегодня".
 */

/** Local-time "YYYY-MM-DD" (same convention as the Food/Health patterns). */
export function localIso(d: Date): string {
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, "0")}-${String(d.getDate()).padStart(2, "0")}`;
}

/** Local midnight (00:00) of `d`'s calendar day. */
function startOfDay(d: Date): Date {
  return new Date(d.getFullYear(), d.getMonth(), d.getDate());
}

/**
 * The current local calendar day — a local-midnight (00:00) `Date` —
 * flipping to the next day at midnight (stage 0012).
 *
 * Consumers pass the value as `now` to `rowsToData(…, now)` /
 * `buildWeek(now)` / `buildHealthWeek(now)`: the 7-day window then
 * always spans "today − 6 … today" where "today" is the hook's day, so
 * the window slides forward the moment the hook flips.
 *
 * The flip happens on two paths:
 *  1. a timeout scheduled at the next local midnight (+1 s buffer),
 *     re-armed after it fires;
 *  2. every time the app comes back to the foreground
 *     (`AppState → active`) — a backgrounded Android app freezes JS
 *     timers, so this is the path that covers "slept with the app open,
 *     opened it in the morning".
 *
 * Wall-clock-dependent flags (Health's "late evening" rule) must be
 * evaluated from `new Date()` at map time, NOT from this value — the
 * anchor is midnight by definition, whose hours read 0 all day.
 */
export function useToday(): Date {
  const [today, setToday] = useState<Date>(() => startOfDay(new Date()));

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout> | undefined;

    const sync = () => {
      setToday((prev) => {
        const next = startOfDay(new Date());
        // identical value → React bails out, no re-render
        return next.getTime() === prev.getTime() ? prev : next;
      });
    };

    // stage-0027: the timer is one-shot — re-arm it after it fires.
    // Previously only the AppState→active path re-armed, so a process
    // that crossed midnight in the FOREGROUND (timer fired, the app
    // never backgrounded afterwards) had no timer left for the
    // following nights.
    const onMidnight = () => {
      sync();
      schedule();
    };

    const schedule = () => {
      if (timer !== undefined) clearTimeout(timer);
      const now = new Date();
      const nextMidnight = new Date(now.getFullYear(), now.getMonth(), now.getDate() + 1);
      timer = setTimeout(onMidnight, nextMidnight.getTime() - now.getTime() + 1000);
    };

    schedule();

    const subscription = AppState.addEventListener("change", (state) => {
      if (state === "active") {
        sync();
        schedule();
      }
    });

    return () => {
      if (timer !== undefined) clearTimeout(timer);
      subscription.remove();
    };
  }, []);

  return today;
}
