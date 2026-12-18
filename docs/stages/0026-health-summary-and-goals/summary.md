# Stage 0026 — Final Report

**Status:** done
**Completed:** 2026-12-18

## What was delivered

The user's request: replace the leftover demo "Топ товаров" section at
the bottom of the «Сводка здоровья» page with a REAL summary of the
selected period, and introduce editable target values (goal weight,
the "undesirable above" limits for BP/pulse).

1. **Real period summary** — the demo section is gone; in its place a
   "Сводка за период" card with three metric rows, recomputed on the
   7/30/90-day switch and computed from the SAME `ChartsData` the
   chart draws (zero extra queries):
   - **Вес**: the period's first → last measurement ("89,6 → 88,6")
     + the Δ badge (loss = emerald, gain = rose) + the goal line
     ("Цель: 75 кг · до цели 13,6 кг" / "Цель достигнута" /
     "Цель не задана");
   - **Давление**: period mean + peak ("ср. 125/81 · пик 133/87") vs
     the user's norm ("Норма: ≤130 / ≤85") + a «в норме» /
     «выше нормы» chip (mean strictly above either limit → rose);
   - **Пульс**: the same shape ("ср. 66 · пик 76" / "Норма: ≤80").
   A metric without measurements in the period degrades gracefully
   ("—" value, no chip; the goal/norm line stays editable).
2. **Editable targets in a new per-user `user_goals` table** — ONE
   row per user (`user_id` UNIQUE): `target_weight_kg` (NULLABLE —
   NULL = "no goal set yet"), `bp_sys_max` (default 130),
   `bp_dia_max` (default 85), `pulse_max` (default 80),
   `kcal_max` (default 2100 — seeded now for the future dynamic
   kcal-target stage; no UI reads it yet). The row is created
   LAZILY on the first saved edit (no phantom rows); until then the
   card shows the schema defaults.
3. **Inline editing** — the goal/norm line of every row is tappable →
   the row expands into a small numeric form (the «Мои продукты»
   row-expand idiom, comma-tolerant parsing): one field for
   weight/pulse, two for BP; «Сохранить»/«Отмена»; an empty weight
   field clears the goal (saves NULL). Saving is a local-first write
   (DB + outbox → server, LWW-by-updatedAt) with the «Сохранено»
   toast and an instant re-render.
4. **Two-way sync** like every other table (the stage-0021 `foods`
   precedent): outbox ops, push payload, pull-replace inside the
   sync transaction, server zod + LWW upsert + delete branch +
   `GET /api/sync/all`. Migrations in both lineages (server
   `0009_medical_eddie_brock.sql`, app `0008_typical_shiva.sql` +
   regenerated `migrations.gen.ts`).

## What was changed

- `packages/db/src/schema.ts` — `userGoals` table + `UserGoals` /
  `NewUserGoals` types.
- `packages/db/src/migrations/0009_medical_eddie_brock.sql` + meta
  (generated).
- `apps/expo/src/db/schema-client.ts` — export `userGoals` (drizzle-kit
  discovers tables by the explicit re-export list).
- `apps/expo/drizzle/0008_typical_shiva.sql` + meta +
  `apps/expo/src/db/migrations.gen.ts` (now 9 migrations).
- `apps/expo/src/data/local.ts` — `TableName += "goals"`;
  `getGoals()` / `saveGoals()` (+ `GoalsPatch` type).
- `apps/expo/src/data/sync.ts` — goals in the push payload + outbox
  routing + pull-replace.
- `apps/expo/src/api/client.ts` — `SyncData.goals` /
  `SyncPayload.upserts.goals` / `deletes.goals`.
- `apps/next/app/api/sync/route.ts` — `goalRow` zod schema, Body
  defaults, LWW upsert loop, delete branch, `applied.goals`.
- `apps/next/app/api/sync/all/route.ts` — `goals` select.
- `apps/expo/src/components/patterns/health-analytics.tsx` —
  `DEMO_PRODUCTS` / `DemoProductRow` deleted; new `GoalsRow` /
  `GoalsSaveInput` types + `Actions.onSaveGoals`; `GOALS_DEFAULTS`;
  palette emerald/rose + tints; new sub-components `StatusChip`,
  `MetricIconChip`, `GoalEditForm`, `SummaryCard`; main component
  gains the `goals` prop + `editingGoal` state + the save handler
  with the «Сохранено» toast.
- `apps/expo/src/app/(tabs)/health/charts.tsx` — the goals
  react-query read + the `onSaveGoals` wiring.
- `apps/expo/src/i18n/translations.ts` — +19 keys ru/en (summary card
  + edit forms + a11y labels); −8 dead demo keys.

## Verification

