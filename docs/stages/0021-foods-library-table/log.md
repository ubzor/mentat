# Stage 0021 — execution log

## 2026-12-17

### Feature request (user-approved after stage 0020)

Stage 0020's documented limitation — "under-estimates are not catchable
deterministically without a food database" — motivated this stage. The
user approved building the database: a per-user `foods` table with
reference values per 100 g, attached to the LLM parse prompt for name
matching, with deterministic value computation on the server.

User decisions (answering the open questions from the plan):

- Entry point: a button in the TOP-RIGHT of the Food page header that
  opens the foods list ("сделай на странице Еда сверху справа кнопку
  которая бы вела в этот список еды").
- Editing a library value is NOT retroactive — past `food_entries` are
  snapshots of what was calculated at log time; the library affects
  future entries only.
- Foods rows auto-create from the first AI estimate of a food (seed).

### Implementation (bottom-up)

1. **Schema** — `packages/db/src/schema.ts`: `foods` table (id, user_id,
   name, kcal_per_100g integer, protein/fat/carbs_per_100g real default
   0, created_at/updated_at) + `foods_user_id_idx` +
   `foods_user_name_idx` indexes, FK user_id → users cascade. Name
   matching is application-level (case- + word-order-insensitive key on
   the client; semantic in the LLM), so no DB-level unique constraint on
   the name. `Food`/`NewFood` types exported.
   - Server migration: `packages/db/src/migrations/0007_supreme_calypso.sql`
     (drizzle-kit, `pnpm db:generate`).
   - App migration: `apps/expo/drizzle/0006_married_squirrel_girl.sql`
     (`pnpm migrations` → `scripts/gen-migrations.mjs` →
     `migrations.gen.ts` now embeds 7 migrations).
2. **packages/ai** — `packages/ai/src/index.ts`:
   - `ParsedAction` food member gains optional `knownFood` (z.string())
     — the EXACT library name when the phrase's food semantically
     matches one.
   - `knownFoodsSection(names, locale)` — dynamic prompt section
     appended ONLY when the library is non-empty (empty library → parse
     prompt byte-identical to the pre-0021 one, so `knownFood` can never
     be hallucinated from nothing). Carries NAMES only — never the
     numbers. Instructions (ru + en): semantic match (case, word order,
     close synonyms), do not invent kcal/macros for known foods (they
     are filled from the database), omit `knownFood` when nothing
     matches.
   - `parsePhrase(text, locale, knownFoods = [])` — new third argument;
     library-matched food actions SKIP the stage-0020 guard here (their
     values are overwritten by the route from the table row); unmatched
     keep the estimate + guard path.
3. **Server routes** (`apps/next`):
   - `app/api/ai/parse/route.ts` — loads the user's `foods` rows, passes
     the names to `parsePhrase`, then for every food action with a
     `knownFood` that exists in the library (case-insensitive lookup; a
     hallucinated name misses and falls back to the estimate values)
     fills kcal/macros DETERMINISTICALLY: `per-100 g × grams / 100`,
     kcal rounded, macros to 1 decimal. Only when `grams > 0` (without a
     stated portion there is nothing to scale to — the LLM's portion
     estimate, stage-0020 guarded, stands).
   - `app/api/ai/food-estimate/route.ts` — library short-circuit BEFORE
     the LLM: exact-name (case-insensitive) lookup → deterministic
     per-100 g × grams response, no AI call. Backstop for a stale/empty
     local replica (the client does the same lookup locally first).
   - `app/api/sync/route.ts` — `foodRefRow` zod schema, `upserts.foods`
     / `deletes.foods` in the Body (both `.default([])` so pre-0021
     client payloads stay valid), LWW-by-updatedAt upsert + scoped
     delete like every other table.
   - `app/api/sync/all/route.ts` — response gains `foods: Food[]`.
4. **Client data layer** (`apps/expo`):
   - `src/api/client.ts` — `SyncData.foods` + `SyncPayload.upserts.foods`
     / `.deletes.foods`.
   - `src/data/sync.ts` — outbox→payload mapping for the `"foods"` table
     + pull-replace (delete + insert) for `foods`.
   - `src/data/local.ts` — `TableName` gains `"foods"`; new library
     CRUD: `foodNameKey` (lowercase + word-order-sorted name key),
     `listFoods`, `findFoodRefByName`, `seedFoodRef` (insert-if-absent —
     never overwrites an existing row, user-corrected value wins),
     `saveFoodRef` (create-or-overwrite; renaming onto an existing row's
     name keeps the collision target's id and deletes the original, so
     the library never carries two spellings of one food),
     `deleteFoodRef`. Every write = local DB + `queueOp("foods", …)`.
   - `src/data/actions.ts` (`applyActions`) — an AI-path food action
     WITHOUT `knownFood` (i.e. an estimate) with a gram amount seeds the
     library from its values (per-100 g = value × 100 / grams) so the
     next occurrence is deterministic + editable.
   - Manual add/edit (`food/index.tsx` `onAdd`/`onUpdate`): local
     library lookup first — hit → deterministic values, no AI call
     (offline-safe); miss → AI estimate, then seed.
5. **UI** (`apps/expo`):
   - Food tab → nested Stack (Health-tab convention):
     `app/(tabs)/food/_layout.tsx` (`Stack`, headerShown false) +
     `food/index.tsx` (the former `food.tsx`, git-moved) +
     `food/foods.tsx` (new page).
   - `components/patterns/nutrition-log.tsx` — `Actions.onOpenFoods?`;
     header row becomes `flex-row` with a 32 dp rounded-full `GPressable`
     chip (BookOpen icon) at the top right (the Health tab's
     header-button idiom), rendered only when `onOpenFoods` is provided
     (sample mode keeps its pre-0021 header).
   - New pattern `components/patterns/food-library.tsx` —
     "Мои продукты" screen: back chip + title/subtitle + header "+"
     (manual add form), rows of name + kcal/100 g + macros/100 g,
     tap-row → inline `EditForm` (name + kcal + P/F/C, comma-tolerant
     numeric parsing), two-tap delete confirm in the edit form, empty
     state, top toasts. Food-tab olive palette (same values
     nutrition-log.tsx ships).
   - `food/foods.tsx` — thin screen (react-query `["foods", user.id]`
     → `listFoods`; writes via `saveFoodRef`/`deleteFoodRef` +
     invalidation).
   - i18n (ru + en): `foods_title/subtitle/add/empty/empty_hint/
     kcal_label/macros_label/name_ph/kcal_ph/saved/deleted`.
6. **Backfill** — `apps/next/scripts/backfill-foods.mjs` (one-off,
   `@libsql/client`): latest row per user per lower(title), grams-only
   rows, values scaled to per-100 g (kcal rounded, macros 1 decimal) →
   28 rows for the demo user (incl. the user-corrected stage-0020 cheese
   = 350 kcal/100 g). Historical title noise («макарон»/«макароны»,
   «сыр»/«сыра», «pear»/«Груши»/«груша», homoglyph «гοркοгο шοκοладу»)
   is preserved as-is — the library screen exists for the user to clean
   it up.

### Live endpoint verification (dev server, model `qwen3.8-27b`)

- `/api/ai/food-estimate` library hit: `{"title":"сыр","grams":100}` →
  `{"kcal":350,"protein":25,"fat":25,"carbs":5}` in **77 ms** (no LLM
  call); `{"title":"макароны","grams":200}` → `260/8.4/2/52`
  (deterministic 130 × 2); unknown `{"title":"холодное
  печенье","grams":50}` → real AI estimate (path intact).
- `/api/ai/parse` known-food phrase «съел 100 грамм сыра» ×3 runs:
  runs 1–2 → `knownFood:"сыр"` → **350/25/25/5** every time; run 3 →
  `knownFood:"сыра"` (the library also carries the genitive row from
  history) → **400/20/30/0** — deterministic from whichever row the
  model matched; the model's own numbers are discarded either way.
- Unknown food «съел 80 грамм тофу» → estimate 68 kcal, NO `knownFood`
  field (stage-0020 guard path intact).
- Mixed phrase «съел 150 грамм гречки и 50 грамм хурмы» → гречка
  `knownFood:"гречка"` → 165/7.5/3/30 (= 110 kcal/100 g × 1.5 exactly)
  + хурма estimated 34 kcal — both paths in one response.

### Sync endpoint verification (direct HTTP, scratch row)

- `PUT /api/sync` with a foods upsert → `{"foods":1}` applied, row in DB.
- LWW: a second upsert of the SAME id with an OLDER `updatedAt` was
  rejected (row kept its name + kcal) — last-writer-wins intact.
- Ownership guard: a row with a foreign/empty `userId` is skipped
  (`row.userId !== user.id`) — exercised accidentally when a shell
  variable collided with bash's readonly `$UID` and the payload carried
  an empty user.
- `GET /api/sync/all` response carries the `foods` array (29 rows with
  the scratch row). `PUT /api/sync` `deletes.foods` → `deleted:1`, row
  gone, back to 28.

### APK + device pass (Galaxy A56, `R5GL33BX2PZ`)

Release APK rebuilt arm64-only (1 m 39 s, JS-only change), `EXPO_PUBLIC_
SERVER_URL=http://10.93.0.89:3000`, installed with `adb install -r`.

1. **Boot** — the app applied embedded migration 0006 (local `foods`
   table) and the first sync pull-replace brought all 28 backfilled
   server rows to the phone.
2. **Entry point** — Food page header shows the 32 dp book chip at the
   top right (`label="Мои продукты"`); tapping it pushes the library
   page INSIDE the tab's Stack — the bottom tab bar stays attached with
   «Еда» still selected.
3. **List** — rows render name + kcal/100 g + "Белки X · Жиры Y ·
   Углеводы Z г / 100 г" (e.g. pear 67, Шоколад горький 547, гречка
   110 — exactly the backfilled values).
