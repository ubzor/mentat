# Stage 0024 — Final Report

**Status:** done
**Completed:** 2026-12-18

## What was delivered

Four user-requested improvements to the Food section:

1. **Tab re-tap** — tapping «Еда» while a sub-screen («Мои продукты» or
   the new «Графики») is open returns to the food log page, exactly like
   the Health tab did in stage 0017.
2. **«Графики питания» screen** — a charts page inside the Food tab
   (opened from a new ChartLine chip in the Food page header, top-right,
   next to the book chip). Two hand-drawn SVG charts in the
   stage-0017 Health-charts style:
   - **Калории**: kcal/day line + a DASHED red limit line at **2100 kcal**
     (the user's daily maximum, `GOAL_KCAL`);
   - **Белки / Жиры / Углеводы**: one line per macro (pink / blue /
     amber — the same colours as the Food page's macro bars) + three
     DASHED goal lines at **120 / 70 / 230 g** (`GOALS`), each drawn in
     its line's colour.
   Same 7/30/90-day spring segmented control as the Health charts.
3. **Search on «Мои продукты»** — a field under the header that filters
   the library by name substring, live and case-insensitive; an X icon
   INSIDE the field on the right clears it (user's choice); no matches →
   «Ничего не найдено».
4. **Alphabetical fix** — the library list is now sorted
   case-insensitively (uppercase names like «Мандарин» / «Шоколад
   горький» no longer float to the top in byte order).

**User revision applied mid-stage** (after seeing the device): days
without logged entries are **omitted from the x-axis entirely** — the
axis spans only the days that have data, edge-to-edge across the full
plot width (the actual stage-0017 Health-charts convention). The first
build drew the full 30-day window with empty slots, which put 5 logged
days in the right corner with ~85% of the axis empty; the user called
that out explicitly ("сделать как в здоровье"), and the mapper was fixed
so `rowsToFoodCharts` keeps only days with entries. With the current
data (entries only Dec 14–18) all three period views now show those 5
days stretched across the whole chart — identical to how the Health
charts compress.

## What was changed

- `src/app/(tabs)/_layout.tsx` — Food-tab re-tap: `useSegments()` +
  `router.dismissTo("/food")` when the Food tab is pressed while
  `food/foods` or `food/charts` is on top (the Health-tab idiom from
  stage 0017, extended to the Food sub-routes).
- `src/components/patterns/nutrition-log.tsx` — `GOAL_KCAL` / `GOALS`
  exported (single source of truth); `Actions.onOpenCharts?` + a
  ChartLine chip in the header.
- `src/app/(tabs)/food/index.tsx` — `onOpenCharts: () =>
  router.push("/food/charts")`.
- `src/components/patterns/food-analytics.tsx` (NEW, ~960 lines) —
  self-contained pattern in the Food tab's olive identity: palette,
  header (back + title), `PeriodTabs` spring control (duplicated from
  Health per the self-contained-patterns convention), two `ChartCard`s
  (kcal + macros) with dashed reference lines + value labels, smooth
  cubic lines with gradient area fills, drag-to-inspect tooltip
  (date + values while the finger is down), reveal animations, pulsing
  end-point marker. Exports `rowsToFoodCharts(rows, now)`: sums local
  `food_entries` per calendar day, then keeps only the days WITH
  entries as x-slots (edge-to-edge over the full plot width — the
  health-charts convention).
- `src/app/(tabs)/food/charts.tsx` (NEW) — thin screen: react-query
  `["food", user.id]` (the same cache key as the Food page) +
  `useToday()` anchor → `rowsToFoodCharts` → the pattern.
- `src/components/patterns/food-library.tsx` — search field (Search
  icon + input + conditional in-field X), `visibleRows` memo filtering
  by case-insensitive name substring, «Ничего не найдено» state
  distinct from the empty-library state.
- `src/data/local.ts` — `listFoods()` orders results with
  `localeCompare(..., { sensitivity: "base" })` in JS, because SQLite's
  `COLLATE NOCASE` is ASCII-only and would not fix Cyrillic names.
- `src/i18n/translations.ts` — ru/en keys for the new screen + search
  strings; existing `charts_period_7d/30d/90d` keys reused.
- `apps/expo/.expo/types/router.d.ts` (gitignored generated file) — the
  new `/food/charts` route added by hand (exactly what typegen would
  emit; regenerates on the next `expo start`).

## Verification

- `pnpm --filter mentat-mobile typecheck` — exit 0.
- ESLint on all 9 changed/added files — clean (`npx expo lint` is a
  no-op on this machine's Node v22.12.0 < the required 22.13.0, same as
  stage 0017, so ESLint was run directly).
- Device pass on Galaxy A56 (`R5GL33BX2PZ`) with a JS-only release APK
  (per docs/OPS.md), on the FINAL build (after the axis revision):
  - ChartLine chip opens the charts page; back arrow returns to the
    food log; the bottom tab bar stays attached ✓.
  - 7/30/90 selector switches BOTH charts ✓.
  - kcal chart: olive data line spanning the full plot width + red
    dashed 2100 line (17 px dashes / 14 px gaps = `strokeDasharray="6
    5"` @ density 2.8125) full-width + "2100" label; all five data
    points pixel-verified at the slot centers ✓.
  - Macro chart: three data lines + three dashed goal lines at
    120/70/230 g in the line colours + labels ✓.
  - **Axis compression (the revision)**: 30D and 90D now draw the same
    5 data days (Dec 14–18) edge-to-edge across the full width — no
    empty front of the axis ✓.
  - Drag-to-inspect tooltip shows date + value while held, clears on
    release ✓.
  - Tab re-tap from `food/charts` AND from `food/foods` returns to the
    food log ✓.
  - Search «шоко» → exactly the two chocolate entries (case-insensitive)
    ✓; in-field X clears the field and restores the list ✓; «zzz» →
    «Ничего не найдено» ✓.
  - Full library order on device = expected case-insensitive order
    (варёная колбаса → … → Мандарин between макароны и молоко → … →
    шоколад → Шоколад горький → яблоко → яичница) ✓.

## Gotchas (for later stages)

- `expo lint` no-ops on Node < 22.13.0 — run ESLint directly
  (`npx eslint <files>`), as in stage 0017.
- The new `/food/charts` route needed a hand-edit of the gitignored
  typed-routes file to pass typecheck without a dev-server typegen run.
- Health-charts axis convention: the x-axis spans ONLY the days with
  data (unique point dates), edge-to-edge — not the full window. Any
  future chart mapper should copy `rowsToCharts.collect()`'s
  points-only behaviour, not fabricate empty slots.
- A56 status bar = 101 px (`dumpsys window`), so page headers sit at
  content-top ≈ y=135 px in device screenshots. One unreproducible
  observation of a 58 px-shifted chart page after long idle was NOT
  reproduced on the final pass and is treated as a platform quirk, not
  stage-0024 code.
- `adb shell input swipe` over an open keyboard TYPES into the focused
  field (entered «⁶» into the search box) — close the IME
  (`input keyevent 4`) before scrolling a list under it.
- `mobile-mcp` `mobile_drag_on_screen` takes `x1`/`y1` (or `fromRef`),
  not `startX`/`startY`; `adb input swipe` works for list scrolling.
