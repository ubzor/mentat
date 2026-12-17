# Stage 0018 — Summary

**Status:** done (2026-12-17)

## What shipped

The Health and Food tabs' viewed day now follows the new "today" at
midnight, instead of silently landing on a read-only past day.

Root cause: in `HealthLogPattern` and `NutritionLogPattern` the selected
day is an INDEX (0–6) into the sliding 7-day window, not a date. Stage
0012's `useToday()` flips the window at midnight (`[d−6…d]` →
`[d−5…d+1]`), so every index re-points at a different calendar day: a
user viewing yesterday (index 5) wakes up on the old today — now
read-only — while the strip already shows the new today (production
report: "calendar slid to today, but the entries are inactive as if
yesterday's"). Stage-0012 verification missed it because its live-flip
test started from the last chip ("today"), which always follows.

Fix (both patterns):

1. **Flip-reset.** The window's last-day iso (`days[todayIndex].iso`)
   changes ONLY on the rollover → watch it (ref + effect) and, on
   change, snap `selected` to `todayIndex` (Health also clears
   `expandedId` — no open med-edit form carried into the new day). The
   page jumps to the new "Сегодня" with ACTIVE forms; the
   previously-viewed day stays one tap left in the strip. Same-day query
   refetches keep the iso → sync cycles never move the user's selection.
2. **Anchor clamp** (hardening) in both `rowsToData()`: the window anchor
   can never be OLDER than the real local day
   (`max(hookValue, localMidnight(new Date()))`). If BOTH of
   `useToday()`'s flip paths are lost (Android froze the process
   overnight and the foreground event never fired), a stale anchor would
   pin the window to yesterday forever and the "Сегодня" page would
   refuse every entry; the clamp self-heals the window on any re-render
   (and the flip-reset fires in the same pass, since the last-day iso
   changes exactly when the clamp slides the window).

`use-today.ts` is UNCHANGED in production — the stage-0012 two-path flip
(timing + `AppState → active`) stays as-is; the hardening lives at the
data-mapping boundary. No new dependencies.

## Verification (Galaxy A56, device R5GL33BX2PZ)

- Test APK (fix + the stage-0012 seam: hook boots from yesterday, flip
  15 s after mount, sync() production code), built + installed:
  - the anchor clamp SELF-HEALS on the very first render — with the hook
    seeded on yesterday the window still opens at [real-today−6 …
    real-today] with an editable "Сегодня" (a fully stale hook state
    cannot pin the window to yesterday);
  - the 15 s flip fired on all mounted hook instances (Home/Health/Food)
    without a crash (app logcat clean) and without a UI jump (once
    clamped the hook flip is a data no-op);
  - selection stability: chip "15" (Dec 15) selection survived the same-
    day hook flip / data re-map AND a background→foreground cycle —
    same-day re-maps never move the selection;
  - Food tab clamped correctly ("Сегодня" = the real today, 0 ккал);
    the Dec-15 past-day page renders its real recorded data read-only.
- Seams fully reverted before the final build (`use-today.ts`
  byte-identical to HEAD; TEST/REVERT marker grep clean).
- Final production APK (fix only): fresh launch shows today's "Сегодня"
  with the saved rows; background→foreground cycle crash-free.

## Side work (same session, user request)

The user's morning vitals for 2026-12-17 were recorded through the app
UI on the device (local DB + outbox → server, each save toast-
acknowledged) and verified in the server DB (`health_entries`,
date = 2026-12-17, slot = morning): weight 89.2 kg (▼0.6 vs Dec 16's
89.8), BP 126/79 мм рт. ст., pulse 64 уд/мин.

## Notable finding (documented, not shipped-code related)

While unblocking the device for the vitals entry, the installed
intermediate stage-0017 build (Dec 16 18:47, bundle hash == the server's
last build; process alive since Dec 16 20:17 MSK) displayed a state that
is logically UNREACHABLE in both HEAD and stage-0011 code with a correct
clock: the Dec-17 "Сегодня" page (chip 17 selected, window [11…17])
fully read-only, persisting across fresh re-renders triggered by chip
taps. `dumpsys time_detector` history proves the system clock was
accurate all night (only two sub-second NTP/NITZ adjustments; NITZ
suggestions received continuously through the night — no midnight jump).
Conclusion: the APK's JS differed from HEAD (unrecorded working-tree WIP
at the time of that intermediate build, or a JS runtime anomaly in the
long-lived process). A fresh force-stop + launch immediately showed the
correct editable "Сегодня" — the anomaly is a process-state artifact,
not reproducible in any build of known provenance.

## Gate

`pnpm --filter mentat-mobile typecheck` exit 0; `npx eslint` on the
changed files exit 0 (`npx expo lint` blocked by an env Node-version
complaint, stage-0012 precedent); apps/next `tsc --noEmit` +
`@mentat/db` typecheck exit 0 (packages unchanged). No commit/push (per
AGENTS.md — only on the user's explicit command).
