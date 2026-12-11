# Stage 0005 — Execution Log

> Live log. Append while working: what was done, key decisions, gotchas.
> Keep it factual and reproducible: commands, file paths, versions, results.

## 2026-12-12

- Planning recon on the live preview
  (https://gluestack.io/preview/transaction-history, RN-Web, 393×852) via a
  headless Chromium (chrome-devtools MCP): a11y tree, DOM geometry, computed
  styles in **both themes** (`?theme=dark` / `?theme=light`), and all
  interaction states. Raw captures saved to `/tmp/opencode/tx-*.json`
  (`tx-light.json` = light theme leaves/boxes; `tx-expanded.json` = expanded
  row; `tx-chips2.json` = chip states; `tx-dom.json`/`tx-dom2.json` = header /
  stat card / search / tile structure; `tx-dark-extra.json` = dark chip /
  hint values). Appendix A in `task.md` is the distilled result.
- gluestack MCP: `search_patterns` → `transaction-history` = **Pro** screen;
  `get_pattern` refused (Hobby plan) → reconstruction from the live preview,
  same approach as stage 0004.
- Interaction states recorded in the preview:
  - Row tap → expands a detail card (Date / Paid with / Reference / Note +
    Split / Repeat half-width buttons + centered "Report a problem").
  - Chip tap → single-select filter; hint "Tap to filter" → "Food · 26%";
    list + sticky day totals recomputed (Today −$6.40, Yesterday −$178.64,
    Sat Nov 21 −$14.80, Thu Nov 12 −$72.18); tap again → resets.
  - Tabs All/Income/Expenses filter rows; empty day groups disappear.
  - Search matches names and category words ("Linen" → 2, "Groceries" → 2),
    combined with the tab.
  - Prev/Next month switch: October 2026 has its own stats
    ($4,335.00 / $962.11) and one row (Wed, Oct 28, −$94.12); stat numbers
    count-animate on month change; Next month is disabled on the current
    month.
  - Back, Export, Split, Repeat, Report a problem: **no-ops** in the preview
    (no navigation, no network request, no visible state change) → stubbed
    with the app's "coming soon" alert (stage-3 convention).
- Reference layout facts worth remembering (beyond appendix A):
  - The whole body (stat cards → list) scrolls; only the header is fixed.
    Day-group headers are `position: sticky`, 40 px, page-bg coloured →
    implemented with `stickyHeaderIndices` (see gotcha below).
  - Category chip row is centred, 67 px chips with no gap.
  - Amounts in the reference use U+2212 for minus ("−$57.80") and "+" for
    income; income amounts are green, expense amounts strong colour.
  - Day totals are the **net** of the visible rows (income +, expense −),
    shown in muted colour regardless of sign.
- Device prep (user request, before the work started): Galaxy A56
  (adb `R5GL33BX2PZ`) set to manual brightness 10/255 +
  `screen_off_timeout 2147483647` + `stay_on_while_plugged_in 15` so the
  screen stays on but glows dimly while the user sleeps. **Originals to
  restore at the end:** `screen_brightness 255`,
  `screen_brightness_mode 0`, `screen_off_timeout 300000`; then lock the
  screen (`input keyevent 26`).
- **Gotcha — `stickyHeaderIndices` moved in RN 0.88 / Expo SDK 58:** it is no
  longer a FlatList prop; it lives on `ScrollView` (`ScrollView.js` /
  `ScrollViewStickyHeader.js`) and docks **whole direct children** (the child
  at the given index is wrapped in a sticky-header container). The
  transaction list is therefore a plain `ScrollView` with static children
  `[top block, day-header₀, rows₀, day-header₁, rows₁, …]` and
  `stickyHeaderIndices = [1, 3, 5, …]`. Each day header is a 40-px opaque
  page-bg `View` → behaves like the reference's `position: sticky` group
  headers. (FlatList was not used at all: the list is short and fully
  re-rendered on filter changes.)
- Implementation:
  - `src/components/patterns/transaction-history.tsx` (single file, ~1350
    lines): `usePalette()` (reference's own light/dark values, keyed on
    `useAppScheme()`), `useFmt()` (locale-aware money/date formatters, en
    `$4,676.00` / ru `4 676,00 $`; signed amounts use the reference's U+2212
    minus via `makeSigned`), `useCountUp` (rAF, cubic ease-out, 700 ms —
    replays on month switch), types `Tx`/`MonthData`/`Category`/`Tab`,
    `TILES` (merchant colour + lucide icon map), `NOV_TXS` (22 rows) /
    `OCT_TXS` (1 row) sample data, `SAMPLE` months, exported `Data`/`Actions`
    contract (stage-4 convention; unwired actions → "coming soon" alert).
    Layout components: header (Back/Export circles, month switcher with
    disabled chevrons, hairline), `TopBlock` (stat cards, category card +
    chips, search `GInput`, `GTabs` with sliding pill), `StatCard` (count-up
    amount, tint icon tile, delta row), `DayHeader` (sticky), `DayCard`
    (grouped rows in a 22-r card), `TxRow` (44-px tile / person circle +
    name / meta / signed amount / Pending/Refund badge; tap → expand,
    `accessibilityState.expanded`), `TxDetail` (Date / Paid with / Reference
    / Note panel + Split/Repeat half buttons + centered "Report a problem",
    `FadeInDown` 180 ms). Filtering: tab (income/expenses sign filter),
    category chip (single-select, recomputes day nets), search (name + meta
    word + badge word, case-insensitive, AND-combined); empty day groups
    disappear. Month switch re-mounts the body via `key={month.id}` (scroll
    resets to top, count-ups replay) and resets filters.
  - `src/i18n/translations.ts`: 49 new `money_*` keys in ru + en (months,
    stat labels, "vs Oct"/"vs Sep", category names, tabs, meta words,
    badges, detail labels, stub labels).
  - `src/app/(tabs)/money.tsx`: body replaced by
    `<TransactionHistoryPattern />`; all old local-CRUD code and imports
    removed from that file (route file and `(tabs)/_layout.tsx` untouched;
    the local `money` table is untouched and the Home tab's card still reads
    it).
  - `docs/README.md`: 0005 registered as `in progress`.
- Verification (static): `npx tsc --noEmit` clean; `npx expo lint` 0
  problems (3 `react-hooks/exhaustive-deps` warnings fixed by moving the
  split/repeat/report handlers into `useCallback` with the destructured
  action props as deps).
- Device pass round 1 (first APK, Galaxy A56, app state ru + dark — the
  app's Settings showed language «Русский», theme «Тёмная»; restored at the
  end of testing):
  - Money tab renders the full screen: header (Назад / Активность /
    Экспортировать выписку за Ноябрь 2026 / Ноябрь 2026 + disabled
    «Следующий месяц»), stat cards «Доходы 4 676,00 $ · 7,9% к окт.» /
    «Расходы 1 054,15 $ · 9,6% к окт.», category card (272/222/193/143/223 $
    chips, «Для фильтра»), search, tabs (Все selected), day groups
    Сегодня −57,80 $ / Вчера −133,39 $ with rows, badges (Ожидает on Loop
    Transit), person tile «MC».
  - Row expand (Maya Chen): Дата «пт, 27 нояб. · 1:24 PM», Оплата
    «Everyday •••• 4821», Номер операции «WL-1127-6729», Заметка «Сплит за
    ужином», buttons Разделить / Повторить (half-width) + «Сообщить о
    проблеме».
  - Category filter: «Еда» → hint «Еда · 26%», list = Corner Roastery /
    Osteria Lucca + Fieldnotes Market / (Sat 21) Blue Door Cafe…, day nets
    −6,40 / −178,64 / −14,80 / −72,18 (all match the reference); tap again →
    resets to «Для фильтра». «Транспорт» → 21%, 3 days, correct nets.
  - Tabs: «Доходы» → income rows only, «Сегодня» group disappears, day nets
    «+64,00 $» / «+4 250,00 $» / «+42,00 $».
  - Search «Linen» → exactly 2 rows (Возврат +42,00 $ with Возврат badge;
    Одежда −128,99 $), combined with the active tab.
- Bugs found in round 1 and fixed (rebuild in progress):
  1. **Month navigation direction inverted.** `months` is ordered
     newest-first ([Nov, Oct]) but Prev/Next assumed chronological order →
     on November «Предыдущий месяц» was disabled and «Следующий» disabled.
     Fix: Prev = monthIdx + 1 (older), Next = monthIdx − 1 (newer);
     `canPrev = monthIdx < length − 1`; `canNext = !month.current &&
     monthIdx > 0`. Documented in the `Data` contract (months newest first).
  2. **Report button wrapped to 3 lines.** `GButton size="icon"` pins
     `w-9` (36 px) and the className only overrode the height → «Сообщить о
     проблеме» wrapped. Fix: `size="sm"` (h-8 px-3, auto width) +
     `self-center`.
  3. Search field a11y label was the default «Input Field» → added
     `accessibilityLabel={t("money_search")}` to `GInputField`.
- **Gotcha — the stage-4 `png-sample.js` `avg` command is broken** (decoded
  pixels wrong: reported `#000000` where the screen actually had `#171717`).
  Wrote `/tmp/opencode/png-exact.js` (unquantized region colour histograms)
  and used it for all exact colour asserts; `dist` (quantized) was fine for
  "which colours are present".
- Device pass round 2 (APK with the fixes, ru + dark unless noted):
  - **Month navigation verified:** Nov → «Предыдущий месяц» enabled →
    October 2026 (Доходы $4,335.00 · 1.5% к сент.; Расходы $962.11 · 24.1%
    к сент.; chips 174/67/543/150/28; one row «ср, 28 окт.» Fieldnotes
    Market, Продукты · 6:02 PM, −94,12 $; Prev disabled, Next enabled) →
    back to November (Next disabled on the current month, stat count-up
    replays). Export a11y label follows the month.
  - **Stub alerts verified:** Export and Report a problem → dialog
    «Ментат / Скоро будет / OK» (the stub bug from round 1 is fixed).
  - **Report button** renders one line, centered (398×52 px text box).
  - **Sticky day headers verified:** scrolling past «Сегодня» leaves
    «Вчера» docked at the top of the scroll area (y≈404) while its rows
    scroll under it; «Сегодня» disappears. Day nets all correct (−133,39 /
    +4 175,80 / +11,00 / −129,99).
  - **Dark palette pixel-verified (exact):** pageBg #000000, card #171717,
    tab bar #141416, pill #2E2E33, person tile #222225, strong #FAFAFA,
    muted #8A8A8F, green #34D399, red #FF6B6B, pending text #FBBF24 on bg
    rgb(58,44,21) (= exact blend of rgba(245,158,11,.16) over #171717), stat
    icon tint rgb(28,51,43).
  - **Light palette pixel-verified** (theme switched to «Светлая» in the
    app's Settings): pageBg #F5F5F5, card #FFFFFF, tab bar #E6E6E9, pill
    #FFFFFF, green #059669, red #E5484D, pending text #B45309 on bg
    rgb(253,239,216), icon tint rgb(220,240,234), person tile #F4F4F5,
    strong #0A0A0A.
  - **English verified** (language switched to English in Settings):
    Activity / November 2026 / Money in $4,676.00 / 7.9% vs Oct / Money out
    $1,054.15 / Spending by category / Tap to filter / $272 Food … / Search
    transactions / All / Income / Expenses / Today −$57.80 / Yesterday
    −$133.39 / Sent · 1:24 PM / Pending / Wed, Nov 25 / Fri, Nov 27 · 1:24
    PM / Paid with / Reference / Note / Dinner split / Split / Repeat /
    Report a problem. en+dark spot-checked (pageBg #000000, card #171717).
  - **Regression:** Home tab money card still shows «Сегодня, −10.00» from
    the local `money` table (unchanged, still in the DB).
- **User settings restored** on the device after testing: language Русский,
  theme Тёмная (both were the user's original values read from the app's
  Settings before the matrix testing).
- **Phone restored** (user's sleeping-device request):
  `screen_brightness 255`, `screen_off_timeout 300000`, screen locked
  (`input keyevent 26`). The dim `brightness 10` / no-sleep / stay-on values
  applied at the start of the stage are gone.
