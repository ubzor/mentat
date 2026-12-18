# Stage 0024: Food charts page + foods-library search + tab re-tap + alphabetical fix

**Status:** done
**Started:** 2026-12-18
**Finished:** 2026-12-18

## 1. Goal

Four user-requested improvements to the Food section: (1) re-tapping the «Еда»
tab item returns to the food log page when a sub-screen is open (the stage-0017
Health-tab mechanism); (2) a new «Графики» screen inside the Food tab — daily
kcal chart with a dashed 2100 kcal limit line + daily protein/fat/carbs chart
with dashed macro-goal lines, with the same 7/30/90-day selector as the Health
charts; (3) a name search field on the «Мои продукты» page; (4) the foods
library sorted alphabetically case-insensitively (uppercase names no longer
sort before lowercase).

## 2. Scope

- In:
  - Tab-bar re-tap for the Food tab (`src/app/(tabs)/_layout.tsx`): tapping
    «Еда» while `food/foods` or `food/charts` is open on top →
    `router.dismissTo("/food")` (the same `useSegments()` + `dismissTo`
    idiom the Health tab got in stage 0017).
  - New route `src/app/(tabs)/food/charts.tsx` (thin screen, inside the Food
    tab's existing nested Stack from stage 0021) + new pattern component
    `src/components/patterns/food-analytics.tsx` (self-contained, the Food
    tab's olive identity):
    - header with back arrow + title (the Health charts page idiom);
    - 7/30/90-day segmented control (same spring-thumb design as
      `PeriodTabs` in health-analytics.tsx, duplicated per the
      self-contained-patterns repo convention);
    - chart card 1 «Калории»: kcal/day line + dashed horizontal limit line at
      2100 kcal (`GOAL_KCAL`, exported from nutrition-log.tsx);
    - chart card 2 «Белки / Жиры / Углеводы»: 3 lines/day (the same colours as
      the Food page's macro bars: protein pink / carbs amber / fat blue) + 3
      dashed goal lines at 120 / 70 / 230 g (`GOALS`, exported from
      nutrition-log.tsx), each goal drawn dashed in its line's colour;
    - chart engine in the Health-charts style: hand-drawn react-native-svg
      (smooth cubic line + gradient area fill, value labels,
      drag-to-inspect tooltip), reveal animation, pulsing end-point marker;
    - days without logged entries are OMITTED from the axis entirely (the
      x-axis spans only the days that have data, edge-to-edge — the actual
      stage-0017 Health-charts convention; stage-0024 user revision after
      seeing the device: a 30D window with 5 logged days draws those 5 days
      across the full chart width, not a sliver in the right corner).
  - Entry button: a `ChartLine` 32 dp chip in the Food page header, next to
    the existing BookOpen chip (`Actions.onOpenCharts?` →
    `router.push("/food/charts")` from `(tabs)/food/index.tsx`).
  - «Мои продукты» (`food-library.tsx`): a search field below the header row,
    live case-insensitive substring filter on the name; the clear control is
    an X icon INSIDE the field on the right (visible while the text is
    non-empty — user decision); an empty-filter-result state
    («Ничего не найдено») distinct from the empty-library state.
  - `listFoods()` (`src/data/local.ts`): case-insensitive alphabetical order
    (`localeCompare(..., { sensitivity: "base" })` — SQLite's `COLLATE NOCASE`
    is ASCII-only and would not fix Cyrillic names; the SQL `ORDER BY` stays
    as the stable base).
  - i18n keys (ru + en) for the new screen + search strings; the existing
    `charts_period_7d/30d/90d` keys are reused for the period labels.
  - Stage docs + index row.

- Out (explicitly NOT doing in this stage):
  - No new dependencies (react-native-svg + reanimated + lucide are already
    installed).
  - No changes to the `food_entries` / `foods` schema or the sync engine
    (the data already exists; aggregation is client-side JS, the app's
    existing convention — no SQL GROUP BY anywhere in the app).
  - No web-app changes.
  - No chart-library introduction; the hand-drawn SVG approach of stage 0017
    is kept.
  - The static `CATALOG` (16-item fallback list in nutrition-log.tsx) stays
    untouched (out of scope since stage 0021).

## 3. Plan

1. Stage docs (`task.md`, `log.md`) + index row in `docs/README.md`.
2. `src/data/local.ts` — case-insensitive sort in `listFoods()`.
3. `src/i18n/translations.ts` — new keys (ru + en).
4. `src/components/patterns/food-library.tsx` — search field + X clear +
   filtered list + no-results state.
5. `src/components/patterns/nutrition-log.tsx` — export `GOAL_KCAL` / `GOALS`;
   new `Actions.onOpenCharts?` + ChartLine chip in the header (left of the
   BookOpen chip).
6. `src/app/(tabs)/food/index.tsx` — wire `onOpenCharts` →
   `router.push("/food/charts")`.
7. `src/app/(tabs)/_layout.tsx` — Food-tab re-tap dismissal
   (`food/foods` + `food/charts` sub-routes).
8. `src/components/patterns/food-analytics.tsx` — the charts pattern
   (palette, header, PeriodTabs, two chart cards with dashed reference
   lines, tooltip, animations) + exported `rowsToFoodCharts(rows, now)`
   mapper.
9. `src/app/(tabs)/food/charts.tsx` — thin screen: auth + react-query
   `listFood(user.id)` (same cache key as the Food page) + `useToday()`
   anchor → `<FoodAnalytics/>`.
10. Verify: `pnpm --filter mentat-mobile typecheck`, `npx expo lint`,
    device pass (JS-only APK per docs/OPS.md).

## 4. Acceptance criteria

- [x] Tapping «Еда» while «Мои продукты» or «Графики» is open returns to the
      food log page (the tab's index); the same behaviour on the Health tab
      is unchanged.
- [x] The ChartLine button in the Food page header opens the new charts
      screen inside the Food tab (the bottom tab bar stays attached; back
      arrow / Android back returns to the food log).
- [x] The 7/30/90-day selector switches the window on BOTH charts (same
      spring control as the Health charts).
- [x] Chart 1 shows kcal/day + a DASHED horizontal line at 2100 kcal;
      chart 2 shows protein/fat/carbs lines + dashed goal lines at
      120 / 70 / 230 g in the corresponding colours.
- [x] Days without entries are omitted from the axis (the axis spans only
      the days with data, edge-to-edge — same as the Health charts; no zero
      points); the drag-to-inspect tooltip shows the date + values.
- [x] «Мои продукты»: the search field filters the list by a case-insensitive
      name substring live; the in-field X clears it; no matches →
      «Ничего не найдено».
- [x] The library list is alphabetical case-insensitively («а» before «Б»,
      «яблочный сок» after «Яблоко» etc.).
- [x] `pnpm --filter mentat-mobile typecheck` and `npx expo lint` pass.
