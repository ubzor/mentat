# Stage 0014 — Final Report

**Completed:** 2026-12-15 (device pass finished the same evening; all
stage changes uncommitted in the working tree — commit only on explicit
user command)

## 1. What was done

The Money tab now runs on the user's real `money_entries` instead of the
stage-0005 sample-data gluestack pattern screen.

- **Schema** (`packages/db/src/schema.ts`): `money_entries` gained
  `category` (enum `food|transport|shopping|bills|other`, NOT NULL
  DEFAULT 'other'; the 2 legacy rows survived the migration as 'other')
  + `note` (nullable text). `MoneyCategory` type exported. Server
  migration `0006_outgoing_mordo.sql` + mobile `0005_omniscient_toad.sql`
  (identical SQL, `migrations.gen.ts` regenerated).
- **Sync + web API compat**: `/api/sync` zod `moneyRow` uses
  `.default("other")` / `.nullable().default(null)` so pre-0014 client
  payloads stay valid; `/api/money` POST/PATCH pass the fields through
  (E2E-verified).
- **AI parser** (`packages/ai/src/index.ts`): money `ParsedAction` gains
  an optional `category` enum; RULES_RU/EN teach the five categories
  ("купил кофе за 250" → food, "оплатил интернет за 800" → bills, …).
- **Mobile data layer** (`apps/expo/src/data/local.ts`, `actions.ts`):
  `createMoney`/`updateMoney` accept `category` + `note`; AI-confirmed
  actions pass `action.category ?? "other"`.
- **Pattern rework in place** (`patterns/transaction-history.tsx`,
  full rewrite): `data` prop REQUIRED (no sample mode);
  `rowsToData(entries, today)` builds month blocks (Money in/out + % vs
  previous calendar month, per-category expense totals, txs); calendar
  month stepper (next disabled at the current month); category-icon row
  tiles with deterministic colour from the title (reference's 8-colour
  palette); meta line "category · HH:MM" (time only when the entry was
  created on its own date); search + All/Income/Expenses tabs + category
  chip filter — final layout after user feedback: the five chips share
   ONE row via `flex: 1` (the initial fixed 62 dp width wrapped the
   fifth chip on ~360 dp screens); sticky day headers with signed
   totals; expanded row card
  (date + category + note + Edit + two-tap Delete); circular "+" FAB →
  `MoneySheet` (Overlay + spring + pan-to-dismiss, Food idiom) with
  expense/income toggle, name, amount (accepts "," and "."), 5 category
  chips, optional note — **no date picker** (date = today; backdating is
  the voice path). Dropped as having no data model: person tiles,
  pending/refund badges, "Оплата"/"Номер операции" detail lines, the
  fake everyday-card string, the hardcoded merchant TILES map, and
  Split/Repeat/Report actions. The header export button stays a
  "coming soon" stub.
- **Route wiring** (`app/(tabs)/money.tsx`): react-query
  `["money", userId]` → `listMoney` → `rowsToData(entries, useToday())`
  → pattern; actions → local-first writes + `qc.invalidateQueries()`.
- **i18n** (ru + en): added `money_add`, `money_edit_title`,
  `money_category`, `money_name_ph`, `money_note_ph`,
  `money_delete_confirm`, `money_vs_prev`; removed all sample-only keys
  (16 `money_meta_*`, pending/refund, paid_with, reference,
  split/repeat/report, card_everyday, …).
- **ai-chat.tsx**: the money action confirmation card shows the parsed
  category so the user can check the LLM's classification before
  confirming.

## 2. Verification

- Typechecks: `pnpm --filter @mentat/db typecheck`,
  `pnpm --filter @mentat/ai typecheck`,
  `pnpm --filter mentat-mobile typecheck`, `tsc --noEmit` (apps/next) —
  all clean. `npx expo lint` (apps/expo) — clean (one unused-var
  warning fixed).
- Migrations: server `0006_outgoing_mordo.sql` applied on backend
  restart (data-preserving `ALTER TABLE … ADD COLUMN` ×2; the 2 legacy
  rows survive with `category='other'`); client
  `0005_omniscient_toad.sql` verified against a simulated pre-0014 local
  DB (old schema + 2 rows → columns added, rows intact).
- Sync E2E (`/tmp/opencode/e2e-money-sync.sh`, demo user): push with
  category+note → applied; old-client payload (no category/note) →
  accepted with defaults; LWW stale-`updatedAt` push rejected (pull
  keeps the fresh row); deletes removed the e2e rows; pull shows
  `category` / `note` on every row.
- Web API E2E: `POST /api/money` with and without category/note (old web
  client → defaults), `PATCH /api/money/:id` switching category — all
  correct; test rows cleaned up.
- AI parse E2E (`POST /api/ai/parse`): "купил кофе за 250" →
  category `food`; "оплатил интернет за 800 рублей" → `bills`;
  "купил билеты в театр за 1200" → `other`; "получил зарплату 85000" →
  `income` + `other`.
