# Stage 0018: Day-selection rollover — the viewed day follows the new "today" at midnight

**Status:** in progress
**Started:** 2026-12-17

## 1. Goal

Production report (user, ru): the app was left running overnight. In the
morning the calendar strip had slid to the new today (Dec 17) but the
Health tab's entries were read-only / "inactive as if yesterday's" — the
user could not mark anything in the forms.

Root cause: in `HealthLogPattern`
(`apps/expo/src/components/patterns/medication-reminders.tsx`) and
`NutritionLogPattern` (`apps/expo/src/components/patterns/nutrition-log.tsx`)
the selected day is an **index (0–6) into the sliding 7-day window**, not
a date. Stage 0012's `useToday()` flips the window at midnight
(`[d−6…d]` → `[d−5…d+1]`), but the index silently re-points at a
**different calendar day**: every index i now shows date (old i-date)+1.
If the user was viewing yesterday (index 5, the common "check yesterday's
entries" state) the page lands on the OLD today — now a read-only past
day — while the strip already shows the new today. The previously-viewed
day is one tap left in the strip, but the page itself is the wrong,
inactive one.

User-confirmed behaviour (question tool): on rollover the page must
**jump to "Сегодня"** (the new today, ACTIVE forms). Scope confirmed:
**Health + Food tabs + anchor hardening**.

## 2. Scope

- In:
  - `medication-reminders.tsx` (`HealthLogPattern`):
    - flip detector: watch `days[todayIndex].iso` (the window's
      last-day iso changes ONLY on the rollover) → on change snap
      `selected` to `todayIndex` + clear `expandedId` (don't carry an
      open med-edit form into the new day). Same-day query refetches
      keep the iso → sync cycles never move the user's selection.
    - anchor clamp in `rowsToData()`: the window anchor can never be
      OLDER than the real local day (`localMidnight(new Date())` vs the
      hook's value) — covers the case where BOTH of `useToday()`'s flip
      paths are lost (Android freezes the process overnight and the
      foreground event never fires); a stale anchor would pin the window
      to yesterday forever and the "Сегодня" page would refuse every
      entry. The clamp self-heals on any re-render and equals the value
      the hook converges to.
  - `nutrition-log.tsx` (`NutritionLogPattern`): the same two changes
    (detector on `data.days[data.todayIndex].iso`; clamp in its
    `rowsToData()`).
  - `use-today.ts`: NO production change — the test seam (boot from
    yesterday + flip 15 s after mount, stage-0012 technique) is applied
    only for the device-verification build and fully reverted before the
    final APK.
- Out (explicitly NOT doing in this stage):
  - Money tab (month ids, not day indices — verified unaffected), Home
    card (re-renders from the hook itself), Charts page (date axis, no
    selection).
  - Persisting the selected day across app restarts (the app opens on
    "Сегодня" today and after the fix — same behaviour).
  - The stage-0012 hook itself (its two flip paths stay as-is; the
    hardening lives at the data-mapping boundary).

## 3. Plan

1. Stage docs: this file + `log.md` + index row in `docs/README.md`.
2. Implement the flip-reset + anchor clamp in both patterns.
3. Stage gate: `pnpm --filter mentat-mobile typecheck`,
   `tsc --noEmit` (apps/next), `pnpm --filter @mentat/db typecheck`,
   ESLint on the changed files (`npx eslint` directly — `npx expo lint`
   is blocked by an env Node-version complaint, stage-0012 precedent).
4. Test APK (seam in `use-today.ts`): device-verify on the Galaxy A56 —
   seeded "yesterday" boot + 15 s flip, selection snap, selection
   stability on same-day re-maps + background→foreground.
5. Revert the seam (file must equal HEAD byte-for-byte; grep for
   TEST/REVERT markers), re-run the gate, final production APK,
   install, fresh-launch + background→foreground verification.
6. `summary.md` + index status `done`.

## 4. Acceptance criteria

- [ ] With a kept-alive app crossing (test-shifted) midnight, the Health
      page the user was viewing snaps to the new "Сегодня" (new eyebrow
      + title, strip ends at the new day, forms ACTIVE = input fields +
      OK buttons + med checkbox in the accessibility tree) — with the
      user having selected a NON-last chip before the flip.
- [ ] The Food tab snaps the same way.
- [ ] A same-day query refetch / hook re-sync does NOT move the user's
      selection (iso unchanged → no snap).
- [ ] Selection survives a background→foreground cycle.
- [ ] Anchor clamp: with the hook seeded on yesterday (stale anchor),
      the window still opens at the real local day (self-heal on first
      render).
- [ ] `pnpm --filter mentat-mobile typecheck` + ESLint clean on the
      final (seam-free) source; the temporary seam is fully reverted
      before the final build (`use-today.ts` identical to HEAD).
- [ ] Final production APK on the device: fresh launch shows today's
      "Сегодня" with saved data; background→foreground cycle
      crash-free.
