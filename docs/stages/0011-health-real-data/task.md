# Stage 0011: Health tab on real data — vitals + user-managed medication doses (mobile)

**Status:** done (2026-12-14)
**Started:** 2026-12-14

## 1. Goal

Turn the mobile **Health** ("Здоровье") tab from the stage-0009
sample-data Medication-reminders pattern into a working feature on
**real data**: track blood pressure (systolic + diastolic) and pulse
morning and before sleep, weight in the morning, and user-managed
medication doses (morning / 2 h before sleep / before sleep) — with a
7-day history strip like the Food tab. The medication regimen is
**user data** ("нужно чтобы можно было редактировать какие и сколько,
я сам добавлю"): the user adds/edits/deletes meds, each with
name, quantity + unit, optional dose, slot and planned time.

## 2. Scope

- In:
  - **Data model** (shared `@mentat/db`):
    - `meds` — regimen rows: `name`, `qty` (int, default 1),
      `unit` (enum tablet|capsule|puff|drop), `amount` (nullable text,
      e.g. "50 mg"), `slot` (enum morning|evening|bedtime),
      `time` ("HH:MM"), `createdAt`/`updatedAt`.
    - `health_entries` — one row per (kind, date, slot) for vitals
      and per (medId, date, slot) for "dose taken" events:
      `kind` (enum bp|pulse|weight|med), `date` ("YYYY-MM-DD" local
      day), `slot` (same 3-value enum), `systolic`/`diastolic`/`bpm`
      (int, nullable), `weightKg` (real, nullable), `medId` +
      `medName` (snapshot, nullable), `recordedAt` (ISO),
      `createdAt`/`updatedAt`.
    - Migrations in BOTH lineages: server (`packages/db/src/migrations`,
      auto-applied at next startup) and mobile (`apps/expo/drizzle` →
      `src/db/migrations.gen.ts`).
  - **Mobile data layer** (`apps/expo/src/data/local.ts`, sync-first
    offline tables): `listMeds/createMed/updateMed/deleteMed`
    (outbox table `"meds"`) and `listHealth/logVital/logDose/
    deleteHealth` (outbox table `"health"`). `logVital` upserts by
    (kind, date, slot) — re-measuring updates the existing row, id
    kept (last-write-wins sync stays per-row); `logDose` upserts by
    (medId, date, slot); `deleteHealth` = undo a dose.
  - **Sync engine**: `meds` + `health` arrays added to the push
    payload and to the pull-replace (delete-all + re-insert per user,
    same convention as tasks/money/food) in
    `apps/expo/src/data/sync.ts` + `apps/expo/src/api/client.ts`.
  - **Server sync API** (`apps/next/app/api/sync/route.ts`):
    `medRow`/`healthRow` zod schemas mirroring the columns;
    `upserts.meds`/`upserts.health` applied last-write-wins by
    `updatedAt` (same LWW pattern as the other tables);
    `deletes.meds`/`deletes.health` by id + userId; `applied` counters.
    `apps/next/app/api/sync/all/route.ts`: `meds` + `health` selects
    added to the pull response.
  - **Pattern rework IN PLACE** (stage-0006 precedent with
    `nutrition-log.tsx`):
    `apps/expo/src/components/patterns/medication-reminders.tsx`:
    - **7-day week strip** (Food's DayTab idiom): six previous days +
      today (last), tap to switch; day dots — faint = nothing
      recorded, emerald-ish/partial = in progress, emerald bright =
      everything expected filled.
    - **Three daily sections** in the user's routine order:
      - **Утро** (morning) — measurements first (вес → давление →
        пульс), then meds;
      - **За 2 часа до сна** (evening) — meds only;
      - **Перед сном** (bedtime) — давление, пульс, then meds.
    - **Vital rows** (BP = 2 numbers, pulse = 1, weight = 1) as ONE
      line: icon chip + name + the value pinned to the right edge.
      An UNRECORDED vital on an editable day shows the inline
      one-line input (BP: "systolic / diastolic" fields; pulse /
      weight: one field) + OK button — type → OK → local-first save +
      top toast; out-of-range input → the validation message as a top
      toast (error, not saved): systolic 50–300, diastolic 30–200,
      pulse 20–300, weight 20–400 kg. A RECORDED vital shows the
      plain value instead — the form is gone for good (a tap does
      nothing, the value is final) on the greenish "saved" background
      tint. Weight shows the delta vs. the previous measurement (red
      ▲ up / green ▼ down + the difference). (Round-2 user feedback:
      the original tap-to-open accordion + plus-circle was replaced by
      this inline form, and the rows got a real 12 dp icon offset —
      the stage-0011 `padding: "10px 8px 10px 12px"` CSS shorthand was
      silently ignored by RN, so the icons rendered flush against the
      row border. Round-3 user feedback: hide the form once the value
      is saved (plain text + greenish row), and add the weight delta.
      Round-4 user feedback: recorded rows are FINAL — no tap-to-edit;
      the green BORDER dropped (too attention-drawing), the tinted
      background stays.)
    - **Med rows** keep the stage-0009 MedRow design (glyph chip with
      deterministic shape + colour from the med id over the existing
      4 shapes × 6 colours, name, "N units · dose", planned-time chip,
      pending plus-circle → emerald check with "Принят в HH:MM");
      only two dose states — **taken / not-taken** (no "skipped").
    - **User-managed regimen**: each editable section has a dashed
      "Добавить препарат" row; tapping a med row opens its edit form
      (name / qty / unit chips / dose / time + Delete with the
      confirmation step); regimen changes apply to **today only**
      (entries for past days stay as recorded).
    - **Editability rule** (user's exact wording: "только сегодня, как
      в еде, исключение — разрешить вечер предыдущего дня заполнять из
      раннего утра сегодня — например, если я поздно ложусь спать,
      после 12 — то дать до 6 утра возможность редактировать
      предыдущий вечер"): today fully editable; while the local time
      < 06:00 the **previous day's** evening + bedtime sections stay
      editable (a late night belongs to the previous day); everything
      else read-only (unfilled items dimmed, no add row).
    - Toasts at the top (Food convention).
    - Kept from the stage-0009 reconstruction: the emerald reference
      palette (`usePalette()`), the med-shape SVG glyphs, the
      SectionHeader, the MedRow visual language, the `usePlural`
      idiom. Dropped: Refills card, out-of-stock banner, next-dose
      countdown card / snooze, streak, hero progress ring, bell,
      sample data (Nov 17 2026), afternoon section.
  - **Route wiring** (`apps/expo/src/app/(tabs)/health.tsx`):
    react-query `["meds", userId]` + `["health", userId]` →
    `rowsToData(rows, meds, now)` → the pattern's `Data`; actions →
    `@/data/local` + `qc.invalidateQueries()` (same structure as
    `food.tsx`). Server-pull refresh is covered by the global
    `onDataChanged → invalidateQueries()` in `(tabs)/_layout.tsx`.
  - **i18n** (`apps/expo/src/i18n/translations.ts`, ru + en): new
    `health_*` keys (section titles, vital labels/units, form
    labels/placeholders, validation errors, regimen form keys,
    toasts); existing `med_*` keys reused where the copy matches
    (unit words, "Принят в …", a11y labels). Med names/units stay in
    the en form (stage-4/5 convention).
  - **Checks**: `pnpm --filter mentat-mobile typecheck` +
    `npx expo lint` (and the web + `@mentat/db` typechecks).
- Out (explicitly NOT doing in this stage):
  - **Push notifications / reminders** for doses.
  - **Web UI** — the web client stays untouched; only the sync API
    grows (so the tables exist server-side for pull/push).
  - **Home-tab widget** with health/meds status.
  - A third dose state ("skipped") — by design only
    taken / not-taken.
  - Editing entries for days other than today (and the
    < 06:00 previous-evening exception).

## 3. Plan

1. Stage docs from `_template`, register in `docs/README.md`.
2. Shared schema (`meds` + `health_entries`) + types; generate the
   server migration (`pnpm --filter @mentat/db db:generate`) and the
   mobile migration (`pnpm migrations` in apps/expo).
3. Mobile data layer (`local.ts` meds/health helpers + outbox),
   `sync.ts` push/pull, `api/client.ts` types.
4. Server sync routes: zod rows + upsert/delete loops + pull selects.
5. i18n `health_*` keys (ru + en).
6. Rework `medication-reminders.tsx` in place (Data/Actions contract,
   week strip, 3 sections, vital + med rows with inline forms,
   regimen management, late-evening rule, toasts).
7. Rewire `health.tsx` (queries → `rowsToData` → actions → local.ts
   + invalidate).
8. Typecheck (expo, web, @mentat/db) + `npx expo lint`; fix.
9. `log.md` + `summary.md`; index status → `done`; commit + push.

## 4. Acceptance criteria

- [x] Health tab renders the user's real regimen + entries (empty
      state for a fresh account = 3 sections with only the add-med
      rows + the vital rows in "tap to log" state). (Device-passed
      2026-12-14, ru + en × dark + light.)
- [x] 7-day strip: six previous days + today (last); switching days
      loads that day's records; dots reflect filled/expected.
      (Device: вт 8 → пн 14, today selected last; dots amber = in
      progress `#F59E0B` / faint = empty `#565B65`; active-tab bg
      exact blend `#0B2721` dark / `#DDF0EC` light — pixel-sampled.)
- [x] Vital rows (final round-4 design): ONE line = icon chip + name
      + the value pinned to the right edge. UNRECORDED vital on an
      editable day = inline one-line input (BP = 2 fields, pulse /
      weight = 1) + OK — type → OK → local-first save → top toast
      "Сохранено"; out-of-range values → the validation message as a
      top toast, NOT saved. Once saved the form is GONE: the plain
      value shows as text on the greenish "saved" background tint
      (no green border — dropped in round 4, too attention-drawing),
      and taps do nothing (the value is final). Weight shows the
      delta vs. the previous measurement (red ▲ up / green ▼ down +
      the difference). (Device round 2: pulse 70 → OK → "Сохранено"
      toast → server row bpm=70 on the next sync tick; pulse
      "10"/"5" → "Проверьте пульс (20–300)" top toast, NOT saved;
      icon chips pixel-verified at 12 dp from the row edge. Device
      round 3: today's rows show "74,5 кг ▼ 0,5" / "125/80 мм рт.
      ст." / "70 уд/мин" as value lines, no inputs; yesterday
      (read-only) shows the inserted "75,0 кг" + the rest "—".
      Device round 4: recorded rows = normal border + greenish bg,
      taps are no-ops; unrecorded rows (bedtime BP / pulse) still
      show the inline form.)
- [x] Med rows: pending → tap the plus circle marks the dose taken
      ("Принят в HH:MM", emerald check); tap the check undoes it
      (row deleted, back to pending). Only these two states.
      (Device: "Принято 21:25" → undo → pending → re-taken
      "Принято 21:31"; taken-state pixels exact: accent bar
      `#10B981`, status text `#34D399` dark / `#0D9467` light.)
- [x] Regimen management: add a med to any editable section (dashed
      row → form: name / qty / unit / dose / time); edit an existing
      med (tap the row); delete a med (confirmation step); changes
      affect today's rendering; out-of-range qty (0, > 99, non-number)
      and bad time (not HH:MM) are rejected with the error text.
      (Device: add morning/evening/bedtime meds + toasts; edit qty
      1→2 → "2 таблетки" + "Сохранено: …"; the edit form footer
      carries the food-style two-tap Delete-confirm.)
- [x] Editability: today fully editable; before 06:00 local time the
      previous day's "За 2 часа до сна" + "Перед сном" sections stay
      editable; any older slot is read-only (dimmed, no add row).
      (Device: yesterday's rows carry the a11y `disabled` flag,
      unfilled values "—", no add rows, taps are no-ops. The
      < 06:00 window is code-verified only — the device clock cannot
      be changed on a non-rooted phone.)
- [x] Validation ranges enforced: systolic 50–300, diastolic 30–200,
      pulse 20–300, weight 20–400 kg.
- [x] Sync: meds + health rows survive a push → server → pull
      round-trip (outbox → `/api/sync` LWW by `updatedAt` →
      `/api/sync/all` replace); server tables `meds` +
      `health_entries` exist after a next.js restart. (HTTP E2E as
      the demo user: push 1 med + 2 health rows → pull intact; LWW
      newer-wins / stale-rejected; deletes removed 3 rows. Plus the
      full device flow: add/edit meds + logged vitals + the dose
      event all landed in the server DB within one 30 s sync tick.)
- [x] `pnpm --filter mentat-mobile typecheck`, `npx expo lint`
      (apps/expo), `tsc --noEmit` (apps/next), `pnpm --filter
      @mentat/db typecheck` — all clean.
- [x] JS-only release APK (arm64) installs on the Galaxy A56; device
      pass as above; settings restored to ru + dark afterwards. One
      on-device bug found + fixed (missing en `health_kg` key
      rendered the raw key) and re-verified on the second build.
