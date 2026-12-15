# Stage 0013: Health tab — grouped pill-taking per time window, dose icons, page edit mode

**Status:** done (2026-12-15)
**Started:** 2026-12-15

## 1. Goal

Rework the mobile Health tab's medication UI around the user's real
routine: all meds of one daily time window (morning / 2 h before sleep /
before sleep) live in ONE card with ONE background and ONE checkbox
("took the whole window's pills"), doses are shown as pill icons
(multiple icons for multiple units, half / quarter icons for fractions)
instead of the "N tablets" text, planned-time chips are dropped (the
section already says when), and the regimen-management controls
("Добавить препарат" rows + tap-a-med-to-edit) move behind an explicit
page-level **edit mode** so the default screen is a clean daily log.

## 2. Scope

- In:
  - **Fractional dose quantities** (`meds.qty` integer → real in the
    shared `@mentat/db` schema): 0.25 / 0.5 / 0.75 express
    quarter / half / three-quarter units. Data-preserving migrations in
    BOTH lineages (server `packages/db/src/migrations`, mobile
    `apps/expo/drizzle` → `src/db/migrations.gen.ts`) — drizzle-kit's
    diff for a SQLite column-type change must be inspected first
    (a generated drop+add would reset existing `qty` values, e.g. the
    demo user's "Левотироксин" qty=2). Server zod row schema
    (`apps/next/app/api/sync/route.ts` `medRow.qty`) accepts non-int
    numbers. Form validation: qty in (0, 99], in 0.25 steps (the icon
    decomposition only knows whole / half / quarter).
  - **Page edit mode** (screen-local state, not persisted): a header
    button top-right of the day title ("Редактировать" ↔ "Готово").
    Default (view) mode: no "Добавить препарат" rows anywhere, tapping
    a med does nothing. Edit mode: dashed add-med rows appear in every
    date-editable section (today + the < 06:00 previous-evening
    exception, unchanged), and tapping a med row opens its edit form
    (accordion inside the group card, below the rows).
  - **Med grouping per slot**: one card per slot holding all of the
    slot's med rows. Card states: pending = `pal.row` background;
    fully taken = `pal.emeraldTint` background — the exact same
    highlight as a recorded vital row (round-4 convention: tint only,
    no green border). The group's "taken" state = every med of the
    slot has a dose event for the day (per-med events are kept in the
    DB for history / dots / counters — `dayFilled` / `dayExpected` /
    week-strip dots are unchanged). The single checkbox on the right
    (where the per-med plus-circle used to be): not taken →
    `logDose` upsert for EVERY med of the slot; fully taken →
    `deleteHealth` for every dose event of the slot. Read-only (past)
    day: unfilled group dimmed (opacity 0.6), checkbox inactive.
    Partial legacy states (some meds already taken per-med from
    stage-0011 data) render as "not taken"; checking the box tops up
    the missing events.
  - **Dose icons instead of "N capsules" text**: new SVG glyphs built
    on the existing med shapes (capsule / tablet / inhaler / bottle,
    deterministic shape + colour per med id kept): whole = the current
    full glyph; half = left half filled, remainder outline-only;
    quarter = filled quarter (tablet = 90° pie slice, capsule = left
    quarter of the length; other shapes = left width-fraction). Row
    layout: [dose icons, gap 6] [name 16/700 (+ optional amount
    "50 mg" as a muted second line)]. No "N таблетки" text, no
    planned-time chip ("the section says when to take them").
  - **Checkbox instead of the plus-circle**: pending = grey rounded
    square outline; taken = emerald `#10B981` fill + white check;
    44×44 touch target, same right-edge position as the old plus.
  - **Vital inline inputs**: placeholders removed (weight "74,5",
    BP "120"/"80", pulse "72") — the fields are empty until typed.
  - **Med edit form**: qty input accepts decimals (decimal-pad, ru
    comma), 0.25-step validation, new error copy; the time input is
    DROPPED (internally a per-slot default is assigned on creation —
    morning 08:00 / evening 21:00 / bedtime 23:00 — only to keep the
    `time` NOT NULL column populated and rows ordered; edits keep the
    existing value).
  - **Metrics aligned with the vital rows** ("приведи отступы и размер
    иконки в соответствие с показателями"): 12 dp row padding, 44 dp
    icon zone (36×20 glyph, the stage-0009/0011 med-glyph size),
    12 dp gaps, 16 px / 700 names.
  - **i18n** (ru + en): `health_edit` / `health_done`, new
    `health_med_qty_invalid` copy (0.25–99, 0.25 step), updated
    `health_hint` (circle → checkbox wording), a11y labels for the
    group checkbox.
  - **Sample data** (standalone dev mode): a fractional qty (1.5) so
    the half-icon renders without wiring.
  - **Checks**: `tsc --noEmit` (expo + next + @mentat/db) +
    `npx expo lint`; server migration applies on backend restart with
    the demo user's qty values intact; JS-only release APK (arm64) on
    the Galaxy A56: enter the user's real regimen (Утро: ¼ Локрен,
    ½ Золофт, 2 флуоксетин; За 2 часа до сна + Перед сном:
    ½ миртазапин), verify icons / grouping / checkbox / tint /
    sync round-trip; remove the stage-0011 test meds through the new
    edit form (which also exercises delete).
- Out (explicitly NOT doing in this stage):
  - Web UI — untouched (no meds UI there; only the sync zod row grows).
  - Reminders / notifications for doses (still "coming soon").
  - A per-med partial "taken" UI (the group checkbox is all-or-nothing;
    the DB still records per-med events).
  - Persisting the edit-mode flag / remembering it across launches.
  - Changing the `time` column semantics beyond hiding it from the UI
    (it stays NOT NULL and still orders rows within a slot).

## 3. Plan

1. Stage docs: this file + `log.md` + index row in `docs/README.md`
   (status `in progress`).
2. Shared schema: `meds.qty` `integer()` → `real()` + doc comment.
   `pnpm --filter @mentat/db db:generate` → INSPECT the generated SQL
   (data-preserving? if drizzle-kit emits a destructive drop+add,
   hand-write the migration SQL with data copy).
3. Mobile lineage: `pnpm migrations` in `apps/expo` (drizzle-kit
   against `src/db/schema-client.ts` + `scripts/gen-migrations.mjs`
   re-emits `src/db/migrations.gen.ts`) → same inspection /
   hand-write if needed.
4. Server zod: `medRow.qty` accepts positive non-int numbers ≤ 99.
5. i18n ru + en keys.
6. `medication-reminders.tsx` rework in place: `DoseGlyph` (whole /
   half / quarter of the med shapes), `MedGroup` card (rows + checkbox
   + in-card edit accordion), add-med rows gated on edit mode, header
   edit-mode toggle, MedForm without the time field + decimal qty,
   vital-input placeholders removed, time chip removed from rows,
   SAMPLE updated, file header comment updated.
7. Route (`health.tsx`): the `Actions` contract is stable (the pattern
   loops the existing per-med `onDoseTaken` / `onDoseUndo`) — verify
   only.
8. Stage gate: typecheck (expo, web, @mentat/db) + `npx expo lint`.
9. Backend restart → migration applied → verify the demo user's meds
   (qty 2/1/1 intact) + push a fractional-qty med row through
   `/api/sync` → pull back.
10. JS-only release APK (arm64-v8a), `adb install -r`, device pass on
    the Galaxy A56 via mobile-mcp + the PNG pixel sampler: enter the
    user's regimen via edit mode, verify quarter / half / double
    icons, group checkbox → emeraldTint (pixel-sampled against a
    recorded vital row), dose events in the local + server DB,
    read-only past day, no placeholders / time chips; delete the
    stage-0011 test meds through the edit form.
11. `log.md` + `summary.md`; index status → `done`. Commit / push ONLY
    on the user's explicit command.

## 4. Acceptance criteria

- [ ] Default state: no "Добавить препарат" rows on any section; med
      rows are not tappable; the screen is the daily log (vitals +
      med groups). (Device-verified.)
- [ ] Edit mode: header button toggles "Редактировать" ↔ "Готово"; in
      edit mode the add-med rows appear in the date-editable sections
      and tapping a med opens its edit form; past days stay read-only
      in both modes. (Device-verified.)
- [ ] One card per slot with all its meds; ONE checkbox on the right;
      checking it logs a dose event for every med of the slot,
      unchecking removes all of them; the card background switches to
      the recorded-vital `emeraldTint` (pixel-sampled equal to a saved
      vital row's background). (Device + server-DB verified.)
- [ ] Dose icons: qty 2 → two whole icons; qty 0.5 → one half icon
      (half filled, half outline); qty 0.25 → one quarter icon; the
      "N капсул/таблеток" text and the planned-time chip are gone.
      (Device-verified with the user's real regimen: ¼ Локрен,
      ½ Золофт, 2 флуоксетин, ½ миртазапин ×2 slots.)
- [ ] Fractional qty persists end-to-end: local DB → outbox →
      `/api/sync` push → server → pull → local (0.25 / 0.5 survive the
      round-trip; the server zod accepts them).
- [ ] The `meds.qty` migration applied on BOTH lineages without losing
      existing values (demo user's "Левотироксин" qty=2 intact after
      the server migration; the phone's local DB migrates at app
      launch).
- [ ] Vital inline inputs have no placeholders (weight / BP / pulse).
      (Device-verified.)
- [ ] Med edit form: decimal qty accepted in 0.25 steps (0,25 works,
      0,33 rejected with the new error toast), time field absent,
      add / edit / delete (two-tap confirm) all work from edit mode.
      (Device-verified.)
- [ ] Read-only day: unfilled med group dimmed, checkbox inert, no add
      rows even in edit mode. (Device-verified.)
- [ ] `tsc --noEmit` (expo + next + @mentat/db) + `npx expo lint`
      clean.
