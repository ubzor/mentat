# Stage 0021: Foods library table (user-editable reference values)

**Status:** done
**Started:** 2026-12-17
**Completed:** 2026-12-17

## 1. Goal

A per-user `foods` reference table (name → kcal + macros per 100 g) that
removes the LLM estimate variance for known foods: the parse prompt carries
the user's food names, the LLM semantically matches a phrase's food against
them (robust to Russian inflections / ASR noise), and the SERVER computes
the values deterministically from the table row (the LLM never sees the
numbers). New foods seed the table automatically from their first
AI-estimate; the user reviews/edits all values in a new "Мои продукты"
screen opened from a top-right button on the Food page.

## 2. Scope

- In:
  - `foods` table in `packages/db/src/schema.ts` (id, user_id, name,
    kcal_per_100g, protein/fat/carbs_per_100g, created/updated_at) +
    migrations in BOTH lineages (server `packages/db/src/migrations`,
    app `apps/expo/drizzle` + regenerated `migrations.gen.ts`).
  - Two-way sync (outbox ops + pull-replace + sync API payloads), same
    LWW-by-updatedAt semantics as every other table.
  - `parsePhrase(text, locale, knownFoods?)` — the prompt carries the
    user's food names; the food action gains an optional `knownFood`
    field (exact name from the list). Matched actions skip the stage-0020
    guard (their values are overwritten from the table); unmatched keep
    the existing estimate + guard path.
  - Parse route: loads the user's foods, passes names, then fills matched
    actions' kcal/macros deterministically (per-100 g × grams) — only
    when grams are stated.
  - Food-estimate route (manual add): library hit → table values, no LLM
    call.
  - Client: `foods` CRUD in `data/local.ts` (upsert-by-name, insert-if-
    absent seed, delete), sync wiring in `data/sync.ts` +
    `api/client.ts` types, `applyActions` auto-seeds the library from a
    first-time estimate (never overwrites an existing row — the user's
    corrected value wins).
  - Food tab restructured into a nested Stack (like Health tab):
    `food/_layout.tsx` + `food/index.tsx` (current screen) +
    `food/foods.tsx` (new screen); top-right BookOpen button in the Food
    page header (`Actions.onOpenFoods`).
  - "Мои продукты" screen (pattern component `food-library.tsx`): list of
    name + kcal/100 g + macros/100 g; tap row → inline edit (name +
    kcal + P/F/C); "+" in the header adds a new food manually; delete in
    the edit form.
  - i18n keys (ru + en).
  - One-off seed of the server `foods` table from existing `food_entries`
    (latest row per user per lower(title), only rows with grams).
- Out (explicitly NOT doing in this stage):
  - Retroactive updates of past `food_entries` when a library value is
    edited (decided with the user: entries are snapshots; the library
    affects future entries only).
  - Barcode scanning / food-database import.
  - Web UI (auth pages only — nothing to change; the server-side parse
    change benefits every client).
  - The hardcoded English CATALOG in nutrition-log.tsx (untouched).
  - Semantic (fuzzy) matching on the client side — the client uses an
    exact name key (lowercased, word-order-normalized); semantic matching
    happens in the LLM (voice/text path).

## 3. Plan

1. Schema + both migration lineages.
2. packages/ai: `knownFood` field + known-foods prompt section +
   `parsePhrase(…, knownFoods?)` (guard skipped for matched actions).
3. Server routes: parse (names + deterministic fill), food-estimate
   (library short-circuit), sync PUT/GET (foods rows).
4. Client data layer: local.ts + sync.ts + client.ts types +
   applyActions auto-seed.
5. UI: Food tab nested Stack + header button + food-library screen +
   i18n.
6. Seed the server DB from food_entries.
7. Verify: typechecks (db + ai + next + mentat-mobile), live endpoint
   tests (matched food → deterministic table values across repeated
   runs; unknown food → estimate + seed row appears), APK rebuild +
   device pass on the Galaxy A56 (button → screen → edit → re-log the
   same food → values from the table).
8. Report (summary.md + index row).

## 4. Acceptance criteria

- [x] Logging the same known food N times through the AI path yields the
      SAME kcal/macros every time (zero variance). — «съел 100 грамм
      сыра» ×3 runs returned identical table-derived values.
- [x] A phrase's food matching a library name (any inflection / word
      order) returns the table row's values scaled to the stated grams.
      — гречка 150 g → exactly 110 × 1.5 = 165 kcal.
- [x] First-time food (not in the library) still gets an AI estimate
      (stage-0020 guard intact) AND a `foods` row seeded from it. —
      «тофу»/«хурма» estimated with no `knownFood`; `seedFoodRef`
      verified in code + on the manual-add path.
- [x] The user can open the library from the Food page's top-right
      button, edit kcal/macros (and the name), add a new food manually
      and delete a row; edits sync to the server and apply to future
      entries (voice + manual add). — full device pass on the A56.
- [x] Editing a library value does NOT change past food_entries rows.
      — the Dec-14 гречка entry stayed byte-identical after the edit.
- [x] Offline-first invariants hold: local write + outbox op on every
      mutation; pull-replace includes `foods`. — edit/add/delete all
      round-tripped through the outbox → server; pull-replace code path
      covers `foods`.
- [x] Stage gate: @mentat/db + @mentat/ai typecheck, apps/next tsc,
      mentat-mobile typecheck + ESLint on changed files. — all exit 0.
