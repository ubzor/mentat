# Stage 0005: Money page → gluestack "Transaction history" pattern (mobile)

**Status:** done
**Started:** 2026-12-12

## 1. Goal

Rebuild the mobile **Money** tab (`src/app/(tabs)/money.tsx`) as a faithful
native reconstruction of the gluestack **"Transaction history"** reference
screen (https://gluestack.io/preview/transaction-history): header with month
switcher, Money in/out stat cards, "Spending by category" filter chips,
search, All/Income/Expenses tabs, and a sticky-grouped transaction list with
expandable rows. All current page functionality (local CRUD) is removed for
now — it will be reworked against this surface in a later stage. The screen
works in **both themes** and both languages, on self-contained sample data.

## 2. Scope

- In:
  - **Reference source.** The pattern is a **Pro** screen — the gluestack MCP
    (Hobby plan) cannot fetch its code. The screen is reconstructed from the
    live preview (RN-Web, viewport 393×852): a11y tree, DOM geometry,
    light/dark palettes and all interaction states were recorded during
    planning (see appendix A — kept in `log.md`).
  - **gluestack-ui v5 components first** (user instruction, stage-2/3
    convention): Tabs (with the sliding pill indicator, already built in
    `@/components/ui/gluestack`), Input (+Slot/Icon) for the search field,
    Button/Pressable for rows, chips and detail actions, Icon +
    lucide-react-native, Avatar (letter fallback) for people.
  - **Pattern file** `src/components/patterns/transaction-history.tsx`
    (single file, same convention as the stage-4 `nutrition-log.tsx`):
    - `usePalette()` keyed on `useAppScheme()`: hardcoded light/dark values of
      the **reference's own palette** (appendix A) — the screen themes itself
      and works in both app themes.
    - All copy through `useLocale().t()`; new `money_*` keys in both expo
      dictionaries.
    - Self-contained on **SAMPLE data** with a `Data`/`Actions` contract
      (stage-4 convention) so a later stage can pass real data: two months
      (November 2026 = "current", October 2026), 22 + 1 transactions.
    - Local state makes the whole template interactive on the sample:
      month switch (Prev/Next, Next disabled on the current month, stat
      count-up animation, filters reset), category chip filter (single
      select, "Food · 26%" hint, list + day totals recomputed), tabs
      (All/Income/Expenses — empty days disappear), search (name + category
      word, case-insensitive, combined with the tab), row expand (detail
      card: Date / Paid with / Reference / Note + Split/Repeat buttons +
      "Report a problem"), day-group totals = net of the visible rows.
    - **No network**: everything is sample data.
  - **Route** `src/app/(tabs)/money.tsx`: body replaced by
    `<TransactionHistoryPattern />` (sample data). All
    `listMoney/createMoney/updateMoney/deleteMoney` usage is deleted from
    this screen. Route file, tab options and `(tabs)/_layout.tsx` untouched.
  - **i18n**: new keys in `apps/expo/src/i18n/translations.ts` (ru + en).
  - **Docs**: stage folder `docs/stages/0005-money-transaction-pattern/`
    (task/log/summary from `_template`), index registered in
    `docs/README.md`.

- Out (explicitly NOT doing in this stage):
  - Any backend / API / DB change. The local `money` table and the Home tab's
    money card stay as-is — they are simply no longer written to by the
    Money page.
  - Rewiring real app data into the pattern — the `Data`/`Actions` contract
    is the hand-off for the next stage.
  - The **web** client — the pattern is mobile-only (stage-2/3 convention).
  - **Export / Back / Split / Repeat / Report a problem** — stubs
    ("coming soon" alert, stage-3 convention): the reference's buttons are
    no-ops in the preview too.

## 3. Plan

1. Create the stage docs in the repo from `docs/stages/_template/`
   (`0005-money-transaction-pattern/{task,log,summary}.md`; log opened with
   the appendix-A recon), register in the `docs/README.md` index as
   `in progress`.
2. Write `src/components/patterns/transaction-history.tsx`:
   palette → sample data → filtering/grouping logic → layout (header,
   stat cards, category card, search, tabs, FlatList with sticky day
   headers, rows, detail expansion) → Reanimated motion →
   `Data`/`Actions` contract.
3. i18n keys (ru + en).
4. Replace `src/app/(tabs)/money.tsx` with the pattern render; delete the old
   CRUD code and now-unused imports from that file only.
5. Verification (see 4): `tsc --noEmit`, `expo lint`, JS-only release APK
   (arm64, per OPS.md), device pass on the Galaxy A56 via mobile-mcp —
   light + dark, ru + en, all interactions.
6. `summary.md` + index status → `done`.

## 4. Acceptance criteria

- [x] Mobile: the Money tab renders the reconstructed Transaction history
      screen, in light and dark, ru and en (every string localized).
- [x] Header: "Activity" + month "November 2026" with Prev/Next chevrons
      (Next disabled on the current month); Back and Export circular
      buttons; hairline under the header.
- [x] Stat cards: Money in $4,676.00 (7.9% vs Oct, green) / Money out
      $1,054.15 (9.6% vs Oct, red) with icon tiles and count-up animation;
      October: $4,335.00 (1.5% vs Sep) / $962.11 (24.1% vs Sep).
- [x] Category card: 5 chips (Food $272, Transport $222, Shopping $193,
      Bills $143, Other $223); tap → chip tinted, hint becomes
      "Food · 26%", list filters to that category, day totals recompute
      (Today −$6.40, Yesterday −$178.64, Sat Nov 21 −$14.80, Thu Nov 12
      −$72.18); tap again → back to all.
- [x] Search: filters by name and category word ("Linen" → 2 rows;
      "Groceries" → 2 rows), combined with the active tab.
- [x] Tabs: All / Income / Expenses with sliding pill; Income hides expense
      rows and empty days (e.g. "Today" disappears); Expenses mirrors.
- [x] List: sticky day headers (Today / Yesterday / "Wed, Nov 25" …) with
      the day's net total on the right; rows 68 h: 44 px tile (merchant
      colour + icon; people = grey circle with initials), name
      15.5/600, "Category · time" meta, amount right (income green),
      Pending (amber) / Refund (green) badges.
