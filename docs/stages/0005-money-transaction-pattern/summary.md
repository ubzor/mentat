# Stage 0005 — Final Report

**Completed:** 2026-12-12

## 1. What was done

The mobile **Money** tab (`apps/expo/src/app/(tabs)/money.tsx`) was rebuilt as a
native 1:1 reconstruction of the gluestack **"Transaction history"** reference
(https://gluestack.io/preview/transaction-history). The reference is a **Pro**
pattern (code not available on this gluestack plan), so it was reconstructed
from the live preview — a11y tree, DOM geometry, computed styles in both
themes, and all interaction states (see appendix A in `task.md`, raw captures
in `/tmp/opencode/tx-*.json`).

**Files:**

- `apps/expo/src/components/patterns/transaction-history.tsx` (new, ~1450
  lines, single self-contained file — stage-4 convention):
  - `usePalette()` — the reference's own iOS-system palette (not the app's
    blue primary), keyed on `useAppScheme()`: light `#F5F5F5/#FFF`,
    dark `#000000/#171717`, green `#059669/#34D399`, red `#E5484D/#FF6B6B`,
    plus tab bar / pill / nested / person-tile / hairline / pending & refund
    badge values.
  - `useFmt()` — locale-aware formatters: money `$4,676.00` (en) /
    `4 676,00 $` (ru), signed amounts with the reference's U+2212 minus
    (`−$57.80` / `−57,80 $`), integer chip values (`$272` / `272 $`),
    weekday labels (`Fri, Nov 25` / `пт, 25 нояб.`).
  - Types + sample data: `Tx`, `MonthData`, `TILES` (16 merchant tiles:
    colour + lucide icon; people = grey circle + initials), 22 November 2026
    rows ("today" = Fri Nov 27) + 1 October 2026 row; all totals verified
    consistent (category sums = Money out; day nets = row sums).
  - `Data`/`Actions` contract (stage-4 convention, exported): the screen runs
    on `SAMPLE` with local state; a later stage plugs in real data +
    handlers. Unwired actions (Back / Export / Split / Repeat / Report —
    no-ops in the reference preview too) answer with the app's "coming soon"
    alert.
  - Screen: fixed header (Back/Export circular buttons, Prev/Next month with
    disabled states, hairline); scrolling body: stat cards (Money in/out,
    tint icon tiles, delta rows, rAF count-up that replays on month switch),
    "Spending by category" card with 5 single-select chips (hint →
    "Food · 26%"), search `GInput`, `GTabs` All/Income/Expenses with the
    sliding pill indicator, and the transaction list: sticky day-group
    headers (net total, empty days disappear), 68-px rows (tile/person,
    name, "Category · time", signed amount, Pending/Refund badges),
    expandable rows (Date / Paid with / Reference / Note panel + Split/Repeat
    half buttons + centered "Report a problem", FadeInDown).
  - Filtering: tab (sign filter) × category (single-select) × search (name +
    meta word + badge word, case-insensitive) — all AND-combined, day totals
    recomputed on the visible rows. Month switch re-mounts the body
    (`key={month.id}`) so the scroll resets and the count-ups replay.
