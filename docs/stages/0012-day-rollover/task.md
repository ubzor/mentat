# Stage 0012: Midnight day rollover — the app's "today" flips to the new local day at 00:00

**Status:** done (2026-12-15)
**Started:** 2026-12-15

## 1. Goal

When the local calendar day changes at midnight, every screen that
shows "today" (Home's "Сегодня" card, the Health tab's 7-day window +
header, the Food tab's 7-day window + header) must roll over to the
new day **without an app restart**. User report: stayed in the app
across midnight — it was Dec 14, became Dec 15, the app still showed
"Сегодня = 14 декабря".

## 2. Scope

- In:
  - New hook `apps/expo/src/lib/use-today.ts`:
    - `localIso(d)` — local-time "YYYY-MM-DD" (same convention the
      Food/Health patterns already use);
    - `useToday()` — returns the current local calendar day and
      re-renders its consumer when the day changes:
      1. a `setTimeout` scheduled at the next local midnight (+1 s
         buffer), re-armed after firing;
      2. an `AppState` change → `active` listener that re-checks the
         date every time the app comes to the foreground (Android
         backgrounds freeze/throttle JS timers — the foreground
         re-check is what covers "slept with the app open, opened it
         in the morning").
  - `apps/expo/src/app/(tabs)/health.tsx` — day from `useToday()` in
    the `useMemo` deps so `rowsToData(health, meds, new Date())`
    rebuilds the 7-day window (new day = last), the header eyebrow +
    "Сегодня" move to the new day, and `lateEvening` (stage-0011 rule:
    before 06:00 local the previous day's evening + bedtime stay
    editable) is recomputed at flip time. Selection stays at index 6
    (last day) — it follows the new day automatically.
  - `apps/expo/src/app/(tabs)/food.tsx` — the same one-line wiring
    (`rowsToData(food, new Date())` in the memo).
  - `apps/expo/src/app/(tabs)/index.tsx` (Home) — `useToday()` so the
    "Сегодня" card re-renders at midnight; the local `today()`
    helper is replaced by the shared `localIso`. While here: the
    card's kcal filter used `eatenAt.slice(0, 10)` (the UTC date of
    the ISO string), which desynced from the Food tab's local-day
    grouping exactly in the 00:00–03:00 (UTC+3) window the stage is
    about — now groups by `localIso(new Date(eatenAt))` (stage-6
    comment's stated intent was the local day all along).
- Out (explicitly NOT doing in this stage):
  - Tasks and Money tabs — static sample-data reconstructions
    (hardcoded week of Nov 16–22, 2026); they will be reworked on
    real data in a later stage.
  - Backend / web — the server has no "today" UI; AI actions already
    compute the date at application time (`data/actions.ts`), always
    fresh.
  - A second tick at 06:00 to flip `lateEvening` off mid-session —
    the flag is correct at flip time (00:00) and self-corrects on the
    next data mutation / foreground re-check; the user-visible part of
    the bug is the day display.
  - Local notifications / scheduled reminders (still "coming soon").

## 3. Plan

1. Stage docs: this file + `log.md` + index row in `docs/README.md`.
2. `apps/expo/src/lib/use-today.ts` — the hook (pure JS + RN
   `AppState`; no new dependency).
3. Wire into `health.tsx`, `food.tsx`, `index.tsx`.
4. Stage gate: `pnpm --filter mentat-mobile typecheck`
   (`npx tsc --noEmit` in `apps/expo`) + `npx expo lint`.
5. Release APK (JS-only rebuild), install on the Galaxy A56
   (`adb install -r`):
   - (a) fresh launch after midnight → all tabs show 15 December
     (the kept-alive old build showed 14 December);
   - (b) **live-flip test**: temporary test build where the hook's
     "next midnight" is shifted ~15 s into the future → open the
     Health tab, watch the header flip "Среда, 15 декабря / Сегодня"
     → "Четверг, 16 декабря" and the "Сегодня" marker in the week
     strip move to the 16th; verify `lateEvening` becomes true
     (yesterday's evening editable). Revert the temporary change and
     note it in `log.md`.
6. Final release APK from the reverted source, install, confirm the
   real date shows.
7. `summary.md` + index status `done`.

## 4. Acceptance criteria

- [ ] App kept open across (a real or test-shifted) midnight shows the
      NEW local date in the Home card, Health header + week strip, and
      Food week strip — without restart, without any user action.
- [ ] Health: after the flip, the last day of the 7-day window is the
      new date, "Сегодня" points to it, the eyebrow shows the new
      weekday + date; `lateEvening` = true after the flip (before
      06:00).
- [ ] Food: same strip/header behavior.
- [ ] Home "Сегодня" card totals re-filter by the new date.
- [ ] Foreground re-check: date correct after returning from the
      background on a new day (covered by the same `AppState` path
      the midnight timer uses; verified on device where possible).
- [ ] `pnpm --filter mentat-mobile typecheck` and `npx expo lint`
      clean.
- [ ] No new runtime dependencies; the temporary test-offset code is
      fully reverted before the final build.