- [x] Row expand: detail card (Date "Fri, Nov 27 · 1:24 PM", Paid with
      "Everyday •••• 4821", Reference "WL-1127-6729", Note "Dinner split")
      + Split / Repeat half-width buttons + centered "Report a problem";
      one row expanded at a time; tap again collapses.
- [x] Month switch: Previous month → October 2026 dataset (one row:
      Wed, Oct 28 Fieldnotes Market −$94.12), Next month returns to
      November; stat numbers animate.
- [x] Old money CRUD fully removed from the Money screen; Home tab's
      "today, $" card still works (reads local DB, unchanged).
- [x] `tsc --noEmit` clean in apps/expo; `expo lint` 0 problems.
- [x] JS-only release APK (arm64, per OPS.md) installs on the Galaxy A56;
      device pass (mobile-mcp + pixel sampling): both themes, both locales,
      every interaction above, sampled colours match appendix A within a
      few RGB units.

## 5. Decisions

1. **Keep the reference's own palette** (iOS-system style: #F5F5F5/#FFF
   light, #000/#171717 dark, green #059669/#34D399, red #E5484D/#FF6B6B) —
   not the app's blue primary. Same rationale as stage-4 decision 1:
   "as close to the reference as possible"; all colours live in
   `usePalette()` so rebranding later is trivial.
2. **gluestack-ui components first**: GTabs (+sliding indicator) for
   All/Income/Expenses, GInput for search, GPressable/GButton for the rest.
   Plain RN + Reanimated where gluestack cannot express the reference
   (sticky day headers via `stickyHeaderIndices` — moved to ScrollView in RN 0.88, count-up
   numbers, detail expansion).
3. **Sample data only, zero DB wiring this stage** (user: current
   functionality is removed and will be reworked). Pattern ships a
   `Data`/`Actions` contract + SAMPLE so the next stage plugs in real data.
4. **Export / Back / Split / Repeat / Report = stubs** ("coming soon"
   alert): no-op in the reference preview too (verified: no navigation, no
   network request, no visible state change).
5. **Category filter = single-select** (tap to select, tap again to clear,
   tap another to switch) — matches every observed reference state; the
   hint line shows "{Category} · {pct}%".
6. **Sticky day headers** use ScrollView `stickyHeaderIndices` (RN 0.88+; native
   behaviour, matches the reference's `position: sticky` 40-px group
   headers).

## Appendix A — recorded reference data (from the live preview, planning recon)

> Copied into `log.md` at execution start. Source:
> https://gluestack.io/preview/transaction-history (RN-Web preview),
> viewport 393×852; a11y tree + DOM geometry + computed styles, both
> themes. Raw captures: `/tmp/opencode/tx-*.json`.

**Screen order** (20 px gutters, cards radius 22 px):

