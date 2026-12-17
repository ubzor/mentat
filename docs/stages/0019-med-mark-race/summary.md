# Stage 0019 — Summary

**Status:** done (2026-12-17)

## What shipped

The Health tab's med-group checkbox no longer "fails on the first tap":
marking a slot's meds now lands atomically on the server, and a marked
group shows an emerald «Отмечено» label in place of the checkbox
instead of the checkbox disappearing.

Root cause: `syncNow()` snapshots the outbox synchronously at call time,
and the old `handleTaken` started the sync from the FIRST iteration of
the group's synchronous forEach (one checkbox marks every med of the
slot). The snapshot therefore held only the first med's ops; the push
sent just that med, and the pull — which replaces the local tables with
the server state — deleted the other meds' just-written local rows. The
page reverted to unmarked while `syncNow()` still reported success (the
toast the user read as «Отмена» was actually «Отмечено» — first four
letters identical; no «Отмена» toast exists in the dose path). The
second tap re-created the lost meds with NEW row ids, and the first
tap's leftover outbox ops (never pushed, never cleared) rode along →
the server (upsert key = row id) created duplicate rows. The server
rows reproduced the scenario byte-for-byte — including the SAME bug on
2026-12-16 morning, which this stage also cleaned up.

Fix (client-only, no server change):

1. **`medication-reminders.tsx` (`handleTaken`)** — the server
   confirmation (sync + toast) is deferred to a macrotask so the outbox
   snapshot is taken AFTER the whole synchronous forEach: one atomic
   push of the whole batch.
2. **`data/sync.ts` (`syncNow`)** — if fresh outbox ops arrived during
   the cycle (after the push snapshot), the pull-replace is SKIPPED:
   the server state would lack those rows and the replace would clobber
   them locally while their ops survive, so a later re-do creates new
   row ids → duplicates again. The rows stay local and visible; the
   next cycle pushes the fresh ops and pulls the full state. This
   protects every caller (vitals, food, meds, stock), including the 30 s
   interval cycle overlapping any user action.
3. **`medication-reminders.tsx` (MedGroup) + `i18n/translations.ts`** —
   marked group → emerald «Отмечено» label (`med_group_taken`, EN
   «Marked», `pal.emeraldBright` 13.5/700) in place of the checkbox.

## Verification (Galaxy A56, device R5GL33BX2PZ, real account)

- New APK (fix) built (2m10s) + installed + relaunched.
- Server-DB data repair after install: all 5 of Dec-17's med rows
  deleted (3 originals + 2 duplicates) so the user could re-mark by
  hand; the 2 Dec-16 tap-2 duplicate rows deleted (tap-1 originals
  kept); the 3 morning meds' stock pre-bumped by one day's dose so the
  re-mark tap is the single Dec-17 consumption.
- Device pulled the clean state («Утро» 3/4, empty checkbox) — server
  stayed clean afterwards (device outbox was empty; no resurrection).
- **USER TAPPED THE CHECKBOX ONCE**: the group stayed marked on the
  first tap (no revert, no second tap), «Утро» → 4/4, the emerald
  «Отмечено» label rendered in place of the checkbox, the other
  (evening) group's checkbox untouched. Server DB immediately after:
  exactly 3 med rows for 2026-12-17, all `created_at == updated_at`
  (one row per med, never re-updated → no duplicate mechanism fired).
  Stock net-unchanged (28.5 / 18.75 / 23). App logcat around the tap:
  clean.

## Notable findings

- The incident had happened TWICE (Dec 16 09:39 MSK and Dec 17 11:11
  MSK) — the Dec-16 duplicates were found during server-data
  reconstruction and cleaned in the same pass.
- Stock self-compensated through the race: tap-2's `consumeStock` ran
  against the pull-reset local rows (which lacked tap-1's un-pushed
  stock decrements), so the final server stock equals "one dose per
  med per day" — no stock restore was needed beyond the +1-day
  pre-bump for the re-mark test.
- mobile-mcp's element list returns only viewport-visible elements —
  the "missing sections" scare during verification was the scroll
  position, not the app.

## Gate

`pnpm --filter mentat-mobile typecheck` exit 0; `npx eslint` on the
changed files exit 0 (`npx expo lint` remains blocked by an env
Node-version complaint — v22.12.0 < 22.13.0 — stage-0012/0018
precedent: `npx eslint` directly). apps/next + @mentat/db: no changes
this stage. No commit/push (per AGENTS.md — only on the user's explicit
command).
