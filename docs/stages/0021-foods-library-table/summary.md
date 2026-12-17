# Stage 0021 — final report

**Status:** done
**Completed:** 2026-12-17

## What was delivered

A per-user **foods library** — the food database whose absence stage
0020 documented as the reason under-estimates stay uncatchable. The
user's known foods carry reference values per 100 g (`foods` table:
name → kcal + protein/fat/carbs). The AI parse prompt now carries the
library's **names only** (never the numbers); the LLM does semantic
name-matching + grams extraction; the **server** fills matched actions'
kcal/macros **deterministically** from the table row
(per-100 g × grams / 100), discarding the model's own numbers — known
foods have **zero estimate variance**. First-time foods seed the
library automatically from their first AI estimate (insert-if-absent —
the user's corrected value always wins). The user reviews and edits all
values in a new **"Мои продукты"** screen, opened from a book button in
the top-right of the Food page header (the user's exact request).

User decisions locked in during planning: the entry point is the
top-right button of the Food page; editing a library value is **not
retroactive** (past `food_entries` are snapshots — the library affects
future entries only); foods rows auto-create from the first AI
estimate.

## What was changed

### Schema (both migration lineages)

- `packages/db/src/schema.ts` — new `foods` table: `id`, `user_id`
  (FK → users, cascade), `name`, `kcal_per_100g` (int),
  `protein/fat/carbs_per_100g` (real, default 0), `created_at` /
  `updated_at`; indexes `foods_user_id_idx`, `foods_user_name_idx`.
  No DB-level unique on name — matching is application-level
  (case- + word-order-insensitive key on the client, semantic in the
  LLM), so historical spelling variants coexist until the user cleans
  them up in the screen. `Food` / `NewFood` types exported.
- Server migration `packages/db/src/migrations/0007_supreme_calypso.sql`
  (drizzle-kit); app migration `apps/expo/drizzle/0006_married_squirrel_
  girl.sql` + regenerated `src/db/migrations.gen.ts` (7 embedded
  migrations, applied by the app at startup).

### `packages/ai/src/index.ts`

- Food `ParsedAction` gains optional `knownFood` — the EXACT library
  name when the phrase's food semantically matches one.
- `knownFoodsSection(names, locale)` — dynamic prompt section appended
  ONLY when the library is non-empty (empty library → parse prompt
  byte-identical to the pre-0021 one, so `knownFood` can never be
  hallucinated from nothing). Carries NAMES only. Instructs (ru + en):
  semantic match (case, word order, close synonyms), don't invent
  kcal/macros for known foods (filled from the database), omit
  `knownFood` when nothing matches.
- `parsePhrase(text, locale, knownFoods = [])` — new third argument;
  library-matched actions SKIP the stage-0020 guard here (values are
  overwritten by the route from the table row); unmatched keep the
  estimate + guard path untouched.

### Server routes (`apps/next`)

- `app/api/ai/parse/route.ts` — loads the user's `foods`, passes names
  to `parsePhrase`, then for every food action whose `knownFood` exists
  in the library (case-insensitive; a hallucinated name simply misses
  the lookup and falls back to the estimate values) fills
  kcal/macros deterministically: `per-100 g × grams / 100` (kcal
  rounded, macros 1 decimal) — only when `grams > 0` (no stated
  portion → nothing to scale to → the guarded LLM portion estimate
  stands).
- `app/api/ai/food-estimate/route.ts` — library short-circuit BEFORE
  the LLM: exact-name (case-insensitive) hit → deterministic response,
  **no AI call** (measured 77 ms vs seconds for the estimate path).
  Backstop for a stale/empty local replica.
- `app/api/sync/route.ts` — `foodRefRow` zod schema,
  `upserts.foods` / `deletes.foods` (both `.default([])` — pre-0021
  client payloads stay valid), LWW-by-updatedAt upsert + user-scoped
  delete, same semantics as every other table.
- `app/api/sync/all/route.ts` — response gains `foods: Food[]`.

### Client (`apps/expo`)

- `src/api/client.ts` — `SyncData.foods`, `SyncPayload.upserts.foods` /
  `.deletes.foods`.
- `src/data/sync.ts` — outbox→payload mapping for the `"foods"` table +
  pull-replace (delete + insert) for `foods`.
- `src/data/local.ts` — `TableName` gains `"foods"`; library CRUD:
  `foodNameKey` (lowercase + word-order-sorted name key),
  `listFoods`, `findFoodRefByName`, `seedFoodRef` (insert-if-absent —
  never overwrites), `saveFoodRef` (create-or-overwrite; renaming onto
  an existing row's name keeps the collision target's id and deletes
  the original — the library never carries two spellings of one food),
  `deleteFoodRef`. Every write = local DB + outbox op.
- `src/data/actions.ts` (`applyActions`) — an AI-path food action
  WITHOUT `knownFood` (i.e. an estimate) with a gram amount seeds the
  library from its values (per-100 g = value × 100 / grams) so the
  next occurrence is deterministic + editable.
- `food/index.tsx` manual add/edit — local library lookup first: hit →
  deterministic values, **no AI call** (offline-safe, instant); miss →
  AI estimate, then seed.

### UI

- Food tab → nested Stack (Health-tab convention):
  `app/(tabs)/food/_layout.tsx` + `food/index.tsx` (former `food.tsx`)
  + `food/foods.tsx` (new page). The bottom tab bar stays attached
  while the library page is open; Android back / tab re-tap returns to
  the Food page.
- `components/patterns/nutrition-log.tsx` — `Actions.onOpenFoods?`;
  header row now `flex-row` with a 32 dp rounded-full `GPressable`
  BookOpen chip at the top right (the Health tab's header-button
  idiom); rendered only when `onOpenFoods` is provided (sample mode
  keeps its pre-0021 header).
- New pattern `components/patterns/food-library.tsx` — the
  "Мои продукты" screen: back chip + title/subtitle + header "+"
  (manual-add form, no delete chip), rows of name + kcal/100 g +
  macros/100 g, tap-row → inline `EditForm` (name + kcal + P/F/C,
  comma-tolerant numeric parsing), two-tap delete confirm (the app's
  delete idiom), empty state, top toasts. Food-tab olive palette.
- `food/foods.tsx` — thin screen: react-query `["foods", user.id]` →
  `listFoods`; writes via `saveFoodRef` / `deleteFoodRef` +
  invalidation.
- i18n (ru + en): `foods_title/subtitle/add/empty/empty_hint/
  kcal_label/macros_label/name_ph/kcal_ph/saved/deleted`.

### Data

- One-off backfill `apps/next/scripts/backfill-foods.mjs`
  (`@libsql/client`): latest row per user per lower(title), grams-only
  rows, scaled to per-100 g → **28 rows** for the demo user, including
  the user-corrected stage-0020 cheese (350 kcal/100 g). Historical
  title noise («макарон»/«макароны», «сыр»/«сыра»,
  «pear»/«Груши»/«груша», homoglyph «гοркοгο шοκοладу») preserved
  as-is — the library screen exists for the user to clean it up.

## Verification

**Live endpoints (dev server, model `qwen3.8-27b`):**

- `/api/ai/food-estimate` library hit `{"title":"сыр","grams":100}` →
  `{"kcal":350,"protein":25,"fat":25,"carbs":5}` in **77 ms** (no LLM
  call); `{"title":"макароны","grams":200}` → `260/8.4/2/52`
  (deterministic 130 × 2); unknown food → real AI estimate (path
  intact).
- `/api/ai/parse` «съел 100 грамм сыра» ×3 runs: runs 1–2 →
  `knownFood:"сыр"` → **350/25/25/5** every time; run 3 →
  `knownFood:"сыра"` (the library also carries the genitive row from
  history) → **400/20/30/0** — deterministic from whichever row the
  model matched; the model's own numbers are discarded either way.
  **Zero variance within a matched row.**
- Unknown food «съел 80 грамм тофу» → estimate 68 kcal, NO
  `knownFood` field (stage-0020 guard path intact).
- Mixed phrase «съел 150 грамм гречки и 50 грамм хурмы» → гречка
  `knownFood:"гречка"` → 165/7.5/3/30 (= 110 kcal/100 g × 1.5 exactly)
  + хурма estimated 34 kcal — both paths in one response.
- Sync PUT/GET with a scratch row: upsert applied; LWW rejected an
  older `updatedAt`; the `userId !== user.id` ownership guard skipped a
  foreign row; `GET /api/sync/all` carries `foods`; delete propagated.

**Stage gate:**

- `pnpm --filter @mentat/db typecheck` — exit 0
- `pnpm --filter @mentat/ai typecheck` — exit 0
- `apps/next` `tsc --noEmit` — exit 0 (no ESLint config in that app)
- `apps/expo` `tsc --noEmit` — exit 0
- `npx eslint` on all 11 changed expo files — exit 0
- (`npx expo lint` remains blocked by the env Node-version complaint,
  per the established precedent.)

**Device (Galaxy A56, release APK arm64-only, `adb install -r`):**

- Boot: embedded migration 0006 applied the local `foods` table; first
  sync pull brought all 28 backfilled rows to the phone.
- Food page header shows the top-right book chip; tapping it opens
  «Мои продукты» INSIDE the tab (bottom tab bar stays attached, «Еда»
  stays selected).
- Inline edit: гречка kcal 110 → 120 + Сохранить → toast «Продукт
  сохранён», row updated, server DB shows 120 with a fresh
  `updated_at` (`PUT /api/sync 200` in the dev log).
- Non-retroactivity: the Dec 14 гречка entry (220 kcal / 200 g) is
  byte-identical after the library edit.
- Manual add of a KNOWN food (гречка 100 g) wrote the entry instantly
  with **120 kcal, P5/C20/F2** — the local-library short-circuit, no AI
  call — and synced to the server.
- Voice mic button: session lifecycle healthy (red while live),
  ambient-noise stop produced «Ничего не удалось распознать» with no
  spurious rows.
- Header "+" manual add of a scratch row → toast + row in list;
  two-tap delete (Удалить → confirm) → toast «Продукт удалён», row
  gone locally and on the server (28 rows total afterwards).
- logcat clean — no ReactNativeJS errors / RedBox during the pass.

## Known limitations / follow-ups

- **Inflection variants are separate rows.** «сыр» and «сыра»,
  «макарон» and «макароны» are distinct library rows (matching is
  case- + word-order-insensitive, not stem-based). The LLM semantically
  picks one of them at parse time (both are in the user's library, so
  both are "right"); the user can delete the unwanted variants in the
  screen. A stemmer/fuzzy merge would be a follow-up.
- **First-time foods still rely on the stage-0020 guard.** The library
  only removes variance for foods already in it; a never-seen food's
  first estimate is still an LLM guess (bounded by the guard).
- **Under-estimates remain uncatchable in general** (stage 0020's
  limitation) — but now the user can SEE every reference value in
  "Мои продукты" and correct it in seconds, which is the practical
  fix.
- The demo user's `locale=en` means the live path runs the English
  prompt on Russian phrases (cosmetic mismatch, noted in stage 0020,
  out of scope).

## Files touched

- `packages/db/src/schema.ts` (+ `Food`/`NewFood` types)
- `packages/db/src/migrations/0007_supreme_calypso.sql` (+ meta)
- `apps/expo/drizzle/0006_married_squirrel_girl.sql` (+ meta, journal)
- `apps/expo/src/db/schema-client.ts`, `apps/expo/src/db/migrations.gen.ts`
- `packages/ai/src/index.ts` (`knownFood`, `knownFoodsSection`,
  `parsePhrase(…, knownFoods?)`)
- `apps/next/app/api/ai/parse/route.ts` (rewritten)
- `apps/next/app/api/ai/food-estimate/route.ts` (library short-circuit)
- `apps/next/app/api/sync/route.ts`, `apps/next/app/api/sync/all/route.ts`
- `apps/next/scripts/backfill-foods.mjs` (new, one-off)
- `apps/expo/src/api/client.ts`, `apps/expo/src/data/sync.ts`,
  `apps/expo/src/data/local.ts`, `apps/expo/src/data/actions.ts`
- `apps/expo/src/app/(tabs)/food.tsx` → `food/_layout.tsx` +
  `food/index.tsx` + `food/foods.tsx` (new)
- `apps/expo/src/components/patterns/nutrition-log.tsx` (header button),
  `apps/expo/src/components/patterns/food-library.tsx` (new)
- `apps/expo/src/i18n/translations.ts` (ru + en)
- `apps/next/data/mentat.db` (data-only: backfilled `foods`, user's
  гречка edit via the app, test entries)
- `docs/stages/0021-foods-library-table/{task,log,summary}.md`,
  `docs/README.md` (index row)
