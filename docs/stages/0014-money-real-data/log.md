# Stage 0014 — Execution Log

> Live log. Append while working: what was done, key decisions, gotchas.
> Keep it factual and reproducible: commands, file paths, versions, results.

## 2026-12-15

- Stage started. Money tab = stage-0005 reconstructed gluestack
  "Transaction history" pattern on sample data
  (`apps/expo/src/components/patterns/transaction-history.tsx` rendered
  as-is by `apps/expo/src/app/(tabs)/money.tsx`).
- Stage docs created (`docs/stages/0014-money-real-data/{task,log,summary}.md`),
  registered in `docs/README.md` (status: in progress).
- **Shared schema** (`packages/db/src/schema.ts`): `money_entries` gained
  `category` (enum food|transport|shopping|bills|other, NOT NULL DEFAULT
  'other') + `note` (nullable). `MoneyCategory` type exported.
  - Server migration: `pnpm --filter @mentat/db db:generate` →
    `packages/db/src/migrations/0006_outgoing_mordo.sql` (two
    `ALTER TABLE … ADD` — data-preserving).
  - Mobile migration: `pnpm migrations` in apps/expo →
    `apps/expo/drizzle/0005_omniscient_toad.sql` (identical SQL) +
    `src/db/migrations.gen.ts` regenerated (6 migrations).
- **`packages/db/src/schemas.ts`**: `moneyCreateSchema` /
  `moneyUpdateSchema` gain optional `category` + `note`.
- **Server routes**:
  - `apps/next/app/api/sync/route.ts` — `moneyRow` zod schema gains
    `category` (enum, `.default("other")`) + `note`
    (`.nullable().default(null)`). Defaults keep pre-0014 client payloads
    valid (verified by E2E, see below).
  - `apps/next/app/api/money/route.ts` POST + `apps/next/app/api/money/[id]/route.ts`
    PATCH pass `category` / `note` through.
- **AI parser** (`packages/ai/src/index.ts`): money branch of `ParsedAction`
  gains `category` (optional enum; consumers default to "other").
  RULES_RU / RULES_EN describe the five categories.
  Decision: optional (not required) in the schema — structured outputs
  are more reliable when the field can be absent.
- **Mobile data layer**: `apps/expo/src/data/local.ts`
  `createMoney/updateMoney` accept `category` (default "other") + `note`;
  `apps/expo/src/data/actions.ts` `applyActions` passes
  `action.category ?? "other"` into `createMoney`.
