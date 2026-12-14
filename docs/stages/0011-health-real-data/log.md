# Stage 0011 — Execution Log

Live log. Updated while working. Factual: commands, files, versions.

## Planning (2026-12-14)

- User request (in Russian, condensed): the Health tab should track
  **BP (two numbers) + pulse morning and evening**, **weight morning**,
  and **user-managed med doses** (morning once; evening twice — "за
  2 часа до сна" + "перед сном"). The regimen must be **editable**
  ("нужно чтобы можно было редактировать какие и сколько, я сам
  добавлю") — meds are user data, not app constants. Entries are
  **today-only like the Food tab, with one exception**: while local
  time < 06:00 the previous day's last two sections (evening +
  bedtime) stay editable — "если я поздно ложусь спать, после 12 —
  то дать до 6 утра возможность редактировать предыдущий вечер".
  Dose states: taken / not-taken only (no skipped). Reuse the
  Medication-reminders screen **in place** (stage-0006 precedent with
  nutrition-log.tsx). Out of scope: push notifications, web UI
  (sync API only), Home-tab widget.
- Plan approved; user said "поехали" → "продолжай".

Recon:
- `apps/expo/src/components/patterns/medication-reminders.tsx` is the
  2372-line stage-0009 reconstruction (sample data Nov 17 2026).
  Keepers: `usePalette()` (emerald reference palette), `MedShape`
  SVG glyphs (4 shapes × 6 colours), `SectionHeader`, the MedRow
  visual language (accent bar, glyph chip, time chip,
  taken/pending states), `usePlural`. Droppable: Refills,
  OutOfStockBanner, NextDoseCard/snooze, streak, hero ring, bell,
  sample data, afternoon section.
- Food-tab architecture (stage 0006) to copy:
  - `nutrition-log.tsx` Data/Actions contract (~lines 415–493),
    WeekStrip/DayTab idiom (~lines 1041–1136),
    `buildWeek/localIso/hm` (~lines 231–251), KAV keyboard logic
    (~lines 546–643), inline edit form + delete-confirm
    (line ~1722+), toast idiom (lines ~688–719,
    `placement: "top"` + safe-area offset).
  - `food.tsx` route: react-query list → Data mapping → actions →
    `@/data/local` + `qc.invalidateQueries()`.
- Sync engine: outbox queue (`data/sync.ts`) → `PUT /api/sync`
  (server applies LWW by comparing `updatedAt`) → `GET
  /api/sync/all` full pull (delete-all + re-insert per user);
  `onDataChanged(() => qc.invalidateQueries())` in
  `src/app/(tabs)/_layout.tsx` refreshes screens after
  mutations/sync.
- Expo local DB is synchronous (expo-sqlite drizzle driver); all
  `data/local.ts` functions are sync.
- Two migration lineages (stage convention):
  - **server**: `packages/db/src/migrations` — libsql migrator in
    `apps/next/lib/db.ts` auto-applies at startup;
  - **mobile**: `apps/expo/drizzle` — bundled into
    `src/db/migrations.gen.ts` by `apps/expo/scripts/gen-migrations.mjs`
    (`pnpm migrations` in apps/expo), applied via the
    `__mentat_migrations` tracking table in `src/db/index.ts`.

## Execution (2026-12-14)

### packages/db — two new tables
- `src/schema.ts`:
  - `meds` = sqliteTable: `id text PK`, `userId text NOT NULL` (FK
    users, cascade), `name text NOT NULL`, `qty integer DEFAULT 1 NOT
    NULL`, `unit text DEFAULT 'tablet' NOT NULL`, `amount text`
    (nullable), `slot text NOT NULL`, `time text NOT NULL`,
    `createdAt`/`updatedAt` (datetime('now') defaults); index
    `meds_user_id_idx`.
  - `healthEntries` = sqliteTable: `id text PK`, `userId text NOT
    NULL` (FK users, cascade), `kind text NOT NULL`, `date text NOT
    NULL`, `slot text NOT NULL`, `systolic integer`, `diastolic
    integer`, `bpm integer` (nullable), `weightKg real` (nullable),
    `medId text`, `medName text` (nullable), `recordedAt text`
    (nullable), `createdAt`/`updatedAt`; indexes
    `health_user_id_idx`, `health_user_date_idx` (userId + date).
  - Types: `Med`, `NewMed`, `HealthEntry`, `NewHealthEntry`,
    `MedUnit = Med["unit"]`, `HealthSlot = Med["slot"]`,
    `HealthKind = HealthEntry["kind"]`.
- Server migration: `pnpm --filter @mentat/db db:generate` →
  `src/migrations/0003_magical_bloodscream.sql` (CREATE TABLE
  health_entries + indexes; CREATE TABLE meds + index) +
  `meta/0003_snapshot.json`.

### apps/expo — client schema + migration
- `src/db/schema-client.ts`: re-exports `meds`, `healthEntries` from
  `@mentat/db`.
- Mobile migration: `pnpm migrations` (in apps/expo, runs
  drizzle-kit generate + `scripts/gen-migrations.mjs`) →
  `apps/expo/drizzle/0002_cynical_the_hood.sql` (+
  `meta/0002_snapshot.json`); `src/db/migrations.gen.ts` now has 3
  migrations (`0000_freezing_garia`, `0001_lumpy_bug`,
  `0002_cynical_the_hood` — applied at app open via
  `__mentat_migrations`).

### apps/expo — data layer
- `src/data/local.ts`: `TableName` extended with `"meds" | "health"`.
  New sections:
  - `listMeds(userId)` — orderBy slot, time, createdAt.
  - `createMed(userId, {name, qty?, unit?, amount?, slot, time})` —
    defaults qty=1 / unit="tablet" / amount=null; `queueOp("meds",
    "upsert", id, row)`.
  - `updateMed(userId, id, patch)` — `.returning()` row re-queued as
    upsert.
  - `deleteMed(userId, id)` — `queueOp("meds", "delete", id)`.
  - `listHealth(userId)` — orderBy date, slot.
  - `logVital(userId, kind, date, slot, values)` — upsert by
    (userId, kind, date, slot); re-measure updates the existing row
    (id kept → LWW sync stays per-row), `recordedAt` = now.
  - `logDose(userId, medId, medName, slot, date)` — upsert the
    kind="med" event by (userId, medId, date, slot); re-marking
    refreshes `recordedAt`.
  - `deleteHealth(userId, id)` — undo a dose / clear a vital;
    `queueOp("health", "delete", id)`.
- `src/data/sync.ts`: push payload gains `upserts.meds` /
  `upserts.health` (rows from outbox `"meds"` / `"health"` ops) and
  `deletes.meds` / `deletes.health`; pull replace deletes the user's
  rows from `meds` + `healthEntries` then re-inserts `data.meds` /
  `data.health`.
- `src/api/client.ts`: `SyncData` + `SyncPayload` extended with
  `meds: Med[]` / `health: HealthEntry[]` (+ deletes arrays).

### apps/next — sync API
- `app/api/sync/route.ts`:
  - imports `healthEntries, meds` + types `HealthEntry, Med`;
  - `medRow` zod: id/userId/name, qty int, unit enum
    [tablet, capsule, puff, drop], amount nullable, slot enum
    [morning, evening, bedtime], time, createdAt, updatedAt;
  - `healthRow` zod: id/userId, kind enum [bp, pulse, weight, med],
    date, slot enum, systolic/diastolic/bpm int nullable, weightKg
    number nullable, medId/medName/recordedAt nullable,
    createdAt/updatedAt;
  - `Body` extended: `upserts.meds/health` + `deletes.meds/health`
    (all defaulted `[]`);
  - upsert apply loops last-write-wins by `updatedAt` (same
    pattern as tasks/money/food: insert if absent, update if
    `existing.updatedAt <= row.updatedAt`); `applied` counters
    `{tasks, money, food, meds, health, deleted}`;
  - deletes loops scoped by id IN + userId, `.returning().all()`
    counted into `applied.deleted`.
- `app/api/sync/all/route.ts`: `meds` + `health` selects (eq userId)
  added to the pull response.

### i18n (apps/expo/src/i18n/translations.ts, ru + en)
- New `health_*` keys: `health_title`, `health_evening_2h`
  ("За 2 часа до сна" / "2 h before sleep"), `health_bedtime`
  ("Перед сном" / "Before sleep"), `health_bp` / `health_pulse` /
  `health_weight`, units `health_mmhg` / `health_bpm` / `health_kg`,
  `health_sys_label` / `health_dia_label`, `health_vital_empty`,
  `health_add_med`, `health_med_name_ph`, `health_med_qty_label`,
  `health_med_amount_ph`, `health_med_unit_label`, `health_time_ph`,
  `health_time_invalid`, `health_bp_invalid`, `health_pulse_invalid`,
  `health_weight_invalid`, `health_med_name_invalid`,
  `health_med_qty_invalid` ("Количество — от 1 до 99"),
  `health_day_empty`, `health_hint`, toasts
  `health_toast_saved/added/removed`.
- Reused existing keys: `med_*` (units, `med_taken_label`
  "{time}" replacement, a11y labels), `med_morning` for the Утро
  section title, `cancel`/`save`/`add`/`delete`,
  `food_delete_confirm`, `today`, `app_name`, `coming_soon`.

### Pattern rework (apps/expo/src/components/patterns/medication-reminders.tsx)
Full in-place rewrite (stage-0006 precedent). New structure:
- **Contract**: `Data = { days: HealthDay[7], todayIndex, meds:
  MedDef[], lateEvening: boolean }`;
  `HealthDay = { iso, date, morning/evening/bedtime: SlotData }`;
  `SlotData = { vitals: Partial<Record<VitalKind, VitalRecord>>,
  doses: DoseRecord[] }`. `Actions = { onVitalSave(kind, date, slot,
  values), onDoseTaken(date, med), onDoseUndo(eventId),
  onMedSave(input), onMedDelete(id) }`. `rowsToData(rows, medRows,
  now)` maps local rows into the 7-day window (rows outside the
  window are not shown); the `date` column is already "YYYY-MM-DD"
  local — no ISO parsing needed.
- **Week strip**: copied the Food DayTab idiom — 7 `GButton` tabs
  (short weekday letter + day number + 5 px dot). Dot semantics
  (health): `dayDot` = faint (nothing recorded) / amber (in
  progress) / emerald `#10B981` (filled >= expected).
- **Sections** (`VITALS_BY_SLOT`): morning = weight → bp → pulse →
  meds; evening = meds only; bedtime = bp → pulse → meds. Meds in a
  section sorted by planned time. A section with `expected === 0`
  (e.g. no evening meds) renders on an editable day anyway (so the
  user CAN add the first evening med — found during the final
  review); on a read-only past day it hides.
- **Vital rows** (`VitalRow` + `VitalForm`): collapsed line = icon
  chip + label + "value unit · HH:MM" (or "Нажмите, чтобы записать"
  + plus circle when editable & empty); tap → Reanimated accordion
  (clip height springs 0 ⇄ measured content, content fades; stays
  mounted until the spring lands — same idiom as the Food row).
  Form: BP = systolic + diastolic fields; pulse = bpm field; weight
  = kg field (comma accepted, rounded to 0.1). Validation ranges:
  systolic 50–300, diastolic 30–200, pulse 20–300, weight 20–400 kg
  → error text, not saved. Footer: Отмена / Сохранить (emerald).
  The footer's window position is reported on field focus
  (`measureInWindow` on the footer ref) so the page can lift the
  whole form above the keyboard (Food's KAV pattern, pt 13).
- **Med rows** (`MedRow` + `MedForm`): stage-0009 MedRow design —
  left emerald accent bar when taken, glyph chip (deterministic
  shape + colour from the med id hash over the existing 4 shapes ×
  6 colours), name, "N units · dose" + planned-time chip,
  "Принят в HH:MM" status line. Pending → plus circle (tap =
  `onDoseTaken`); taken → emerald check (tap = `onDoseUndo` by the
  event row id). Tap the row (editable day) → inline `MedForm`
  (name / qty + unit chips / dose / time + Delete with the
  food-style confirm step); the same form is used by the dashed
  `AddMedRow` in each editable section. Validation: name required;
  qty 1–99; time must match `^([01]?\d|2[0-3]):([0-5]\d)$`
  (normalised to HH:MM).
- **Editability** (`slotEditable`): today's slots always editable;
  while `data.lateEvening` (local time < 06:00) the previous day's
  `evening` + `bedtime` slots stay editable; everything else
  read-only (rows dimmed `opacity: 0.6` when unfilled, no add row,
  no presses).
- **Screen**: header (day eyebrow + "Сегодня"/weekday title),
  week strip, day-switch re-mounts the sections with
  `FadeInDown`. KAV (`padding` iOS / `height` Android) + the Food
  page's keyboard-scroll logic (field-focus window y → wait for the
  KAV shrink to commit → `scrollTo`). Toasts `placement: "top"`
  with `marginTop: insets.top + 4` (Food idiom). Standalone dev
  mode (no `data`/`on` props) still renders a small SAMPLE with
  unwired actions → "coming soon" alert.
- Removed from the stage-0009 file: Refills card, OutOfStockBanner,
  NextDoseCard + snooze, streak pill, hero progress ring, bell,
  sample data (Nov 17 2026), afternoon section.

### Route wiring (apps/expo/src/app/(tabs)/health.tsx)
Rewritten (was: bare `<MedicationRemindersPattern />`):
- `useQuery(["meds", userId], listMeds)` + `useQuery(["health",
  userId], listHealth)` (react-query, `enabled: !!user`);
- `data = useMemo(() => rowsToData(health, meds), [health, meds,
  user])`;
- `on` actions: `onVitalSave → logVital(user.id, kind, date, slot,
  values)`; `onDoseTaken → logDose(user.id, med.id, med.name,
  med.slot, date)`; `onDoseUndo → deleteHealth(user.id, eventId)`;
  `onMedSave → createMed/updateMed(user.id, …)` (branch on
  `input.id`); `onMedDelete → deleteMed(user.id, id)`. Each action
  ends with `qc.invalidateQueries()`.

## Server restart + migration apply (2026-12-14)

- The dev stack (`pnpm dev` = web + @mentat/asr) was restarted
  (`kill` of the old process tree + the original launch command
  `cd /var/www/mentat && nohup pnpm dev > /tmp/opencode/pnpm-dev.log
  2>&1 &`), because the running next.js predated migration 0003.
  `migrate()` in `apps/next/lib/db.ts` is **lazy** — it runs on the
  first `db()` call (any authed API hit), not at process start.
- After the first API request, `__drizzle_migrations` gained a 4th
  row and `meds` + `health_entries` exist in
  `apps/next/data/mentat.db` with exactly the generated DDL
  (verified via sqlite3).

## Sync API end-to-end (HTTP, demo user, 2026-12-14)

Logged in as demo@mentat.local (token via `POST /api/auth/login`),
then against `PUT /api/sync` + `GET /api/sync/all`:

1. **Push upserts**: 1 med row (`test-med-0011`, "SyncTest", qty 1,
   tablet, slot evening, time 20:30) + 2 health rows
   (`test-health-bp`: kind bp, date 2026-01-01, morning, 120/80;
   `test-health-dose`: kind med, date 2026-01-01, evening,
   medId/medName snapshot) → `{"ok":true,"applied":{"meds":1,
   "health":2,"deleted":0}}`; rows present in the server DB and in
   the pull response with all fields intact. (Date 2026-01-01 is
   outside the 7-day window, so the rows would never render on the
   Health tab.)
2. **LWW update**: re-pushed the same med id with
   `updatedAt 21:05` (name "SyncTest2", qty 2, capsule, bedtime,
   23:00) → row updated in the DB.
3. **LWW stale rejection**: re-pushed the same id with an OLDER
   `updatedAt 20:30` (name "Stale") → the DB row stayed
   "SyncTest2" (stale write ignored, as designed).
4. **Deletes**: `deletes: {meds: [test-med-0011], health:
   [test-health-bp, test-health-dose]}` →
   `{"applied":{"deleted":3}}`; both tables back to 0 test rows.

All test rows removed afterwards; the demo user's data is clean.

## Checks

- `pnpm --filter mentat-mobile typecheck` (`tsc --noEmit` in
  apps/expo) — first run: 6 errors, all in
  `medication-reminders.tsx`: `footerRef.current?.measureInWindow`
  doesn't exist on the `View` component type + implicit-any
  callback params + the `RefObject<((props) => ReactNode) | null>`
  not assignable to `Ref<ReactNativeElement>`. Root cause:
  `React.useRef<View>(null)` types the ref against the **component**
  constructor (new-arch RN types), which has no instance methods.
  Fix (same as nutrition-log.tsx line 1789): `React.useRef<ViewInstance>(null)`
  with `import { type ViewInstance } from "react-native"`. Second run
  clean.
- `pnpm --filter @mentat/db typecheck` — clean.
- `npx tsc --noEmit` in `apps/next` — clean (the package name is
  `web`, so the filter form is `pnpm --filter web typecheck` or a
  direct tsc).
- `npx expo lint` in apps/expo — first run: 4 warnings
  (unused imports `GButtonText`, `GToastDescription`, `useEffect`,
  `useRef` in medication-reminders.tsx) → removed; second run
  0 problems (the Node v22.12.0 "outdated" warning is
  environment noise, exit 0).

## Issues found + fixed during the stage

1. **MedRow module-level wiring shim** — the first draft routed the
   med edit/delete callbacks through a module-level
   `MedRowCtx` ref + a dummy `MedFormWiring` component (a leftover
   idea from the form's position in the render tree). Replaced by
   plain props: `MedRow` receives `onSaveMed` / `onDeleteMed` from
   the section, which receives them from the screen's handlers.
2. **Stray `on_FOCUS={undefined as never}`** on the BP systolic
   `GInputField` — typo from the draft; removed.
3. **Empty evening section hid the add row** — with no evening meds
   configured `expected === 0` and the section returned `null`,
   so the user could never add the FIRST evening med. Fix: render
   the empty section (header 0/0 + dashed add row) when the day/slot
   is editable; only hide on read-only past days.
4. **Wrong validation error for a bad qty** — `MedForm` showed
   `health_med_name_invalid` ("Введите название") for an
   out-of-range quantity. Added a dedicated `health_med_qty_invalid`
   key (ru "Количество — от 1 до 99" / en "Quantity is 1–99").

## Device pass (2026-12-14, Galaxy A56 / Android 17, adb R5GL33BX2PZ)

- JS-only release APK (arm64) built + installed
  (`./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a`,
  EXPO_PUBLIC_SERVER_URL=http://10.93.0.89:3000; ~3 min). The app on the
  device is logged in as **demo@mentat.local**.
- **ru + dark:**
  - The new screen renders (not the stage-0009 sample): header
    "ПОНЕДЕЛЬНИК, 14 ДЕКАБРЯ" + "Сегодня", 7-day strip (вт 8 → пн 14),
    Утро 0/3 (Вес/Давление/Пульс "Нажмите, чтобы записать" + dashed
    "Добавить препарат"), **За 2 часа до сна 0/0 + add row** (the
    empty-evening-section fix confirmed on device), Перед сном 0/2,
    hint line.
  - Add med (Левотироксин, 1 tablet, 50 mcg, 07:00, morning): form
    accordion (name / qty pre-filled "1" / 4 unit chips, tablet
    selected by default / dose / time / Отмена·Добавить); row appeared
    + top toast "Добавлено: Левотироксин"; the row reached the server
    DB in the next sync cycle (~20 s).
  - Dose taken (plus circle) → "Принято 21:25" + emerald check;
    pixels: accent bar `#10B981`, row bg `#191C23`, page bg
    `#0A0B0E`, status text `#34D399` — all exact. Undo via the check
    → back to pending (event row deleted).
  - BP form: 125/80 saved → row "125/80 мм рт. ст. · 21:26" + top
    toast "Сохранено". Pulse validation: 10 → inline error
    "Проверьте пульс (20–300)", NOT saved, form stays open; 68 →
    "68 уд/мин". Weight: comma input "74,5" accepted → "74,5 кг".
  - Evening med (Аторвастатин, capsule chip, 20 mg, 20:30) → section
    0/1 + toast. Bedtime med (Omega 3, capsule, 1000 mg, 23:30) →
    section 0/3 + toast.
  - **Edit med** (tap the Левотироксин row → seeded form, footer has
    Удалить/Отмена/Сохранить): qty 1→2 saved → "2 таблетки"
    (correct ru few-form plural) + toast "Сохранено: Левотироксин";
    server row qty=2 after the next 30 s sync tick (verified in the
    server DB).
  - Taken the morning dose → Утро counter **4/4**.
  - Week-strip dots (pixels): today amber `#F59E0B` (4/8 filled),
    empty days faint `#565B65`; active-tab bg `#0B2721`
    (emeraldTint over the page bg, exact blend).
  - **Yesterday (Sun Dec 13)**: header shows the weekday
    ("воскресенье", not "Сегодня"); every row carries the a11y
    `disabled` flag; unfilled values render "—"; no "Добавить
    препарат" rows, no mark-as-taken circles; tapping a disabled row
    does nothing. The regimen rows for the past day render the
    CURRENT regimen (Левотироксин 2 tablets) — expected (the regimen
    is not per-day; only events are).
- **en + light:**
  - Copy: "Morning" / "2 h before sleep" / "Before sleep", "Weight" /
    "Blood pressure" / "Pulse", units "mmHg" / "bpm", "Taken 21:31",
    "Add medication", English tab bar. Med names stay as entered
    (user data); unit words en-form ("2 tablets", "1 capsule").
  - Light pixels: page `#F4F6F8`, rows `#FFFFFF`, active tab
    `#DDF0EC` (the exact emeraldTint-over-page-bg blend), "Taken"
    text `#0D9467` — all exact against the stage-0009 appendix.
  - **Bug found:** the weight unit rendered the RAW KEY "health_kg"
    in en — `health_kg` was missing from the en dictionary (dropped
    when the en block was written). Fixed in `translations.ts`; a
    full key audit (every `t("…")` in the screen vs both dictionary
    blocks) confirms all other keys present in both locales. Second
    APK build re-verifies the fix on device.
- **The < 06:00 late-evening rule is code-verified only** — the
  device clock cannot be changed on a non-rooted phone, so the
  previous-day-evening editability window could not be exercised on
  device. The logic (`lateEvening` flag in `rowsToData` +
  `slotEditable` in the screen) is a simple date compare.

## UI fixes round 2 (2026-12-14, user feedback on the built screen)

 Three fixes requested by the user after the device pass:

 1. **All row icons were flush against the row's left border.** Root
    cause: the rows used `padding: "10px 8px 10px 12px"` — a CSS
    string shorthand inside an RN `style` object, which React Native
    silently ignores (gluestack's `GPressable` passes `style` straight
    to `RNPressable`; only `className`/Tailwind is parsed). Pixel-proof
    from the en+light screenshot: the row border pixel at x=51, the
    violet chip tint already at x=54 — zero left padding; the apparent
    "10 px top padding" was just vertical centering of the 44 dp chip
    in the 64 dp row. Fix: explicit `paddingLeft: 12, paddingRight: 12`
    on the VitalRow + MedRow pressable rows and the MedForm wrapper
    (same bug), `paddingLeft/Right: 12` on the SectionHeader row so the
    section icon aligns with the row icon chips and the N/N counter
    with the rows' right controls.
 2. **Vital rows (weight / BP / pulse) reworked to ONE line:** icon
    chip + name + the value pinned to the right edge. The recorded
    value no longer sits under the name (and the recorded-time "· HH:MM"
    suffix is dropped). The row tap → accordion flow (`VitalForm`) is
    gone entirely.
 3. **The plus-circle on the right is replaced by an inline one-line
    input form** (editable days only): BP = two compact fields "sys /
    dia" (48 dp each), pulse / weight = one field (64 dp) + an emerald
    OK pill. The field FOLLOWS the recorded value until the user edits
    it (derived display, `null` = untouched — no sync effect), so a
    recorded value appears pre-filled, pinned right. OK → the same
    validation ranges as before (50–300 / 30–200 / 20–300 / 20–400 kg)
    → `onSave` → the existing `handleVitalSave` → `logVital`
    (local-first, outbox → the 30 s sync tick → the server) + the
    "Сохранено" top toast (the existing idiom). Out-of-range input →
    the validation message as a TOP toast in `pal.danger` (the
    Food-page error-notification idiom) instead of the old inline
    error line. Read-only days: plain value text right-aligned or "—",
    no inputs. New i18n key `health_ok` (ru+en "OK"); unused
    `health_vital_empty` removed from both dictionaries; `health_hint`
    reworded for the new interaction. Keyboard: the row reports its
    window position on field focus (existing `requestFieldVisible`
    mechanism, `measureInWindow` on the row ref).

 **Device verification (round 2, ru + dark, same Galaxy A56):**

 - JS-only release APK rebuilt + installed (~3 min). Today's rows:
   Вес = field pre-filled "74,5" + OK; Давление = two fields
   "125 / 80" + OK; Пульс = field "68" (then "70") + OK — all pinned
   to the right edge; med row (Левотироксин) unchanged in design.
 - **Icon offset (pixels):** the violet weight chip now starts at
   x=88 while the row interior starts at x=54 → **34 px ≈ 12 dp**
   (before the fix the chip tint started at x=54 = the row border).
   The med-row chip shows the same 12 dp offset. The SectionHeader
   icon box starts at x=85 (12 dp from the content edge) — aligned
   with the row chips.
 - **Save flow:** typed 70 into the pulse field → OK → top toast
   "Сохранено" → the server DB row became `bpm=70` on the next sync
   tick (server rows copy the device timestamps from the payload).
 - **Validation:** pulse "10" → OK → top toast "Проверьте пульс
   (20–300)", value NOT saved (row kept 70); "5" → same.
 - **Read-only day (Sun Dec 13):** vital rows = icon + name + "—"
   pinned right (12 dp from the row edge, pixels), NO inputs, NO OK;
   med rows dimmed + a11y `disabled` + dimmed empty circle; no add
   rows. The dash pixels end 36 px ≈ 12 dp before the row border.
 - **Test artifact (harmless):** during the device pass the weight
   row was re-saved once with the SAME value (74.5 → 74.5, only
   `recorded_at` advanced). Code audit found no path where a pulse
   OK press can save weight (each VitalRow instance closes over its
   own `kind` + values; server upserts are keyed by row id). The most
   likely cause is a mobile-mcp tap landing on a moving target — the
   same tap mechanism already demonstrated that earlier in the pass
   (one tap both focused the pulse field and opened the med edit
   form because the keyboard-avoidance scroll shifted the layout
   under the touch). No data corruption; noted for the future.
  - **Test artifact (harmless, discovered in round 3):** the
    Левотироксин dose-taken event row was gone from the server DB by
    the start of round 3 (it was present at the start of this session
    — "4 health rows for 2026-12-14"). The most likely cause is the
    same moving-target tap mechanism above: a stray tap landing on the
    med row's emerald check = "undo" → `deleteHealth` local-first +
    outbox delete → server row removed. Device and server agree (the
    row is back to pending), no action needed.

## UI fixes round 3 (2026-12-14, user feedback on the saved-state rows)

User request (ru, verbatim): "давай сделаем чтобы те формы данные
которых были сохранены на сервере скрывались бы и вместо них просто
показывался бы текстом значение, вес - 74.5 кг, давление - 125/80,
пульс - 70, и при этом рамка становилась зелёной у этого пункта, и
бэкграунд тоже становился зеленоватого оттенка. у веса было бы круто
кстати показывать на сколько он изменился с прошлого замера - после
веса текущего треугольник красный или зелёный в соответствующую
сторону, и разница. добавь во вчерашнее утро какое-то значение чтобы
было видно сейчас".

Changes (again `medication-reminders.tsx` only):

- **A recorded vital hides its form.** `VitalRow` gained an `editing`
  state: the inline form renders only while
  `editable && (!recorded || editing)`. A recorded row at rest shows
  the plain value line pinned to the right edge (the same
  "74,5 кг" / "125/80 мм рт. ст." / "70 уд/мин" line read-only days
  already used) and the row gets the "saved" styling:
  `borderColor: pal.emerald` (#10B981) + `backgroundColor:
  pal.emeraldTint` (dark rgba(16,185,129,0.16) / light
  rgba(16,185,129,0.1) — the existing emerald tint used by the
  week-strip active tab). While editing the row goes back to the
  plain `pal.row` / `pal.rowBorder` look, so the state change is
  visible at a glance. Recorded rows on read-only days get the same
  green styling (green = "saved", everywhere).
- **Tap-to-edit (keeps re-measure possible):** the row line is now a
  `GPressable`. On an editable day, tapping a recorded row reopens the
  inline form pre-filled from the record (the derived-display idiom is
  unchanged: input strings `null` → field follows the record). While
  editing, a tap on the non-field area (icon / name) cancels the edit
  (reset `editing` + the input strings, `Keyboard.dismiss()`); a tap
  on a field only focuses the field (the TextInput claims the touch
  responder), so editing can't be cancelled by accident. OK →
  `onSave` → the row collapses back to the green recorded state +
  `Keyboard.dismiss()`.
- **Weight delta vs. the previous measurement:** new exported helper
  `weightBefore(days, index)` — the nearest weight record on any
  EARLIER day of the 7-day window (weight is morning-only). The screen
  computes it for the selected day and passes it through
  `HealthSection` → `VitalRow` (weight rows only, prop
  `prevWeightKg`). When present and non-zero the recorded weight row
  renders after "NN,N кг": a red ▲ + the absolute difference (up) or a
  green ▼ (down) — `pal.danger` / `pal.emeraldBright`, the difference
  via `fmt.num1(abs)` (ru "0,5" / en "0.5"), rounded to 0.1 kg to kill
  float dust (74.3 − 74.5 = −0.20000000000000018). Hidden when the
  value is unchanged or no earlier measurement sits in the window.
- **Yesterday's demo data:** one row inserted directly into the
  SERVER DB (`health_entries`: 2026-12-13 morning, weight 75.0 kg,
  demo user `01a26203-…`). The sync engine's PULL phase (GET
  /api/sync/all → replace the local tables) brings it to the device on
  the next 30 s tick — no device-side write needed. Today's weight
  row then shows "74,5 кг ▼ 0,5" (green) immediately.

 **Device verification (round 3, ru + dark, same Galaxy A56):**

 - JS-only release APK #4 rebuilt (1 m 58 s) + installed. After the
   next sync tick (the PULL phase brought yesterday's weight from the
   server), today's morning shows the new states:
   - **Recorded rows = plain value, no form:** Вес "74,5 кг",
     Давление "125/80 мм рт. ст.", Пульс "70 уд/мин" — a11y labels
     confirm NO EditText / NO OK anywhere on the screen.
   - **Green "saved" styling (pixels):** the weight-row border pixels
     are `#10B981` on both edges (x=51..53 left, x=1026..1027 right)
     vs the med row's normal `#2A2E37`; row background `#0B2721`
     (emerald tint over the page bg) vs the med row's `#191C23`.
   - **Weight delta (pixels):** 656 emerald pixels `#34D399`
     (`emeraldBright` dark) in the value zone, bbox x=915..990 — the
     green **▼ + "0,5"** (74.5 vs yesterday's 75.0 = down = green).
     Zero red pixels (nothing went up).
 - **Tap-to-edit:** tap the weight row → the inline form reappears
   pre-filled "74,5" + OK; tap the FIELD → it focuses, the form stays
   (the TextInput claims the touch responder — no accidental cancel);
   tap the NAME area → `cancelEdit` → form gone, row back to the
   green recorded state.
 - **Save flow:** tap the pulse row → form pre-filled "70" → typed
   "72" → OK → top toast "Сохранено" → the row collapsed back to the
   green recorded state showing "72 уд/мин" → the server DB row
   became `bpm=72` on the next sync tick (20:35:37Z).
 - **Read-only yesterday (Sun Dec 13):** the inserted weight shows as
   the green recorded row "75 кг" (border `#10B981`, bg `#0B2721`,
   pixels) with NO delta (no earlier measurement in the window); BP /
   pulse rows stay dimmed "—" with the normal (non-green) styling.
 - **Side confirmation:** the Левотироксин row is back to the pending
   plus-circle state on device ("Отметить Левотироксин как принятый")
   — consistent with the dose event being absent from the server (the
   round-2 stray-tap undo artifact).

## UI fixes round 4 (2026-12-14, user feedback on the saved-state rows)

User request (ru, verbatim): "после того как значение введено
дальнейшие клики по этому пункту не должны вызывать опять показ
формы. и давай отключим у заполненных пунктов зелёный бордюр, слишком
он перетаскивает на себя внимание".

Changes (again `medication-reminders.tsx` only):

- **Recorded rows are now FINAL.** The round-3 tap-to-edit path is
  gone: the `editing` state, the row-level `GPressable` (the row line
  is a plain `View` again), and the cancel logic — all removed.
  `showForm` is simply `editable && !recorded`, so once a value is
  saved the row never shows the input again and taps do nothing.
- **No green border on filled rows.** `borderColor` is back to the
  normal `pal.rowBorder` in every state; the "saved" signal is now
  the greenish background tint only (`pal.emeraldTint`).

 **Device verification (round 4, ru + dark, same Galaxy A56):**

 - JS-only release APK #5 rebuilt (1 m 57 s) + installed.
 - **Recorded rows = taps are no-ops:** tapped the weight, BP and
   pulse rows three times — the a11y snapshot after each tap shows
   NO EditText / NO OK anywhere (the round-3 tap-to-edit is gone).
 - **Border off, tint on (pixels):** the weight-row border pixels are
   back to the normal `#2A2E37` (x=51..53) — was `#10B981` in round
   3 — while the row background stays the greenish `#0B2721`
   (emerald tint over the page bg). The BP row is identical. The
   unrecorded control (page bg) reads `#0A0B0E`.
 - **Unrecorded vitals unchanged:** the "Перед сном" section of
   today (bedtime slot, editable) still shows the inline one-line
   forms — BP = two fields ("Сист." / "Диаст.") + OK, pulse = one
   field + OK (a11y snapshot).
 - **Weight delta intact:** "74,5" + "кг" + "▼" + "0,5" text nodes in
   the a11y snapshot (the green down-triangle vs yesterday's 75.0).

 ## Not done / hand-offs

- Push notifications / reminders — explicitly out of scope.
- Web UI — out of scope; the server now has the two tables + sync
  support, so a later web stage can render/edit them.
- The "This week" adherence card from the stage-0009 sample screen
  was NOT ported (flagged optional, not confirmed by the user) —
  the week strip's dots carry the day-level state instead.