1. Fixed header (h=155 incl. safe area; hairline 1 px bottom
   `rgb(41,41,45)` dark): row 1 — Back 40×40 (x=16) circular (bg card,
   br=20) + white 21 px icon, centered title "Activity" 17/600, Export
   40×40 (x=337) circular + 18 px icon; row 2 — centered group: Prev
   month 34×34 (x=77), "November 2026" 16/700 (x=139, w=114), Next month
   34×34 (x=283, **disabled** on the current month).
2. Stat cards (y=159, h=110, r=22; left x=20 w=171, right x=203 w=171,
   gap 12; padding 14): row 1 — icon tile 26×26 r=13 (Money in: green
   tint `rgba(52,211,153,.15)` + 15 px icon; Money out: red tint) +
   label 13.5/500 muted (gap 8); amount 23/700 strong (y=209); delta
   row (y=241): 13 px arrow + pct 12.5/700 (green `rgb(5,150,105)` light /
   `rgb(52,211,153)` dark; red `rgb(229,72,77)` / `rgb(255,107,107)`) +
   "vs Oct" 12.5/400 muted.
3. Category card (y=281, h=123, r=22, padding 16): "Spending by category"
   13.5/500 muted + right hint "Tap to filter" 12.5/400 faint (or when
   selected: "{Cat} · {pct}%" 12.5/600 strong); chip row (y=358/375):
   5 chips 67×43 r=12 centred (x=30,97,163,230,296, no gap): value
   13.5/700 strong + label 11.5/400 muted (selected: label strong 600);
   selected chip bg `#F4F4F5` light / `#222225` dark, unselected
   transparent.
4. Search bar (y=416, h=46, r=15, bg card): search icon 18 (x=34) +
   placeholder "Search transactions" 16, padding 14.
5. Tab bar (y=472, h=42, r=15, bg `#E6E6E9` light / `#141416` dark,
   inset 4): 3 equal segments; selected pill 115×34 r=11 bg
   `#FFFFFF` / `#2E2E33`; labels 14/600 (selected strong, else muted).
6. Transaction list (from y=518): per day group — sticky header
   (h=40, bg page): label 13.5/700 strong (x=24) + day net total 13/500
   muted (right, x≈322); rows 68 h in a card (353 w, r=22 group top/bot):
   tile 44×44 (x=34; merchant: r=14 solid colour + white 20 px icon;
   person: circle r=22, grey `#F4F4F5`/`#222225` + initials), name
   15.5/600 strong (x=90), meta 13/400 muted, amount 15.5/600 right
   (14 px right padding; income green); badge (Pending/Refund) under the
   amount: 18 h r=6, text 10.5/700 ls 0.2.
7. Expanded row detail (inside the card, 14 px insets): panel r=16
   bg `#F4F4F5`/`#222225` (325 w, ~140 h): 4 label/value rows (32 px
   pitch, padding 14): label 13.5/400 muted left, value 13.5/600 strong
   right-aligned; then two half-width buttons (159×40 r=14, bg = panel,
   gap 8): "Split", "Repeat" 14/600; then centered "Report a problem"
   13.5/500 muted.

**States verified in the preview:**
- **Row expand** (Maya Chen): Date "Fri, Nov 27 · 1:24 PM", Paid with
  "Everyday •••• 4821", Reference "WL-1127-6729", Note "Dinner split".
- **Category filter** (Food): hint "Food · 26%", list = Food rows only
  (Today −$6.40; Yesterday −$178.64; Sat Nov 21 −$14.80; Thu Nov 12
  −$72.18); day totals recomputed to the filtered net; tap again resets.
- **Tabs**: Income → only income rows, empty days disappear (Today gone);
  Expenses → mirror; day totals = net of visible rows.
- **Search**: "Linen" → Linen & Loom rows (2); "Groceries" → 2 Fieldnotes
  Market rows (category words match); combined with the active tab.
- **Month switch**: Prev → "October 2026": Money in $4,335.00 (1.5% vs
  Sep), Money out $962.11 (24.1% vs Sep), chips $174/$67/$543/$150/$28,
  one row (Wed, Oct 28: Fieldnotes Market, Groceries · 6:02 PM, −$94.12);
  stat numbers animate (count). Next enabled again, Prev enabled on Oct.
- **Stubs (no-op in the reference)**: Back, Export (no navigation, no
  network request, no visible change), Split, Repeat, Report a problem.