- `apps/expo/src/app/(tabs)/money.tsx` — body replaced by
  `<TransactionHistoryPattern />`; all old local-CRUD code/imports deleted
  from this file only (route, tab options, `(tabs)/_layout.tsx` untouched;
  the local `money` table and the Home tab's card are untouched).
- `apps/expo/src/i18n/translations.ts` — 49 new `money_*` keys in ru + en.
- `docs/stages/0005-money-transaction-pattern/{task,log,summary}.md`; index
  entry in `docs/README.md`.

**gluestack-ui v5 components first** (user instruction): `GTabs` (+
`GTabsIndicator` sliding pill), `GInput`/`GInputSlot`/`GInputField`,
`GButton`/`GButtonText`, `GPressable`, lucide icons. Plain RN where gluestack
cannot express the reference (sticky day headers, count-up numbers, row
expansion).

**Sticky headers gotcha (RN 0.88 / SDK 58):** `stickyHeaderIndices` moved
from FlatList to `ScrollView` and docks **whole direct children** — the list
is a ScrollView with children `[top block, day-header₀, rows₀, …]` and
sticky indices `[1, 3, 5, …]`.

## 2. Verification

- `npx tsc --noEmit` — clean; `npx expo lint` — 0 problems (in `apps/expo`).
- JS-only release APK (arm64, per `docs/OPS.md`) built and installed on the
  Galaxy A56 (`R5GL33BX2PZ`, SM-A566B, Android 17).
- Device pass (mobile-mcp a11y tree + PNG pixel sampling), **both themes ×
  both languages** (ru + en, light + dark), original user settings
  (Русский + Тёмная) restored afterwards:
  - **Layout/text (en):** "Activity" + "November 2026", Money in $4,676.00
    (7.9% vs Oct, green) / Money out $1,054.15 (9.6% vs Oct, red), chips
    $272/$222/$193/$143/$223, search placeholder, tabs All/Income/Expenses,
    day headers Today/Yesterday/"Wed, Nov 25" with net totals, rows with
    tiles, "Sent · 1:24 PM" meta, "−$57.80"-style amounts (U+2212), Pending /
    Refund badges, "Fri, Nov 27 · 1:24 PM" detail. ru: all strings
    localized, `4 676,00 $`-style money, «пт, 27 нояб.», AM/PM kept
    (stage-4 convention).
  - **Palette pixel-sampled (exact, unquantized):** dark pageBg `#000000`,
    card `#171717`, tab bar `#141416`, pill `#2E2E33`, person tile `#222225`,
    strong `#FAFAFA`, muted `#8A8A8F`, green `#34D399`, red `#FF6B6B`,
    pending text `#FBBF24` on bg `rgb(58,44,21)` (exact blend of
    `rgba(245,158,11,.16)` over the card), stat icon tint
    `rgb(28,51,43)`. Light: pageBg `#F5F5F5`, card `#FFFFFF`, tab bar
    `#E6E6E9`, pill `#FFFFFF`, green `#059669`, red `#E5484D`, pending text
    `#B45309` on bg `rgb(253,239,216)`, icon tint `rgb(220,240,234)`,
    person tile `#F4F4F5`. All match appendix A within rounding.
  - **Interactions:** chip select (Еда → «Еда · 26%», day nets −6,40 /
    −178,64 / −14,80 / −72,18 — exact reference match) and reset; tabs
    (Income hides expense rows, "Today" group disappears, nets signed +);
    search "Linen" → exactly the 2 Linen & Loom rows, combined with tab;
    row expand/collapse (detail card values + Split/Repeat/Report; one row at
    a time); month switch Nov → Oct (stats $4,335.00/1.5%/к сент.,
    $962.11/24.1%/к сент., chips 174/67/543/150/28, single row Wed Oct 28
    −94,12; Prev disabled) → Nov (count-up replays, Next disabled on current
    month); sticky day headers verified (header docks under the fixed app
    header while rows scroll under it); Export / Report stubs show the
    "Ментат / Скоро будет" alert.
  - **Regression:** Home tab's money card still reads the local `money`
    table («Сегодня, −10.00»); Food/other tabs unaffected.

## 3. Gotchas worth remembering

- **`stickyHeaderIndices` moved from FlatList to ScrollView in RN 0.88**
  (Expo SDK 58) and docks whole direct children, not list items. Use static
  children with stable keys.
- **Month list is newest-first** in the `Data` contract — Prev = `monthIdx +
  1`, Next = `monthIdx − 1`; Next disabled only when the *current* month is
  shown (verified: initial build had the direction inverted).
- **Stub actions must test the handler itself** (`if (onExport) onExport(...)`),
  not wrap it in an always-truthy arrow (`stub(() => onExport?.(x))` never
  alerts).
- **`GButton size="icon"` pins `w-9`** — for text buttons that need
  auto width use `size="sm"` (or override the width class); the class merge
  keeps `w-9` otherwise and the label wraps.
- **Pixel sampling:** the stage-4 `png-sample.js` `avg` command decodes
  pixels incorrectly (returned `#000000` for `#171717` regions). Use
  `png-exact.js` (unquantized region histograms) for exact colour asserts;
  `dist` (quantized) is fine for "which colours are present".
- Single-pixel colour asserts on text are unreliable (antialiasing); sample
  ≥10 px uniform regions.
- `mobile_swipe_on_screen` takes `direction: up|down|left|right`, not
  coordinates. The app's bottom tab bar is covered by the keyboard — press
  BACK first when the search field is focused.

## 4. Hand-offs

- **Next stage (real money data):** replace `SAMPLE` in
  `money.tsx` with real data via the exported `Data` contract
  (`months` newest-first, `Tx` with `metaKey`/`badge`/`detail`), and wire
  `Actions` (`onBack/onExport/onSplit/onRepeat/onReport`) — stubs are already
  in place, unwired actions alert "coming soon".
- The old local-CRUD `money` code path is fully detached from the UI (the
  table still exists and the Home card reads it) — a later stage decides
  whether to reuse it as the pattern's data source or migrate to the
  backend.
- The reference's Export button is a stub in the preview too; a real export
  (CSV/PDF) is out of scope by design.
- Phone restored after testing: brightness 255, screen-off timeout 300000,
  app settings back to the user's original (Русский, Тёмная), screen locked.
