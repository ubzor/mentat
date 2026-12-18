# Stage 0026: Real period summary on the Health-charts page + user-editable targets

**Status:** done
**Started:** 2026-12-18
**Completed:** 2026-12-18 (incl. the revision round: affordance + app icon + splash + auth-page brand mark)

## 1. Goal

Replace the leftover demo "Топ товаров" section at the bottom of the
«Сводка здоровья» page (the Health charts screen) with a REAL summary of
the selected period (7/30/90 days), computed from the same
`health_entries` rows the chart already loads — weight "было → стало +
разница", BP mean + peak, pulse mean + peak — and introduce
user-editable target values (goal weight, the "undesirable above"
limits for BP/pulse) in a new per-user `user_goals` table synced both
ways like every other table.

## 2. Scope

- In:
  - `user_goals` table in `packages/db/src/schema.ts` (id, user_id
    UNIQUE, target_weight_kg NULLABLE — NULL = "no goal set yet",
    bp_sys_max default 130, bp_dia_max default 85, pulse_max default
    80, kcal_max default 2100) + migrations in BOTH lineages (server
    `packages/db/src/migrations`, app `apps/expo/drizzle` + regenerated
    `migrations.gen.ts`).
  - Two-way sync (outbox ops + pull-replace + sync API payloads), same
    LWW-by-updatedAt semantics as every other table.
  - Client data access: `getGoals(userId)` / `saveGoals(userId, patch)`
    in `data/local.ts` (insert-if-absent with the schema defaults,
    outbox op on every write).
  - Summary card in `health-analytics.tsx` replacing
    `DEMO_PRODUCTS`/`DemoProductRow` (demo code + its i18n keys
    removed): weight row (first → last + Δ badge + goal line with
    "до цели N кг" / "Цель достигнута" / "Цель не задана"), BP row
    (mean + peak + status chip against the norm), pulse row (mean +
    peak + status chip). Status = the period MEAN strictly above the
    limit → rose «выше нормы», otherwise emerald «в норме».
  - Goal editing inline in the card (the app's row-expand edit idiom
    from «Мои продукты», comma-tolerant numeric parsing): the weight
    goal line / the BP norm line / the pulse norm line are tappable →
    the row expands into a small numeric form (one field for
    weight/pulse, two for BP) + «Сохранить»/«Отмена»; saving is a
    local-first write (DB + outbox → server) with query invalidation.
    No goals row yet → the card shows the schema defaults and the
    first edit creates the row (no phantom rows).
  - Thin screen `health/charts.tsx` gains the goals react-query read +
    the `onSaveGoals` wiring.
  - i18n keys ru + en.
  - **Revision round (user request, same stage):**
    - Edit affordance in the summary card: a lucide `Pencil` icon at
      the end of every tappable goal/norm line (the line expands into
      the inline edit form — the icon makes that discoverable; no
      separate settings page / gear button — the user decided the
      inline form is enough once it's discoverable).
    - The proper app icon: the user-provided analyst-with-tablet
      silhouette SVG rendered emerald `#10B981` on black `#000000`
      (the app's standard dark-scheme background) — launcher icon
      (adaptive foreground/background/monochrome layers + legacy
      mipmaps at all densities), `assets/images/icon.png`, favicon,
      and the SVG source kept at `assets/images/icon.svg`.
    - Splash: black `#000000` background + the emerald silhouette
      (`splashscreen_background` color + `splashscreen_logo.png` at
      all densities + `app.json`).
    - Auth pages (sign-in + sign-up): the template's blue chip +
      white 2×2-squares "cross" mark is replaced by the Mentat mark —
      a black chip + the emerald silhouette via the shared
      `MentatMark` component (`src/components/mentat-mark.tsx`, the
      single source of the path data). **Revision round 2 (user
      request):** the mark is REMOVED from the pages entirely ("она в
      целом рабоче выглядит" — the launcher icon stays; "на страницах
      где она вставляется — вообще её уберём"): sign-in loses its
      brand chip (the title becomes the first element), sign-up loses
      the top-bar chip, `mentat-mark.tsx` deleted. Also: the
      language/theme controls on the auth pages get a bit more
      breathing room under the status bar (`AuthHeader` paddingTop
      `insets.top` → `insets.top + 12`; sign-up's top bar padding
      `insets.top + 8` → `insets.top + 20` — same +12 dp).
- Out (explicitly NOT doing in this stage):
  - Reading `user_goals.kcal_max` anywhere in the UI — the column is
    seeded now (default 2100, the value the Food chart's dashed line
    draws from the hardcoded `GOAL_KCAL`) so the dynamic kcal-target
    stage later needs no extra migration; the Food chart keeps the
    constant.
  - Status by PEAK (the user chose mean+max DISPLAY; the status chip
    is computed from the mean — a single spike doesn't colour the
    whole period, the peak stays visible in the numbers).
  - Weight "above/below" status semantics (weight shows Δ + distance
    to goal instead).
  - Web UI (the server-side sync change benefits every client; there
    is no web Health page).

## 3. Plan

1. Stage docs.
2. Schema: `userGoals` table + types in `packages/db/src/schema.ts`.
3. Migrations both lineages: `pnpm db:generate` in packages/db
   (server `0009_*.sql`); `pnpm migrations` in apps/expo (app
   `0008_*.sql` + regenerated `migrations.gen.ts`).
4. Client schema export (`schema-client.ts`), data access
   (`local.ts`), sync wiring (`sync.ts`, `api/client.ts`), server sync
   API (`PUT /api/sync` zod + LWW + deletes, `GET /api/sync/all`).
5. UI: summary card + inline goal editing in `health-analytics.tsx`
   (demo section deleted), thin-screen wiring, i18n.
6. Stage gate: typecheck (mobile + db + web) + ESLint + device pass
   on the A56 (summary numbers vs the real Dec-15..18 data, goal
   edit → server DB row, status flip on threshold cross, 30D/90D
   recompute).

## 4. Acceptance criteria

- [x] The «Сводка здоровья» page's bottom section is a real period
      summary (the demo "Топ товаров" content is gone from the
      accessibility tree and the source).
- [x] Weight row: «было X → стало Y» + the Δ badge for the period's
      first/last weight measurements; the goal line shows
      «Цель: N кг · до цели M кг» / «Цель достигнута» /
      «Цель не задана» depending on the goal state.
- [x] BP row: period mean + peak vs the user's norm with a
      «в норме» / «выше нормы» chip; pulse row: same shape.
- [x] Tapping the goal/norm line expands the row into the inline edit
      form; saving writes `user_goals` locally (DB + outbox) and the
      row appears in the server DB after sync; the card re-renders
      with the new values immediately.
- [x] Setting the norm below the period mean flips the chip to rose
      «выше нормы» (verified on-device by lowering the limits).
- [x] The summary recomputes on the 7/30/90-day switch.
- [x] `user_goals` syncs both ways: outbox op on write, pull-replace
      includes the table, server LWW-by-updatedAt upsert + delete
      branch, `GET /api/sync/all` returns the row.
- [x] `kcal_max` column exists (default 2100) but NO UI reads it yet.
- [x] `pnpm --filter mentat-mobile typecheck`, `pnpm --filter
      @mentat/db typecheck`, `tsc --noEmit` (apps/next) and ESLint on
      the changed files pass; device pass on the A56.
- [x] Revision: the tappable goal/norm lines in the summary card show
      the pencil edit affordance; tapping still opens the inline form
      and saving still works (device pass).
- [x] Revision: the launcher icon on the A56 is the emerald silhouette
      on black (the adaptive icon renders; the Expo template icon is
      gone).
- [x] Revision: the splash shows the black background + the emerald
      silhouette (no more blue `#208AEF` + Expo logo).
- [x] Revision: the sign-in and sign-up pages show the Mentat mark
      (emerald silhouette on the black chip) instead of the template's
      blue chip + white cross; typecheck + ESLint pass on the changed
      files. (Superseded by revision round 2 — the mark is removed
      from the pages entirely, the launcher icon keeps it.)
- [x] Revision 2: NO mark/chip on the sign-in or sign-up pages (the
      template cross is not restored either — the pages simply start
      with the title / the top bar without the chip); the
      language/theme controls sit lower (more breathing room under
      the status bar) on the auth pages; typecheck + ESLint pass.