- **Pattern rework IN PLACE** (`apps/expo/src/components/patterns/
  transaction-history.tsx`, full rewrite):
  - `rowsToData(entries, today)` — month blocks from rows (newest first):
    Money in / Out, % vs the previous calendar month (null when the
    previous month has no rows of that kind → the stat card hides the
    delta line), per-category expense totals, txs sorted date desc +
    createdAt desc. `Data` also carries `currentMonthId` + `todayIso`.
  - Sample data (`NOV_TXS` / `OCT_TXS` / `SAMPLE_MONTHS`) removed;
    `data` prop is now REQUIRED (no standalone sample mode).
  - Month stepper walks calendar months via `prevMonthId` / `nextMonthId`
    ("YYYY-MM" string math); "next" disabled on the current month;
    "previous" unlimited. Month labels are dynamic locale month-year
    (`fmt.monthLabel("2026-12")` → "декабрь 2026" — the ru " г." suffix
    is stripped; "December 2026" in en).
  - Row tile = category icon (food → UtensilsCrossed, transport → Bus,
    shopping → ShoppingCart, bills → Zap, other → Receipt) over a
    deterministic colour from the title (djb2-style hash → 8-colour
    reference palette). The hardcoded `TILES` merchant map and the
    `PersonTile` are gone.
  - Meta line "category · HH:MM": `createdAt` is parsed from BOTH shapes
    (client ISO "…Z" and server SQLite `datetime('now')` "YYYY-MM-DD
    HH:MM:SS" = UTC) via `parseDbDate`; the LOCAL time is shown only when
    the entry was created on its own date (`localIso(created) === iso`) —
    backdated rows show the category only.
  - Expanded card = date + category + note (when set) + **Edit** (opens
    the sheet prefilled) + **Delete** (two-tap confirm: the second tap
    fires; `TxDetail` unmounts on collapse, which disarms the state).
    Split / Repeat / Report, pending/refund badges, "payment instrument"
    / "reference" lines and the fake card string are removed. The header
    export button stays a "coming soon" stub.
  - **Add flow**: circular "+" button (bottom-right, `pal.card` +
    hairline border) → `MoneySheet` on a local `Sheet` shell (the
    gluestack Overlay + Reanimated spring + pan-to-dismiss idiom copied
    from the Food pattern; Food's `pal.track` grabber colour replaced
    with `pal.faint`). Sheet fields: expense/income toggle (red/green
    tinted when active), name, amount (decimal-pad, accepts "." and ","),
    five category chips (single-select), optional note (multiline,
    max 120). Date = today (add) / the entry's own date (edit).
    Double-submit guard = synchronous `submittedRef` check (stage-0008
    convention). While the IME is up the sheet lifts its bottom edge to
    the keyboard top (`keyboardDidShow` → `endCoordinates.screenY`, the
    stage-0006 convention; the list is wrapped in a
    KeyboardAvoidingView with behavior "height" for Android 15+
    edge-to-edge).
  - Kept unchanged: stat cards with count-up (replay on month switch via
    `key={month.id}` remount), search box, All/Income/Expenses tabs, day
    groups with sticky day headers + signed day totals, empty state.
  - Layout gotcha found pre-emptively: the reference's category card has
    a fixed 123 px height and five 67 px chips — on a ~360 dp wide
    screen the chips wrap to two rows and clip. Fixed: content-height
    card + 62 px chips + 4 px gap.
- **Route wiring** (`apps/expo/src/app/(tabs)/money.tsx`, rewritten):
  react-query `["money", userId]` → `listMoney` →
  `rowsToData(entries, today)` (memo dep on `useToday()` — midnight
  rollover re-anchors the current month, stage-0012 convention) →
  `TransactionHistoryPattern data on`; `onAdd/onUpdate/onDelete` →
  `createMoney/updateMoney/deleteMoney` + `qc.invalidateQueries()`.
- **i18n** (`apps/expo/src/i18n/translations.ts`, ru + en): added
  `money_add`, `money_edit_title`, `money_category`, `money_name_ph`,
  `money_note_ph`, `money_delete_confirm`, `money_vs_prev` ("к {m}" /
  "vs {m}"). Removed sample-only keys: `money_month_nov/oct`,
  `money_vs_oct/sep`, `money_sent/received`, `money_returned_item`,
  `money_pending/refund`, all 16 `money_meta_*`, `money_paid_with`,
  `money_reference`, `money_split/repeat/report`, `money_card_everyday`,
  `money_cash`, `money_note_dinner_split`.
- **Checks**: `pnpm --filter @mentat/db typecheck`,
  `pnpm --filter mentat-mobile typecheck`, `tsc --noEmit` (apps/next) —
  all clean on the first pass. `npx expo lint`: 1 warning
  (`StatCard` declared an unused `t` after `vsLabel` became a prop) —
  fixed; re-run clean.
- **Backend restart** (migration application): killed the detached
  `pnpm dev` session (pgid 11784 — the ASR python child outlived the
  TERM to the group and had to be killed separately) and relaunched per
  OPS.md (`setsid nohup pnpm dev > /tmp/mentat-dev.log 2>&1 &`).
  Migration 0006 applied at first DB access; the 2 legacy rows survive
  with `category='other'`, `note=NULL`.
- **Sync E2E** (as the demo user, script `/tmp/opencode/e2e-money-sync.sh`):
  - push a row WITH category+note → `applied.money: 1`;
  - push an OLD-CLIENT row WITHOUT category/note → accepted,
    `category="other"` / `note=null` defaults applied (pull verified);
  - LWW: a stale `updatedAt` push of the same id is rejected — the pull
    still shows the fresh row ("E2E кофе", category food, note "e2e
    note");
  - `deletes.money` removes both e2e rows; pull shows none left.
  - Gotcha: the first script version died with `UID: readonly variable`
    (bash built-in) and a multi-line-quoted-JSON syntax error — rewritten
    with single-line `printf` payloads.
- **AI parse E2E** (`POST /api/ai/parse`, demo token):
  - "купил кофе за 250" → money, purchase, **category food**, 25000 cps
    (title came back as "coffee" — the model's existing ru-title
    slip, pre-0014 behaviour, out of scope);
  - "оплатил интернет за 800 рублей" → expense, **bills**, 80000 cps;
  - "купил билеты в театр за 1200" → purchase, **other**, 120000 cps;
  - "получил зарплату 85000" → **income**, other, 8500000 cps.
- **`ai-chat.tsx`** (added mid-stage): `actionDetail` for money actions
  now includes the parsed category ("250 · Еда · …") so the user sees
  the LLM's classification on the confirmation card before tapping
  confirm.
- **First APK build + first device dump** (ru, dark, current theme on
  the A56): the screen is correct on real data — Расходы "220,00 $"
  (210 + 10), Доходы "0,00 $", chip "Другое 220 $", day groups
  "пт, 11 дек." −10,00 $ / "чт, 10 дек." −210,00 $, "next month"
  disabled on December 2026. The time rule works on-device:
  "параллель 2" shows "Другое · 11:55" (created on its own date),
  "Coffee" shows "Другое" only (created 2026-12-10 22:12 UTC =
  2026-12-11 01:12 local — NOT on its own date). Category chips wrap
  4+1 on the ~360 dp screen — the content-height card fix prevents
  clipping.
- **Bug found on-device: month label "декабрь 2026 г."** — the stepper
  title (and the export button's a11y label) kept the ru " г." suffix.
  Root cause: the original code did `toLocaleDateString("ru-RU",
  {month: "long", year: "numeric"})` and stripped the suffix with
  `/ г\.$/` (literal regular space). Node's ICU emits a regular space,
  so the Node check passed — but Android's ICU writes " г." after a
  **no-break space** (U+00A0), which the regex does not match. Fix:
  stop stripping and build the label from parts —
  `toLocaleDateString(tag, {month: "long"}) + " " + year` →
  "декабрь 2026" / "December 2026", deterministic in both locales,
  no engine-dependent string surgery.
- **First APK also missed the `ai-chat.tsx` edit** (the build started
  before it landed). Verified via the Hermes bundle string table
  (unique-literal count of the `money_cat_` prefix: 6 = the five
  category keys + `money_cat_spend`; a template-literal "money_cat_"
  would make 7). Killed the first build mid-flight and relaunched a
  single incremental rebuild containing both fixes.
- **`task.md` updated** to match the executed decisions: the add sheet
  has NO date field (date = today; backdating via voice), the tile
  palette is the reference's 8-colour set (not a med-glyph convention),
  the i18n key list, and the ai-chat category-in-card addition.
- **Sheet close-animation fix (found by code review while the build ran):**
  the Food sheet has a FIXED height (62 % of the screen), so unmounting
  its content at close time is invisible. The Money sheet is
  content-sized, and it unmounted header + children the moment `open`
  flipped to false — the container would collapse to the grabber during
  the 420 ms exit spring (a "shrink" instead of a slide-out). Fix:
  render the sheet content unconditionally (`header={<View…>…}` /
  children without the `open ? (…) : null` gates); while the sheet is
  closed it is either unmounted entirely (`mounted=false → null`) or
  off-screen mid-exit, so nothing is ever visible when it shouldn't be.
- **APK bundle verification saga (two gotchas, one lesson):**
  1. *Hermes does not store template-literal prefixes as bare string
     literals.* To verify "is edit X in the bundle?" I counted
     occurrences of the `money_cat_` byte prefix in
     `index.android.bundle` (expecting the ai-chat template-literal
     `"money_cat_" + action.category` to add a 7th unique literal). It
     stayed at 6 — and so did the `money_tab_` prefix for the
     `t(\`money_tab_${k}\`)` template that demonstrably works on-device
     (the tabs rendered). Hermes keeps template-literal parts in a
     representation invisible to a raw byte scan. **Do not verify
     bundle contents by string counting.**
  2. *The reliable tool is the sourcemap.* The release build writes
     `app/build/intermediates/sourcemaps/react/release/
     index.android.bundle.packager.map` — a 5140-section concat map whose
     `sourcesContent` carries the exact source each module was bundled
     from. Grepping it settles inclusion definitively.
  3. *Metro reads sources mid-run — a race with live edits.* The clean
     rebuild's bundle (written 21:04:24) contained the monthLabel fix
     and the ai-chat line but NOT the sheet-gate fix, because the file
     was saved at 21:04:06, during the 39 s Metro pass. Lesson: no
     source edits while a bundle pass is in flight; verify via the
     sourcemap after the build, before installing.
- **Build #3 (final) relaunched** with all three fixes on disk; no
  further edits in flight. Metro's transform cache from build #2's
  clean run makes the re-bundle fast (only the one changed module is
  re-transformed).
- **APK #3 verified + installed** (`android/app/build/outputs/apk/release/
  app-release.apk`, 44 669 844 bytes, 21:12 MSK). Inclusion of all three
  fixes confirmed in the release sourcemap's `sourcesContent`
  (`app/build/intermediates/sourcemaps/react/release/
  index.android.bundle.packager.map`): the sheet header ternary is gone,
  no leftover `) : null}`, the monthLabel parts-based comment present +
  the old suffix-stripping regex absent, the ai-chat category line
  present.
- **Device pass, ru + dark (Galaxy A56, adb `R5GL33BX2PZ`):**
  - Month label "декабрь 2026" ✓ (NBSP fix works on-device); export
    button's a11y label "Экспортировать выписку за декабрь 2026" clean;
    "next month" disabled on the current month ✓.
  - Stats correct on real data: Расходы "220,00 $" (210 + 10),
    Доходы "0,00 $", chip "Другое 220 $"; day groups "пт, 11 дек."
    −10,00 $ / "чт, 10 дек." −210,00 $ ✓.
  - **ADD flow end-to-end**: FAB → sheet ("Новая операция", toggle,
    "Другое" preselected, "Добавить" disabled on the empty form) → the
    IME lifts the sheet to the screen top (full form visible above the
    keyboard) → name "Обед", amount "25,50" (comma decimal accepted),
    chip "Еда", note "с коллегами" → submit → row "Обед, −25,50 $,
    Еда · 21:14" in the "Сегодня" group, Расходы → 245,50 $, chip
    "Еда 26 $" ✓.
  - **Expanded card**: "Дата" = "вт, 15 дек. · 21:14", "Категория" =
    "Еда", "Заметка" = "с коллегами" ✓. The first dump lacked
    "Изменить"/"Удалить" — the expanded card pushed them below the fold
    (y≈2153, behind the tab bar); Android's a11y tree omits
    off-viewport elements, so a swipe-up made them appear.
  - **EDIT flow**: "Изменить" → sheet prefilled (name "Обед", amount
    "25,5", chip "Еда", note) → amount → "30", category → "Покупки" →
    save → row "Обед, −30,00 $, Покупки · 21:14", chip "Покупки 30 $",
    card category "Покупки", note preserved ✓. First tap attempt failed
    (see gotcha below); the single-batch expand→swipe→tap worked.
  - **Server sync of add + edit** (sqlite3 on `apps/next/data/mentat.db`):
    after add `Обед|2550|expense|food|с коллегами|2026-12-15`; after the
    edit tick `Обед|3000|shopping`. The update landed on the next
    30 s sync tick (PUT+GET pairs visible in `/tmp/mentat-dev.log`);
    intermediate checks that still showed the old state simply ran
    between ticks — not a bug.
  - **DELETE flow**: two-tap confirm verified — "Удалить" changes to
    "Точно удалить?" after the first tap, the second tap removes the
    row; Расходы back to 220,00 $, chips reset ✓. Row gone from the
    server DB after the delete tick.
  - **Month stepper**: "←" → "ноябрь 2026" empty state (stats 0,00 $
    both, all chips 0 $, "Пока пусто", "Следующий месяц" ENABLED);
    "→" back to "декабрь 2026" ("next" disabled again, rows restored) ✓.
  - **Tabs**: "Доходы" → "Пока пусто", no rows ✓; "Расходы" → both rows
    ✓; "Все" restores ✓.
  - **Category chip filter**: tapping "Еда" (zero food rows in
    December) empties the list and the stat card shows the "Еда · %"
    hint; tapping again restores the rows ✓.
  - **Search**: "coffee" filters to the "Coffee" row only ("параллель 2"
    hidden; the result sat below the keyboard-shrunk viewport fold and
    needed a list swipe to see it in the dump) ✓; clearing restores.
  - **Income path + Home card**: added "Тест доход" 15 $ via the
    sheet's "Доход" toggle → Money "Доходы" = 15,00 $; Home tab's
    "Сегодня" card shows 15.00 ✓. Deleted afterwards (two-tap) →
    Доходы 0,00 $, row gone from the server DB ✓ (test data cleaned).
- **4-combo pass (ru/en × dark/light)** via Settings (theme segment
  "Системная/Светлая/Тёмная", locale = immediate toggle on the "Язык"
  row — no picker):
  - **ru + light**: ru labels + layout intact on the Money tab ✓.
  - **en + light**: "Activity" header, "December 2026" (the en label has
    no suffix issue), "Money in $0.00" / "Money out $220.00" (en `$X.XX`
    formatting), "Spending by category" + "Tap to filter", chips
    Food/Transport/Shopping/Bills/Other, tabs All/Income/Expenses, day
    groups "Fri, Dec 11" / "Thu, Dec 10", row meta "Other · 11:55 AM"
    (12-hour + AM in en ✓), "Coffee" category-only ✓.
  - **en + dark**: identical en UI ✓.
  - Add sheet in en: "New transaction", Expense/Income, "Other"
    preselected, "Add" disabled on empty form ✓. Tab bar localized
    (Home/Tasks/Money/Health/Food/Settings) ✓.
  - **Restored ru + dark** afterwards (acceptance criterion) ✓.
- **AI voice on-device verification SKIPPED** (verification gap, recorded
  per the stage plan): the AI chat composer is `editable={false}` in v1
  (typed phrases are an explicit follow-up task per the code comment in
  `ai-chat.tsx`), voice input is mic-only, and the dev machine has no TTS
  tooling (no espeak/gtts) → an audio loopback is not feasible. AI
  category classification was instead verified via the `/api/ai/parse`
  E2E (above) + the category line on the ai-chat confirmation card
  (code + bundle inclusion verified).
- **mobile-mcp gotchas hit on-device**:
  1. Android's a11y tree omits off-viewport elements — buttons scrolled
     below the fold simply do not exist in the dump; swipe before
     tapping.
  2. Stale coordinates between calls: the Money list can be back at its
     default scroll position by the time the next tap lands, so a tap at
     a previously-seen button y hit the ROW instead (toggling the
     detail collapsed). The reliable pattern is one
     `mobile_batch_commands` call: expand → delay → swipe → delay → tap
     → `listElementsAtEnd: true`.
  3. With the IME up, the list viewport shrinks; results below the
     keyboard are absent from the dump even though they exist in the UI.
- **Food tab cross-check (user request mid-pass, ru + dark)**: added
  "спагетти" 210 г through the Food add sheet (name prefilled by the
  "НЕДАВНИЕ" chip, grams typed) → server AI estimate 210 ккал /
  P 8,4 / C 37,8 / F 2,2 → row "спагетти, 210 г, 210 ккал" (21:24),
  totals 1 819 → 2 029 ккал, 12 → 13 позиций; row landed in the server
  DB (`food_entries`: `спагетти|210.0|210|8.4|37.8|2.2`). Confirms the
  stage-0014 changes left the Food tab and the shared sync engine
  untouched. (This is real user data, not test residue.)
- **User feedback fix (post-device-pass, recorded during stage-0015
  work): category chips must fit on ONE row.** The stage-0014 layout
  accepted the reference's wrap (fixed 62 dp chips + content-height
  card) because the reference's fixed-height card would clip them — but
  on the A56 (360 dp wide; the chip row has 288 dp = 360 − 40 screen
  margin − 32 card padding) five 62 dp chips + four 4 dp gaps = 326 dp >
  288 dp, so the fifth chip ("Другое") sat alone on a second row, which
  the user found wrong. Fix: chips are now `flex: 1` (equal share of
  the row, ~54 dp each on the A56) and the container lost
  `flex-wrap` / `justify-center` — all five always share one row.
  The longest ru label ("Транспорт", ~54 logical px at 11.5 px) fits
  the ~54.4 dp chip with a hair to spare. Verified on-device in APK #5
  (stage-0015 build): all five chips share one row on the A56 Money
  tab (equal-width, all at y=859).