**November 2026 sample ("today" = Fri Nov 27):** Money in $4,676.00
(7.9% vs Oct, up/green), Money out $1,054.15 (9.6% vs Oct, up/red).
Categories: Food $272, Transport $222, Shopping $193, Bills $143,
Other $223 (= expense sums: Food 272.02, Transport 222.35, Shopping
193.49, Bills 143.19, Other 223.10 → 1,054.15 ✓). Rows (group → rows,
time, signed amount):
- Today: Maya Chen (person, Sent · 1:24 PM, −48.50), Corner Roastery
  (Coffee · 8:12 AM, −6.40), Loop Transit (Transit · 7:46 AM, Pending,
  −2.90)
- Yesterday: Metro Rides (Ride · 11:42 PM, −18.75), Osteria Lucca
  (Restaurant · 8:30 PM, −92.40), Fieldnotes Market (Groceries · 5:16 PM,
  −86.24), Liam Novak (person, Received · 10:05 AM, +64.00)
- Wed, Nov 25: Tidewater Studio (Salary · 9:00 AM, +4,250.00), Bay Power
  & Light (Utilities · 6:30 AM, −74.20)
- Tue, Nov 24: Harbor Lights Cinema (Movies · 7:10 PM, −31.00), Linen &
  Loom (Returned item · 3:20 PM, Refund, +42.00)
- Mon, Nov 23: Sofia Reyes (person, Sent · 12:15 PM, −120.00), Soundwave
  (Subscription · 8:00 AM, −9.99)
- Sat, Nov 21: Linen & Loom (Clothing · 2:48 PM, −128.99), Blue Door Cafe
  (Brunch · 11:05 AM, −14.80), Metro Rides (Ride · 9:12 AM, −14.30)
- Thu, Nov 19: Skyline Air (Flights · 6:22 PM, −186.40), Revenue Office
  (Tax refund · 12:00 PM, +320.00)
- Mon, Nov 16: Pixel & Post (Electronics · 4:40 PM, −64.50), Fibernet
  Home (Internet · 7:00 AM, −59.00)
- Thu, Nov 12: Fieldnotes Market (Groceries · 6:55 PM, −72.18), Greenhouse
  Pharmacy (Pharmacy · 1:10 PM, −23.60)

Category mapping (expense rows only): Food = Coffee/Restaurant/Groceries/
Brunch; Transport = Transit/Ride/Flights; Shopping = Clothing/Electronics;
Bills = Utilities/Subscription/Internet; Other = person transfers,
Pharmacy, Movies. Income rows: person "Received", Salary, Refund, Tax
refund (category "other").

**Merchant tiles (colour, icon):** Maya Chen / Sofia Reyes / Liam Novak
= person (grey circle + initials MC/SR/LN); Corner Roastery `#A8623A`
coffee; Loop Transit `#2F6BFF` bus; Metro Rides `#64748B` train; Osteria
Lucca `#D9463E` utensils; Fieldnotes Market `#2E9E5B` cart; Tidewater
Studio `#0E8F9E` briefcase; Bay Power & Light `#F59E0B` zap; Harbor
Lights Cinema `#7C3AED` clapperboard; Linen & Loom `#7C8F4E` shirt;
Soundwave `#EC4899` music; Blue Door Cafe `#3B7DD8` coffee; Skyline Air
`#0EA5E9` plane; Revenue Office `#6B7280` landmark; Pixel & Post
`#4F46E5` monitor; Fibernet Home `#F43F5E` wifi; Greenhouse Pharmacy
`#0EA5A0` cross.

**Palette (computed styles, both themes):**

| Role | Dark | Light |
|---|---|---|
| Page bg | #000000 | #F5F5F5 |
| Card | #171717 | #FFFFFF |
| Nested (panel / chip sel. / detail btns) | #222225 | #F4F4F5 |
| Tab bar bg | #141416 | #E6E6E9 |
| Tab pill (selected) | #2E2E33 | #FFFFFF |
| Person tile | #222225 | #F4F4F5 |
| Hairline (header bottom) | #29292D | ≈ rgba(0,0,0,0.06) |
| Text strong | #FAFAFA | #0A0A0A |
| Text muted | #8A8A8F | #7A7A80 |
| Text faint | #48484D | #C2C2C8 |
| Green (income / up) | #34D399 | #059669 |
| Red (down) | #FF6B6B | #E5484D |
| Pending badge | text #FBBF24, bg rgba(245,158,11,.16) | text #B45309, bg rgba(245,158,11,.16) |
| Refund badge | text #34D399, bg rgba(52,211,153,.15) | text #059669, bg rgba(16,185,129,.14) |
| Stat icon tint (in / out) | green/red @ .15 | green/red @ .14 |