- **Device pass (Galaxy A56, JS-only release APK #3, mobile-mcp)** —
  ru + dark: month label "декабрь 2026" (NBSP fix confirmed on-device);
  stats/chips/day groups correct on the 2 real rows; **add** flow
  end-to-end (FAB → sheet → keyboard lift → "Обед" 25,50 $, chip "Еда",
  note "с коллегами" → row + stats + chip update, comma decimal
  accepted); expanded card (date/category/note); **edit** flow (prefilled
  sheet → amount 30, category Покупки → row + chip + card updated);
  **delete** flow (two-tap confirm: "Удалить" → "Точно удалить?" → gone,
  stats revert); month stepper round-trip ("ноябрь 2026" empty state
  with next-enabled → back to December); Доходы/Расходы tabs + empty
  states; category chip filter + reset; search ("coffee" → 1 row);
  income path ("Тест доход" 15 $ → Money Доходы + Home "Сегодня" card,
  then deleted — test data cleaned); **server DB verified after each
  mutation** (add / edit / delete all landed on the next 30 s sync tick).
- **4-combo pass**: ru + dark (full pass above), ru + light,
  en + light, en + dark — Money tab + add sheet correct in all four
  ("December 2026", "Money in/out", `$220.00` en formatting, chips
  Food/Transport/Shopping/Bills/Other, "Fri, Dec 11" day groups,
  "Other · 11:55 AM" meta, localized tab bar). Restored ru + dark
  afterwards.
- **AI voice path NOT verified on-device (gap, rationale recorded)**:
  the chat composer is `editable={false}` in v1 (typed phrases are an
  explicit follow-up task), voice = mic-only, and the dev machine has no
  TTS tooling → loopback infeasible. Classification verified via the
  `/api/ai/parse` E2E + the category line on the confirmation card
  instead.
- **Food tab cross-check** (user request mid-pass): "спагетти 210 г"
  added through the Food sheet → AI estimate (210 ккал), row + totals
  updated, row landed in the server DB — stage changes left Food and
  the shared sync engine working.

## 3. Gotchas worth remembering

- **NBSP in ru month-year suffixes**: Android ICU writes "2026 г."
  after a **no-break space** (U+00A0), Node ICU after a regular space —
  a `/ г\.$/` strip that passed in Node failed on-device. Never strip
  locale-engine-dependent suffixes by regex; assemble month labels from
  parts (`toLocaleDateString(tag, {month:"long"}) + " " + year`).
- **Verifying release bundle contents**: Hermes does NOT store
  template-literal prefixes as bare string literals (byte-counting
  `index.android.bundle` is unreliable). The reliable tool is the
  release sourcemap
  (`app/build/intermediates/sourcemaps/react/release/
  index.android.bundle.packager.map`, `sourcesContent`). And Metro reads
  sources mid-pass — **never edit sources while a bundle pass is in
  flight** (a save during the pass produced a bundle missing that edit).
- **Content-sized bottom sheets must keep content mounted while
  closing**: the Food sheet is fixed-height, so unmounting its content
  at close time is invisible; the Money sheet unmounted header +
  children the moment `open` flipped false → the container collapsed to
  the grabber during the 420 ms exit spring ("shrink" instead of
  slide-out). Fix: render the sheet content unconditionally.
- **Android a11y dumps omit off-viewport elements** (mobile-mcp):
  buttons scrolled below the fold are absent from the tree — swipe up
  before tapping. With the IME up, the list viewport shrinks further.
- **Stale coordinates between mobile-mcp calls**: the list can be back
  at its default scroll position by the time the next tap lands, so a
  tap at a previously-seen button y hits the ROW (collapsing the
  detail) instead of the button. One `mobile_batch_commands` call
  (expand → delay → swipe → delay → tap → `listElementsAtEnd`) is the
  reliable pattern.
- **Sync latency is tick-based (30 s)**: a device mutation lands on the
  server at the next tick (PUT outbox + GET pull pair). "The server
  still shows the old value" right after an edit is normal — check
  after ~30–60 s or count the PUT/GET pairs in the server log.

## 4. Hand-offs

- **Uncommitted working tree**: all stage-0014 changes sit uncommitted
  (repo rule: commit/push only on the user's explicit command). APK #3
  at `apps/expo/android/app/build/outputs/apk/release/app-release.apk`
  matches the tree; the next build should be a no-op content-wise.
- **Export button** (header, Money tab) is still the "coming soon"
  stub — statement export is a candidate follow-up stage.
- **AI voice path on a real device** is untested by necessity (see
  Verification gap). When the typed-phrase composer lands (the
  follow-up task noted in `ai-chat.tsx`), re-verify category
  classification end-to-end on-device.
- **Deferred by design** (out of scope this stage): Split/Repeat/Report
  actions, recurring operations, pending/refund statuses, currency
  selection (reference $ formatting kept), backdating via the add sheet
  (date = today; backdating is the voice path).
- **Demo account state** (`demo@mentat.local`): two legacy rows
  ("Coffee" −210,00 $ 2026-12-10, "параллель 2" −10,00 $ 2026-12-11,
  both `category='other'`) + real user data added on 2026-12-15
  (Food: "спагетти 210 г", 210 ккал). No stage test data left behind.
- **Server LWW compares `updatedAt` as strings**: fine for the
  app's ISO timestamps, but mixed formats (SQLite `datetime('now')`
  "YYYY-MM-DD HH:MM:SS" vs ISO "…Z") compare incorrectly — a latent
  edge if a legacy-format row is ever pushed from a client; noted, not
  fixed (no client writes in the old format).
