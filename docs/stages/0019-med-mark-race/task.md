# Stage 0019 — Med-group mark race + «Отмечено» label

**Status:** done (2026-12-17)

## Goal

User report (2026-12-17, ru): marking today's med group checkbox the
first time did nothing visible ("не отметилось") and a top notification
appeared that the user read as «Отмена»; the second tap showed the same
notification and only then the group became visually marked. Two
requests: (1) find out why the first tap didn't stick; (2) for a marked
group show an emerald «Отмечено» label in place of the checkbox instead
of the checkbox disappearing.

## Root cause (confirmed against server data)

The Health page's sync engine (`apps/expo/src/data/sync.ts`) takes its
outbox snapshot **synchronously at call time** (before any `await`), and
the old `handleTaken` (`medication-reminders.tsx`) started the sync from
the **first iteration** of the group's synchronous forEach that marks
every med of the slot:

1. Iteration 1 (Локрен): local row + outbox op, then `syncNow()`
   snapshots the outbox → sees ONLY Локрен's ops.
2. Iterations 2–3 ( Золофт, Флуоксетин): local rows + outbox ops are
   written AFTER the snapshot.
3. The push sends only the first med; the outbox clear removes only the
   first med's ops; the pull then **replaces the local tables with the
   server state**, which lacks the other meds' rows → they are deleted
   locally → the page reverts to unmarked.
4. `syncNow()` still returned `true` → the success toast «Отмечено» was
   shown anyway (there is no «Отмена» toast anywhere in the dose path —
   the user misread «Отмечено», first four letters identical).
5. Second tap: the first med's row survived the pull → updated in place
   (server row `updated_at` = tap-2 time); the other two had no local
   row → NEW rows with NEW ids; the first tap's leftover outbox ops
   (never pushed, never cleared) ride the second tap's push → the
   server (upsert key = row id) creates duplicate rows.

The server rows for 2026-12-17 (5 med rows: 3 originals + 2 duplicates
with tap-2 timestamps) and the same signature for 2026-12-16 morning
(09:39 MSK, 2 duplicates) reproduce every byte of the scenario.

## Fix (working tree)

- `apps/expo/src/components/patterns/medication-reminders.tsx`
  (`handleTaken`): the server confirmation (sync + toast) is deferred to
  a macrotask (`setTimeout(…, 0)`) so it runs AFTER the whole
  synchronous forEach completed → the outbox snapshot sees every op of
  the batch → one atomic push, the pull no longer wipes fresh rows.
- `apps/expo/src/data/sync.ts` (`syncNow`): if fresh outbox ops arrived
  DURING the cycle (after the push snapshot — the batch case, or the 30
  s interval cycle overlapping any user action), the pull-replace is
  SKIPPED (the rows are still local and visible; the next cycle pushes
  the fresh ops and pulls the full state). Closes the same failure
  class for every caller, not just the dose path.
- `medication-reminders.tsx` (MedGroup header) +
  `apps/expo/src/i18n/translations.ts`: a marked group now renders the
  emerald «Отмечено» label (`med_group_taken`, EN «Marked»,
  `pal.emeraldBright`, 13.5/700) in place of the checkbox.
- No change to the server, to `useToday`, or to any other pattern.

## Data repair (server DB, user-approved scope: "удалим отметку о
сегодняшнем приёме")

- Delete ALL 2026-12-17 `kind='med'` rows (the 3 originals + 2
  duplicates) so the user can re-mark the morning group by hand on the
  fixed build.
- Delete the 2 duplicate 2026-12-16 rows (tap-2 rows; the tap-1
  originals stay).
- Add one day's dose back to the 3 morning meds' stock (Локрен +0.25,
  Золофт +0.5, Флуоксетин +2): the buggy double-taps self-compensated
  in stock (tap-2's `consumeStock` ran against the pull-reset local
  rows), so the current values already reflect one dose/day for both
  days; the pre-bump makes the user's re-mark tap the single Dec-17
  consumption (net stock unchanged).

## Plan

1. [x] Root-cause analysis + server-data reconstruction.
2. [x] `handleTaken` macrotask defer.
3. [x] `sync.ts` skip-replace guard.
4. [x] Emerald «Отмечено» label + i18n keys.
5. [x] Stage gate: `pnpm --filter mentat-mobile typecheck` + `npx
       eslint` on the changed files (exit 0; re-run after the final
       source state).
6. [x] Build + install the APK on the Galaxy A56 (R5GL33BX2PZ).
7. [x] Server-DB cleanup (above) after the new APK is up; device pull
       confirmed («Утро» 3/4 + empty checkbox); UI shows the unmarked
       checkbox again.
8. [x] USER verified by hand: one tap on the morning group checkbox →
       the group stays marked on the FIRST tap, the «Отмечено» label is
       shown, the toast is «Отмечено».
9. [x] Server-DB verification after the user's tap: exactly 3 med rows
       for 2026-12-17 (all `created_at == updated_at`), no duplicates;
       stock values net-unchanged (28.5 / 18.75 / 23).
10. [x] `log.md` + `summary.md` + `docs/README.md` row.

## Acceptance

- [x] First tap on the med group checkbox marks the whole group
      persistently (no revert, no second tap needed).
- [x] No duplicate `health_entries` rows created by the mark action.
- [x] A marked group shows the emerald «Отмечено» label in place of the
      checkbox (RU locale; EN «Marked»).
- [x] Same-day data re-fetches / sync cycles never move or clobber
      fresh local dose rows (skip-replace guard in `syncNow`).
- [x] Typecheck + ESLint exit 0 on the changed files.
- [x] No commit/push (AGENTS.md — only on the user's explicit command).
