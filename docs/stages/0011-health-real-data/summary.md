# Stage 0011 — Final Report

**Completed:** 2026-12-14

## 1. What was done

The mobile **Health** ("Здоровье") tab was reworked from the
stage-0009 sample-data Medication-reminders pattern into a working
feature on **real data**: the user's blood pressure (systolic +
diastolic) + pulse (morning and before sleep), morning weight, and a
**user-managed** medication regimen with dose tracking
(morning / 2 h before sleep / before sleep) — with a Food-style
7-day history strip. The stage-0006 pattern-rework-in-place
precedent (`nutrition-log.tsx`) was followed for the screen and the
route wiring.

**Data model (shared `@mentat/db`):**

- `meds` — regimen rows: `name`, `qty` (int, default 1), `unit`
  (tablet | capsule | puff | drop), `amount` (nullable text, e.g.
  "50 mg"), `slot` (morning | evening | bedtime), `time`
  ("HH:MM"), timestamps. Index on `userId`.
- `health_entries` — one row per (kind, date, slot): vitals
  (`kind` bp | pulse | weight with `systolic`/`diastolic` int,
  `bpm` int, `weightKg` real) and "dose taken" events (`kind` med
  with `medId` + `medName` snapshot). `date` is the local day
  "YYYY-MM-DD", `recordedAt` the ISO moment, timestamps for LWW
  sync. Indexes on `userId` and (userId, date).
- Migrations in both lineages: server
  `packages/db/src/migrations/0003_magical_bloodscream.sql`
  (auto-applied at next.js startup) and mobile
  `apps/expo/drizzle/0002_cynical_the_hood.sql` →
  `src/db/migrations.gen.ts` (3 migrations now, applied at app open
  via `__mentat_migrations`).

**Mobile data layer** (`apps/expo/src/data/local.ts`):
`listMeds/createMed/updateMed/deleteMed` (outbox table `"meds"`)
and `listHealth/logVital/logDose/deleteHealth` (outbox table
`"health"`). `logVital` upserts by (kind, date, slot) — re-measuring
updates the existing row (id kept, so the last-write-wins sync stays
per-row); `logDose` upserts the event by (medId, date, slot);
`deleteHealth` = undo a dose / clear a vital. `sync.ts` push
payload + pull-replace and `api/client.ts` types extended with
`meds`/`health`.

**Server sync API** (`apps/next/app/api/sync/route.ts` +
`all/route.ts`): `medRow`/`healthRow` zod schemas mirroring the
columns; upserts applied last-write-wins by `updatedAt`; deletes by
id + userId; `applied` counters extended; the pull response now
returns `meds` + `health` rows.

**Pattern rework in place**
(`apps/expo/src/components/patterns/medication-reminders.tsx`):
- **7-day week strip** (the Food DayTab idiom): six previous days +
  today last; dots — faint = nothing recorded, amber = in progress,
  emerald = everything expected filled.
- **Three sections in the user's routine order**: Утро = вес →
  давление → пульс → meds; За 2 часа до сна = meds; Перед сном =
  давление → пульс → meds (meds sorted by planned time). An
  editable empty section still renders (with its dashed add row) so
  the first evening med can be added.
