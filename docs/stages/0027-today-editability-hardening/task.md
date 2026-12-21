# Stage 0027: Today-editability hardening (JS engine clock-drift incident, 2026-12-21)

**Status:** in progress
**Started:** 2026-12-21

## 1. Goal

Make the Health tab's page the UI labels «Сегодня» impossible to render
read-only when the long-lived JS engine's local-date interpretation drifts
from the system clock overnight (the 2026-12-21 incident: after the Dec
20→21 midnight rollover the «Сегодня» page showed the new date but its
forms stayed inactive, while the same page in a fresh process was fully
active). Plus the latent `useToday()` bug found during the investigation:
the midnight timer never re-arms after firing.

## 2. Scope

- In:
  - `apps/expo/src/components/patterns/medication-reminders.tsx`:
    `slotEditable` becomes a UNION — a day is editable if it is the
    wall-clock today OR the window's last day (the page labeled
    «Сегодня»). Normal operation unchanged (the stage-0018 anchor clamp
    keeps the two days equal on a healthy engine).
  - `apps/expo/src/lib/use-today.ts`: the one-shot midnight timer is
    re-armed after it fires (`onMidnight = sync + schedule`).
  - Stage docs (this folder) with the full forensic record; index row in
    `docs/README.md`.
  - `docs/OPS.md`: provenance convention — record git HEAD + APK SHA-256
    + JS bundle SHA-256 in every stage log at build/install time.
  - Release APK (JS-only, arm64-v8a) rebuilt + installed on the Galaxy
    A56 + device verification.
- Out (explicitly NOT doing in this stage):
  - Food tab changes (its editability is already index-based — that is
    why it never broke).
  - Any data repair (the user's two Dec-21-12:10 MSK marks of Dec-20
    evening/bedtime meds match their intent — catching up yesterday's
    missed doses — no repair needed).
  - Chasing the Hermes-internal mechanism of the drift (engine internals
    are not reproducible from this repo; the app-side fix removes the
    user-visible failure regardless).
  - Any `git commit` / `git push` (repo rule: only on the user's
    explicit command).

## 3. Plan

1. Implement the union editability in `medication-reminders.tsx`
   (`d.iso === todayIso || d.iso === windowTodayIso`).
2. Implement the midnight-timer re-arm in `use-today.ts`.
3. Stage gate: `pnpm --filter mentat-mobile typecheck` + `npx eslint` on
   the changed files.
4. Build the release APK (arm64-v8a, both EXPO_PUBLIC_* env vars), record
   provenance (git HEAD, APK sha256, bundle sha256).
5. `adb install -r` on the Galaxy A56 (serial R5GL33BX2PZ), launch,
   device-verify: «Сегодня» (Dec 21) page ACTIVE (vital inputs + OK +
   med checkboxes), Dec-20 page read-only (no unrecorded editable slots
   after 06:00 local), window [15..21], title/label correct.
6. Write `log.md` (forensics + execution) + `summary.md`; set the
   `docs/README.md` index row to done.

## 4. Acceptance criteria

- [ ] `slotEditable` treats the window's last day as editable in addition
      to the wall-clock today; normal-day behavior unchanged.
- [ ] `useToday()` re-arms its midnight timer after it fires.
- [ ] typecheck + eslint exit 0 on the changed files.
- [ ] New release APK built, provenance recorded, installed on the
      Galaxy A56.
- [ ] Device-verified: «Сегодня» page forms active, past-day pages
      read-only, no regressions on the Dec-20 recorded page.
- [ ] Stage docs + index row written.
