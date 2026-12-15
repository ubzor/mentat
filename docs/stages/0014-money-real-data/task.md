# Stage 0014: Money tab on real data — category-aware transaction list, add/edit/delete + AI category (mobile)

**Status:** done (2026-12-15)
**Started:** 2026-12-15

## 1. Goal

Turn the mobile **Money** ("Деньги") tab from the stage-0005
sample-data "Transaction history" pattern into a working feature on
**real data**: the user's actual `money_entries` (created on the phone,
on the web, or via voice/text AI input) grouped by month with the
reference screen's structure — money in/out stat cards with month-over-
month delta, category chips with filtering, search, All/Income/Expenses
tabs, day groups with sticky headers and row expansion. The tab gets a
manual **add** flow ("+" button → bottom sheet: name, amount,
expense/income, category, note — no date field: date = today,
backdating is done via voice input) and per-row **edit/delete** from
the expanded card. The LLM phrase parser (stage-0010 voice path)
classifies the category of money actions.

## 2. Scope

- In:
  - **Shared schema** (`packages/db/src/schema.ts`): `money_entries`
    gains `category` (enum `food | transport | shopping | bills |
    other`, NOT NULL DEFAULT 'other' — legacy rows become "other") and
    `note` (nullable text). `MoneyCategory` type exported.
  - **Migrations in BOTH lineages**: server
    (`packages/db/src/migrations`, auto-applied at next `pnpm dev`
    startup) and mobile (`apps/expo/drizzle` →
    `src/db/migrations.gen.ts`, applied at app start by the runtime
    migration runner in `src/db/index.ts`).
  - **Server sync API** (`apps/next/app/api/sync/route.ts`):
    `moneyRow` zod schema gains `category` (enum) + `note`
    (nullable string). `/api/sync/all` returns the new columns
    automatically (drizzle select).
  - **`packages/db/src/schemas.ts`**: `moneyCreateSchema` /
    `moneyUpdateSchema` gain optional `category` + `note` (the web
    `/api/money` routes accept them; the web UI itself is untouched and
    keeps sending without them → defaults).
  - **AI phrase parser** (`packages/ai/src/index.ts`): the money branch
    of `ParsedAction` gains `category` (optional enum; consumers
    default to "other"); RULES_RU / RULES_EN describe the five
    categories in one line each. `apps/expo/src/components/ai-chat.tsx`:
    the action confirmation card shows the parsed category for money
    actions (the user can check the LLM's classification before
    confirming).
  - **Mobile data layer** (`apps/expo/src/data/local.ts`):
    `createMoney` / `updateMoney` accept `category` (default "other")
    and `note`. `apps/expo/src/data/actions.ts`: `applyActions` passes
    `action.category ?? "other"` into `createMoney` (voice/text AI
    money rows land in the right category).
  - **Pattern rework IN PLACE** (stage-0006 precedent with
    `nutrition-log.tsx`) —
    `apps/expo/src/components/patterns/transaction-history.tsx`:
    - `rowsToData(entries, today)` maps local `money_entries` rows into
      month blocks (newest first): Money in / Money out totals,
      month-over-month % (hidden when the previous month has no rows of
      that kind), per-category expense totals.
    - Month stepper navigates calendar months (±1); "next" disabled on
      the current month; month labels are dynamic locale month-year
      ("декабрь 2026" / "December 2026"), the sample "November 2026"
      keys are gone. "Today" label for the current day group; the
      window anchor is `useToday()` (midnight rollover, stage 0012).
    - Row tile = category icon (food → UtensilsCrossed, transport →
      Bus, shopping → ShoppingCart, bills → Zap, other → Receipt) + a
      deterministic colour from the entry title (hash → the
      reference's 8-colour merchant-tile palette). The hardcoded
      merchant-name TILES map and the person-tile are removed.
    - Row meta line = "category · HH:MM"; the time is the LOCAL clock
      time of `createdAt`, shown only when the entry was created on its
      own `date` (backdated rows show category only — no invented
      time).
    - Expanded card = date + category + note (when set) + **Edit**
      (opens the add sheet prefilled; save = `updateMoney`) + **Delete**
      (two-tap confirm, Food convention → `deleteMoney`).
    - Dropped from the reference reconstruction (no data model behind
      them): pending/refund badges, "payment instrument" / "reference"
      detail lines, the fake everyday-card string, Split/Repeat/Report
      actions. The header export button stays a "coming soon" stub.
    - Kept: stat cards with count-up, category chip card with tap-to-
      filter, search box, All/Income/Expenses tabs, day groups with
      sticky day headers and signed day totals, empty state.
    - **Add flow**: a circular "+" button (bottom-right, screen
      palette) opens a bottom sheet on the Food `Sheet` shell:
      name, amount (main currency units → cents), expense/income
      toggle, five category chips, optional note. No date field —
      date = today (the entry's own date on edit); backdating is
      covered by the voice parser. Save = local-first `createMoney`
      (DB + outbox → server); the row appears in the list immediately.
    - Type "purchase" (web/AI legacy value) renders everywhere as an
      expense (existing convention: Home card, web list, All/Income/
      Expenses tabs treat non-income as outflow).
  - **Route wiring** (`apps/expo/src/app/(tabs)/money.tsx`):
    react-query `["money", userId]` → `listMoney` →
    `rowsToData(entries, today)` → the pattern's `Data`; actions →
    `@/data/local` + `qc.invalidateQueries()` (same structure as
    `food.tsx`). Server-pull refresh is covered by the global
    `onDataChanged → invalidateQueries()` in `(tabs)/_layout.tsx`.
  - **i18n** (`apps/expo/src/i18n/translations.ts`, ru + en): new keys
    for the add sheet (name/note placeholders, the edit-title, the
    two-tap delete confirm), the dynamic "vs previous month" label;
    sample-only keys removed (`money_month_nov/oct`, `money_vs_*`,
    `money_meta_*`, `money_pending/refund`, `money_sent/received`,
    `money_returned_item`, `money_paid_with`, `money_reference`,
    `money_split/repeat/report`, `money_card_everyday`, `money_cash`,
    `money_note_dinner_split`).
  - **Checks**: `pnpm --filter mentat-mobile typecheck` +
    `npx expo lint` (apps/expo), `tsc --noEmit` (apps/next),
    `pnpm --filter @mentat/db typecheck`.
- Out (explicitly NOT doing in this stage):
  - **Web UI** — the web client stays untouched; only the sync/CRUD API
    grows (optional fields).
  - **Export** (statement download), Split / Repeat / Report actions,
    recurring operations, pending/refund statuses, currency selection
    (the reference's $ formatting is kept).

## 3. Plan

1. Stage docs from `_template`, register in `docs/README.md`.
2. Shared schema (`money_entries.category` + `note` + types); generate
   the server migration (`pnpm --filter @mentat/db db:generate`) and
   the mobile migration (`pnpm migrations` in apps/expo).
3. `packages/db/src/schemas.ts` (optional category/note in the
   create/update money schemas).
4. Server sync route: `moneyRow` zod schema + (nothing else — pull
   selects whole rows).
5. AI parser: `ParsedAction` money category + RULES_RU/RULES_EN.
6. Mobile data layer: `local.ts` createMoney/updateMoney,
   `actions.ts` applyActions.
7. Rework `transaction-history.tsx` in place (rowsToData, dynamic
   months, category tiles, edit/delete in the expanded card, add sheet
   + FAB).
8. Rewire `money.tsx` (queries → rowsToData → actions → local.ts +
   invalidate).
9. i18n keys (ru + en), sample-key cleanup.
10. Typecheck (expo, web, @mentat/db) + `npx expo lint`; fix.
11. Server restart → migration applied; sync E2E (push/pull round-trip
    with the new columns); the AI parse E2E for a categorized money
    phrase.
12. Release APK (arm64) → device pass on the Galaxy A56
    (mobile-mcp): add/edit/delete, category filter, search, month
    switching, voice category, Home card pickup; ru + en × dark + light.
13. `log.md` + `summary.md`; index status → `done`.

## 4. Acceptance criteria

- [x] The Money tab renders the user's real entries (the 2 legacy rows +
      new ones) grouped by day; month stats and category totals are
      computed correctly from the rows.
- [x] Add flow: an operation appears in the list immediately
      (local-first) and lands in `apps/next/data/mentat.db` with the
      right `category` / `note` within one sync tick.
- [x] Edit (prefilled sheet from the expanded card) updates all fields
      locally + on the server; Delete (two-tap confirm) removes the row
      locally + on the server after sync.
- [x] Filters work on real data: category chips, All/Income/Expenses
      tabs, search; an empty month shows the empty state.
- [x] Voice: a money phrase (e.g. "купил кофе за 250") produces an
      entry with `category = "food"` (E2E via `/api/ai/parse`).
      On-device AI verification skipped (composer `editable={false}` in
      v1 + no TTS tooling on the dev machine) — recorded in log/summary.
- [x] The Home tab's "Сегодня" card accounts for the new rows.
- [x] Legacy rows survive the migrations (verified in the server DB).
- [x] `pnpm --filter mentat-mobile typecheck`, `npx expo lint`
      (apps/expo), `tsc --noEmit` (apps/next), `pnpm --filter
      @mentat/db typecheck` — all clean.
- [x] JS-only release APK (arm64) installs on the Galaxy A56; device
      pass as above (incl. ru/en × dark/light 4-combo); settings
      restored to ru + dark afterwards.