- **Vital rows**: collapsed line = value + unit + recorded time
  ("128/82 мм рт. ст. · 07:10") or "Нажмите, чтобы записать" +
  plus circle; tap → Reanimated accordion inline form (BP:
  systolic + diastolic; pulse / weight: one field), validation
  ranges systolic 50–300 / diastolic 30–200 / pulse 20–300 /
  weight 20–400 kg (error text, not saved). The footer's window
  position is reported on field focus so the page lifts the whole
  form above the keyboard (Food's KAV idiom).
- **Med rows** keep the stage-0009 design (emerald accent bar when
  taken, glyph chip with a deterministic shape + colour from the
  med id over the existing 4 shapes × 6 colours, name, "N units ·
  dose", planned-time chip): pending → plus circle marks the dose
  taken ("Принят в HH:MM" + emerald check); taken → tap the check
  undoes it (the event row is deleted). **Only two dose states** —
  no "skipped".
- **User-managed regimen**: dashed "Добавить препарат" row in every
  editable section; tapping a med row opens the edit form (name /
  qty / unit chips / dose / time + Delete with the confirm step).
  Validation: name required, qty 1–99, time `HH:MM` (24 h,
  normalised). Regimen edits affect the rendered day; dose history
  keeps the `medName` snapshot.
- **"Late evening" rule** (user requirement): today fully
  editable; while local time < 06:00 the previous day's
  evening + bedtime sections stay editable (a late night belongs to
  the previous day); everything else read-only (unfilled rows
  dimmed, no add row).
- Toasts at the top (Food convention); day switch replays the
  section entrance (FadeInDown).
- Kept from stage 0009: the reference emerald palette
  (`usePalette()`), the med-shape SVG glyphs, SectionHeader,
  MedRow visual language, `usePlural`. Dropped: Refills card,
  out-of-stock banner, next-dose countdown/snooze, streak, hero
  progress ring, bell, the Nov 17 2026 sample data, afternoon
  section.

**Route wiring** (`apps/expo/src/app/(tabs)/health.tsx`):
react-query `["meds", userId]` + `["health", userId]` →
`rowsToData(rows, meds)` → the pattern's `Data`; actions →
`logVital/logDose/deleteHealth/createMed/updateMed/deleteMed` +
`qc.invalidateQueries()` (same structure as `food.tsx`);
server-pull refresh via the global `onDataChanged →
invalidateQueries()` in `(tabs)/_layout.tsx`.

**i18n** (`translations.ts`, ru + en): ~28 new `health_*` keys
(section titles, vital labels/units, form labels/placeholders,
validation errors, toasts); existing `med_*` keys reused where the
copy matches. Med names/units stay in the en form (stage-4/5
convention).

**Docs**: `docs/stages/0011-health-real-data/{task,log,summary}.md`
+ the `docs/README.md` index row.

## 2. Verification

- `pnpm --filter mentat-mobile typecheck` (`tsc --noEmit`,
  apps/expo) — clean (after the `ViewInstance` ref-type fix, see
  gotchas; re-run clean after the en key fix).
- `pnpm --filter @mentat/db typecheck` — clean.
- `npx tsc --noEmit` (apps/next) — clean.
- `npx expo lint` (apps/expo) — 0 problems (4 unused-import
  warnings fixed on the first pass).
- Migrations generated in both lineages (server 0003 /
  mobile 0002) and verified by reading the SQL (identical DDL:
  health_entries + 2 indexes, meds + 1 index).
- **Server restart + migration apply:** the dev stack was
  restarted; `meds` + `health_entries` now exist in
  `apps/next/data/mentat.db` with exactly the generated DDL
  (`migrate()` in `lib/db.ts` is lazy — it runs on the first API
  hit, not at process start).
- **Sync API end-to-end (HTTP, demo user):** push 1 med + 2 health
  rows → `applied {meds:1, health:2}`; pull returns them intact;
  LWW verified both ways (newer `updatedAt` wins, older write
  ignored); deletes removed all 3 test rows. Test data removed
  afterwards.
- **Device pass 2026-12-14 on the Galaxy A56** (ru + en ×
  dark + light — full matrix, see `log.md` "Device pass"):
  - **ru + dark:** the empty-state screen (3 sections, add-med
    rows, "tap to log" vital rows); add-med to all three sections
    (top toasts); dose take ("Принято HH:MM" + emerald check) and
    undo; BP 125/80 + pulse 68 + weight 74,5 logged (value + unit
    + recorded time in the collapsed line); pulse out-of-range (10)
    → error "Проверьте пульс (20–300)", not saved; med edit
    (qty 1→2 → "2 таблетки"); Утро counter 0/3 → 3/4 → 4/4;
    week-strip dots pixel-sampled (today amber `#F59E0B` in
    progress, empty days faint `#565B65`, active-tab bg `#0B2721`
    = exact emeraldTint blend); yesterday = read-only (a11y
    `disabled` rows, "—" unfilled values, no add rows, no-ops).
    Taken-state pixels exact: accent bar `#10B981`, row `#191C23`,
    page `#0A0B0E`, status text `#34D399`.
  - **en + light:** copy verified verbatim ("Morning" / "2 h
    before sleep" / "Before sleep", "mmHg" / "bpm" / "kg",
    "Taken HH:MM", "Add medication"); med names stay as entered
    (user data), unit words en-form ("2 tablets", "1 capsule");
    light palette pixel-exact (page `#F4F6F8`, rows `#FFFFFF`,
    active tab `#DDF0EC`, "Taken" text `#0D9467`).
  - **One bug found on device + fixed:** the weight unit rendered
    the raw key `health_kg` in en — the key was missing from the en
    dictionary block. Fixed in `translations.ts`; a full audit of
    every `t("…")` in the screen against both dictionaries confirms
    all other keys present. Re-verified on the second APK build
    ("Weight: 74.5 kg").
  - **Settings restored** to the user's original state (Язык =
    Русский, Тема = Тёмная) afterwards.
  - The < 06:00 previous-evening editability window is
    **code-verified only** (a non-rooted device clock cannot be
    changed to test it).
- Server DB after the device pass (demo user): 3 regimen rows
  (Левотироксин morning qty 2, Аторвастатин evening, Omega 3
  bedtime) + 4 health rows for 2026-12-14 (bp 125/80 morning,
  pulse 68 morning, weight 74.5 morning, med-dose event morning
  with the medName snapshot) — all synced within one 30 s tick.

### Round 2 (UI fixes on user feedback, 2026-12-14)

- `pnpm --filter mentat-mobile typecheck` + `npx expo lint` — clean
  after the round-2 changes (one `ViewStyle` → `TextStyle` fix for
  the inline-input style; one react-hooks warning resolved by making
  the input display DERIVED instead of a sync effect).
- Device pass (second JS-only APK): the icon 12 dp offset
  pixel-verified (chip x=88 vs row interior x=54; before the fix the
  chip touched the border at x=54); inline inputs + OK on all three
  vital rows; pulse 70 → OK → "Сохранено" top toast → server row
  `bpm=70` on the next sync tick; pulse "10"/"5" → "Проверьте пульс
  (20–300)" top toast, NOT saved; read-only yesterday = no inputs,
  "—" pinned right, med rows dimmed + `disabled`. One harmless test
  artifact (a same-value weight re-save from a tap on a moving
  target) is documented in `log.md`.

### Round 3 (recorded rows hide the form + weight delta, 2026-12-14)

- `pnpm --filter mentat-mobile typecheck` + `npx expo lint` — clean.
- Recorded vital rows now show the plain value (form hidden) with the
  green "saved" styling (emerald border + `emeraldTint` background);
  tapping the row reopens the inline form pre-filled (a tap on the
  non-field area cancels the edit); OK saves + collapses back to the
  green state. Weight additionally shows the delta vs. the previous
  measurement (new `weightBefore(days, index)` helper over the 7-day
  window) — red ▲ up / green ▼ down + the difference, hidden when
  unchanged or no earlier measurement in the window. Yesterday's
  morning weight (75.0 kg) was inserted into the SERVER DB directly;
  the sync PULL phase (GET /api/sync/all → replace the local tables)
  brings it to the device on the next 30 s tick. Device pass results
  in `log.md`.
- Side note: the Левотироксин dose-taken event was found missing from
  the server DB at the start of round 3 (stray-tap "undo" artifact
  from the round-2 pass — device and server agree, the dose is back
  to pending).

### Round 4 (recorded rows final, no green border, 2026-12-14)

- User feedback: after a value is entered, further taps on the row
  must NOT show the form again, and the green border on filled rows
  is dropped (too attention-drawing) — the greenish background tint
  stays as the "saved" signal.
- Code: the round-3 `editing` state + row `GPressable` + cancel logic
  removed (`showForm = editable && !recorded`; the row line is a
  plain `View` again); `borderColor` is always `pal.rowBorder`.
  `pnpm --filter mentat-mobile typecheck` + `npx expo lint` — clean.
  Device pass results in `log.md`.

## 3. Gotchas worth remembering

- **`useRef<View>(null)` has no instance methods under the
  new-arch RN types.** `View` resolves to the component
  constructor, so `.measureInWindow(...)` on the ref is a type
  error (and the callback params fall into implicit-any). The
  working idiom (nutrition-log.tsx line 1789) is
  `React.useRef<ViewInstance>(null)` + `type ViewInstance` from
  `react-native`.
- **`apps/next` is named `web` in package.json** — pnpm filters by
  package name, so `pnpm --filter mentat-web typecheck` fails
  ("No projects matched"); use `pnpm --filter web typecheck` or a
  direct `npx tsc --noEmit`.
- **An empty-but-editable section must not hide its add row.**
  The first draft skipped any section with `expected === 0`
  (vitals + meds), which made the "За 2 часа до сна" section
  unrenderable — and thus the first evening med un-addable — until
  the user had an evening med. Rule: hide only on read-only days.
- **The dose event snapshots `medName`** so a deleted or renamed
  regimen row doesn't turn past-day dose rows into
  "unknown medication" (the med row itself disappears from the
  rendering, but the event row's name stays readable in raw data
  / future exports).
- **Two drizzle migration lineages with different numbering**
  (server `0003_magical_bloodscream` vs mobile
  `0002_cynical_the_hood`) is expected — the lineages have
  diverged in tag names since stage 0006; the DDL is identical and
  each lineage applies only its own files.

- **An i18n key missing from ONE locale renders the raw key on
  device** — `health_kg` was dropped from the en block when the
  keys were written, so the weight unit showed "health_kg" in
  English while ru worked fine (`t()` falls back to the key string).
  Both-theme/both-locale device passes catch exactly this; a cheap
  guard is a script that diffs the key sets of the two blocks
  (this stage did a manual audit of every `t("…")` used by the
  screen against both blocks).
- **The < 06:00 late-evening rule can't be device-tested on a
  non-rooted phone** — `adb shell date` needs root. Verified by
  code reading (`lateEvening = now.getHours() < 6` in `rowsToData`
  + `slotEditable` in the screen); a future emulator-based pass
  could change the clock to exercise it.
- **mobile-mcp element refs go stale between snapshots.** A tap by
  `ref` from an older snapshot resolved to the wrong element once
  (landed on the Food tab instead of the Health add-med row).
  Lesson: after any layout-changing action (accordion expand,
  keyboard open, scroll settle) re-snapshot and prefer explicit
  x/y coordinates computed from the FRESH snapshot.
- **`mobile_fill_text` on Cyrillic text appended a stray "м" once**
  (IME artifact) — re-snapshot the field after filling Cyrillic
  text and replace again if mangled.
- **RN silently ignores CSS string shorthands in `style` objects.**
  `style={{ padding: "10px 8px 10px 12px" }}` on a gluestack
  `GPressable` (whose `style` prop passes straight to `RNPressable`)
  produced ZERO padding — the string shorthand is a CSS concept, not
  an RN one, and RN drops unknown-typed values without a warning
  (only `className`/Tailwind gets parsed). The stage-0011 Health
  rows shipped with their icons flush against the row border for
  exactly this reason; fixed with explicit `paddingLeft` /
  `paddingRight`. Use Tailwind classes (`px-3`) or explicit RN
  props — never a multi-value string in a `style` object.

## 4. Hand-offs

- **Push notifications / dose reminders**: explicitly out of
  scope here; the `meds.time` + `slot` data is exactly what such
  a feature would schedule against.
- **Web UI**: the server now has `meds` + `health_entries`
  (synced both ways); a web stage can render/edit them without
  schema changes.
- **Home-tab widget** (e.g. "BP logged today, 2/3 doses"): out of
  scope; the queries already exist (`listHealth` filtered by
  local date) — a small component is all that's needed.
- **The "This week" adherence card** from the stage-0009 sample
  screen was not ported (optional, unconfirmed) — re-add it later
  from `dayExpected/dayFilled`, which already compute per-day
  progress.
- **Device data note:** the device pass left REAL demo-user data
  on the Health tab (Левотироксин/Аторвастатин/Omega 3 regimen +
  today's vitals + one taken dose) in both the local and server
  DBs. It doubles as the screen's first real content; wipe it via
  the med forms' Delete + a future "clear day" affordance (or
  directly in the DB) if undesired.