- `pnpm --filter mentat-mobile typecheck` — exit 0.
- `pnpm --filter @mentat/db typecheck` — exit 0.
- `tsc --noEmit` in apps/next — exit 0.
- `npx eslint` on the six changed expo src files — exit 0.
- Device pass on the Galaxy A56 (release APK, dark theme) — all
  green: the summary numbers match the hand computation over the
  user's real Dec-15..18 data; goal edit → row created locally + in
  the server DB (LWW timestamps visible); the status chip flips to
  rose «выше нормы» when the norm is set below the period mean (BP
  sys 120, pulse 60) and back to emerald on restore; the forms reopen
  pre-filled; 30D/90D recompute; the goals survive an app restart;
  the server DB ends at the user's intended values (75 / 130 / 85 /
  80, kcal_max 2100); logcat clean.

## Revision round (same stage, user requests)

1. **Edit affordance** — the user first proposed a gear button in the
   «Сводка здоровья» header opening a dedicated targets page; on
   seeing that the inline editing already existed they dropped the
   page idea ("а, вот оно что") and asked instead to make the
   tappable lines discoverable: a pencil icon next to the goal / norm
   lines ("хватит одной иконки"). Implemented as a lucide `Pencil`
   (13 dp, `pal.muted`) at the end of each tappable line in the
   summary card — no new screen, no i18n.
2. **The proper app icon** — the user-provided analyst-with-tablet
   silhouette SVG (512 viewBox, originally black) rendered emerald
   `#10B981` on black `#000000` (the app's standard dark background,
   user's choice: "фон тёмный… силуэт бери изумрудный"). Generated
   with Inkscape 1.1.2 (headless SVG render) + ImageMagick
   (compose/downscale/webp): launcher icon (adaptive
   foreground/background/monochrome layers + legacy mipmaps at all 5
   densities — 25 files), `assets/images/icon.png` (1024²), favicon
   (48²), and the SVG source kept in the repo at
   `assets/images/icon.svg` (reproducible). `app.json` →
   `adaptiveIcon.backgroundColor` `#000000`.
3. **The splash** — black `#000000` background + the emerald silhouette
   at all 5 densities (`values/colors.xml` `splashscreen_background`,
   `drawable-*/splashscreen_logo.png`, `app.json`
   `expo-splash-screen.backgroundColor`); replaced the blue
   `#208AEF` + Expo logo.
4. **Auth pages' brand mark** — sign-in (56dp chip) and sign-up (36dp
   chip) replaced the template's blue chip + white 2×2-squares "cross"
   with the Mentat mark via the new shared component
   `src/components/mentat-mark.tsx` (`MentatMark({ size })` — the
   single source of the silhouette path; emerald on a black chip).
   **Revision round 2** (user: keep the app icon, remove the mark
   from the pages entirely): both chips are GONE (sign-in starts with
   its title, sign-up's top bar carries only the Back button + the
   language/theme controls), `mentat-mark.tsx` deleted; the
   language/theme controls on the auth pages also moved +12 dp lower
   (`AuthHeader` + sign-up top-bar padding) for breathing room under
   the status bar.

Device-verified on the A56 (second device pass): the splash frame
captured mid-boot shows the black + emerald composition; all 25 icon
files in the built APK match by pixel signature (the new AGP stores
res under hashed filenames, so verification went through the decoded
pixels); the launcher-rendered icon in the recents view matches our
figure by mask IoU 0.74; the sign-in / sign-up marks match by IoU
0.76 / pixel cluster + the `SvgView label="Mentat"` elements in the
accessibility tree; the three pencil affordances sit at their exact
computed positions in the summary card. Bonus end-to-end test: the
reinstall found a dead session → the app correctly showed sign-in →
Google sign-in auto-resolved → a fresh server session was created and
the sync pull restored everything (home data + the 75 kg goal row).
logcat clean; typecheck (mobile + db + web) + ESLint green.

## Decisions / notes

- Status by the period MEAN (user-confirmed in the planning round): a
  single spike doesn't colour the whole period — the peak stays
  visible in the numbers.
- `kcal_max` is seeded but unread (the Food charts keep their
  hardcoded `GOAL_KCAL = 2100` until the dynamic-target stage) — the
  column exists so that stage needs no extra migration.
- The weight goal is NULLABLE by design: "no goal" is a real state
  (the UI offers to set it), not a sentinel number.
- The user set their goal (75 kg) through the new edit form during
  the device pass — the editing path IS the device test.
- Revision: NO dedicated targets page / gear button — the user
  discovered the existing inline form during the planning round and
  decided the real gap was discoverability (one pencil icon per
  tappable line is enough).
- Revision: the icon's palette is user-specified (the app's standard
  dark background `#000000` + the emerald `#10B981` already used by
  the summary card) — not a new brand colour.
- Revision: the mark lived briefly on the auth pages as a SHARED
  component (`MentatMark`, one copy of the 3.7KB silhouette path
  instead of duplicating it in both patterns — the auth pair
  duplicates the small Apple/Google logo paths, but a 4KB brand blob
  ×2 was the deciding argument); revision round 2 removed it from the
  pages entirely, and with it the component (dead code). The mark now
  lives ONLY in the icon assets (`assets/images/icon.svg` + the
  rendered PNGs/webps).