4. **Inline edit** — tapping the гречка row expands an in-place form
   (name / kcal / P-F-C + Удалить chip + Сохранить). Changed kcal
   110 → 120, tapped Сохранить: toast «Продукт сохранён», the row now
   reads 120, and ~30 s later the server DB shows
   `гречка | 120 | updated_at=2026-12-17T10:03:33Z` (the dev-server log
   shows the `PUT /api/sync 200`).
5. **Non-retroactivity** — the Dec 14 гречка food_entry (220 kcal, 200 g)
   is byte-identical after the library edit.
6. **Manual add, known food** — Android back returned to the Food page
   (tab bar intact). "Добавить еду" → name "гречка" + grams "100" →
   the sheet's Добавить wrote the entry INSTANTLY (no AI spinner):
   **120 kcal, P 5 / C 20 / F 2** — exactly `library row × grams`,
   proving the client-side local-replica short-circuit. "Съедено" 346 →
   466 (+120). The row reached the server DB as
   `гречка | 120 | 5.0 | 2.0 | 20.0 | 100 g`.
7. **Voice button sanity** — the mic button started a live session
   (button turned #DC2626), stopped on the second tap; ambient server-
   room audio came back «Ничего не удалось распознать» (expected,
   nobody spoke) with NO spurious rows written. (The confirm-card flow
   itself was exercised end-to-end through the live `/api/ai/parse`
   endpoint above; the user's "Подтверждать действия" setting is OFF,
   so on-device voice auto-applies actions.)
8. **Manual add, new food** — the library header "+" opened the add
   form (no delete chip, as designed); added scratch row «тестовый
   продукт 0021» @ 100 kcal → toast «Продукт сохранён», row in the
   list.
9. **Two-tap delete** — tapping the scratch row opened its edit form;
   Удалить → the two-tap confirm row (Отмена + danger Удалить) →
   confirm: toast «Продукт удалён», row gone locally; after the sync
   cycle the server DB has **0** scratch rows (28 total) — the delete
   op propagated.
10. **logcat** — clean: no ReactNativeJS errors, no RedBox during the
    whole pass (the FATAL EXCEPTION lines in the buffer are Dec 13–16
    Samsung system crashes, unrelated).

### Post-stage data cleanup (user request: "инспекция еды и удаление дубликатов")

The backfilled library carried the historical title noise as separate
rows. Together with the user we inspected all 28 rows, grouped the
duplicates, and cleaned the SERVER DB directly (one transaction; the
device replica self-healed on the next pull-replace sync cycle — no
pending outbox ops):

- **Deleted 9 duplicate rows** (28 → 19):
  - pear (67), Груши (80), груши (70) — variants of **груша** (75, kept)
  - сыра (400) — genitive of **сыр** (350, kept — the user's corrected
    low-fat-parmesan value)
  - макарон (130) — duplicate of **макароны** (130, identical values)
  - белый хлеб (284) — folded into **хлеб** (255, kept — closer to the
    real white-bread value)
  - хлеб ржаной (202) — word-order duplicate of **ржаной хлеб** (140, kept)
  - гοркοгο шοκοладу (520) — ASR-garbage title with homoglyphs
    (Cyrillic/Latin letter mix), could never match anything
  - спагетти (100) — underestimate duplicate of **спагетти варёные**
    (130, kept — the physically correct cooked value)
- **Corrected 3 implausible values** (user-approved "правдоподобные
  значения"): паштет 900 → **300** (20P/25F/5C), паштет с индейкой
  600 → **250** (15P/20F/5C), яичница 414 → **200** (12P/16F/3C) per
  100 g. (The 900/600 values came from manual-path estimates, which
  have no density guard — only the parse path carries the stage-0020
  guard.)
- Device-verified after the sync cycle: the «Мои продукты» screen
  shows exactly the 19 server rows with the corrected values.
- Remaining known variant (accepted): «индейка жареная» (170) and
  «отбивная из индейки жареная» (165) kept as distinct rows — they are
  genuinely different dishes, not spelling duplicates.

### Historical entries revision (user request: "ревизия записей о еде")

The user asked what happened to entries logged BEFORE the value fixes.
All 47 `food_entries` (Dec 14–17) were cross-checked against the cleaned
19-row library. Rule (user-approved): an entry whose title matched a
library row (incl. known spelling variants) and carried a gram amount
was rewritten from the CURRENT library row — title → canonical name,
kcal/macros = per-100 g value × grams / 100 (kcal rounded, macros to 1
decimal), `updated_at` set to the app's ISO format so LWW comparisons
against future pushes stay correct. 31 entries were rewritten
(superseding the original stage-0021 "entries are snapshots, not
retroactive" decision — the user explicitly requested the revision);
16 already matched the library and were left untouched. Daily totals
after the revision: Dec 14 1988 → 1988, Dec 15 2592 → 2413,
Dec 16 1962 → 1680, Dec 17 unchanged (at that moment).

During verification it turned out 3 more rows had disappeared from the
server AND the device after the dedup pass — investigated (server rows
are only deletable via phone-pushed `deletes` ops; the app has no
auto-delete path, only the two-tap UI delete), and confirmed by the
user as their own SECOND dedup round performed on the phone:

- **паштет** (300) and **отбивная из индейки жареная** (165) library
  rows deleted in «Мои продукты» as duplicates of **паштет с
  индейкой** (250) and **индейка жареная** (170) respectively
  (19 → 17 rows) — two-tap delete → outbox → `PUT /api/sync` →
  pull-replace kept both ends consistent.
- Today's **гречка** test entry (100 g / 120 kcal, created during the
  stage-0021 device pass) deleted from the Food page by the user.

To finish the duplicate consolidation, the two historical entries
still titled with the deleted names were renamed onto the surviving
canonical names (values untouched): «паштет 20 г» (Dec 14, 60 kcal) →
**паштет с индейкой**, «отбивная из индейки жареная 100 г» (Dec 16,
165 kcal) → **индейка жареная**. Final invariant: the 17 distinct
entry titles now EXACTLY match the 17 library names — every historical
entry references a product that exists in «Мои продукты».

### Stage gate

- `pnpm --filter @mentat/db typecheck` — exit 0
- `apps/next` `tsc --noEmit` — exit 0 (no ESLint config in that app)
- `apps/expo` `tsc --noEmit` — exit 0 (after adding `/food/foods` to
  the gitignored `.expo/types/router.d.ts` typed-route cache)
- `npx eslint` on all 11 changed expo files — exit 0
- APK rebuild (release, arm64-only) + full device pass on the Galaxy A56
  (see above) — all acceptance criteria verified on-device.
