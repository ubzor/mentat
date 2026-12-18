# Stage 0025: Food-charts legend chips + Б/Ж/У macro abbreviations

**Status:** done
**Started:** 2026-12-18
**Finished:** 2026-12-18

## 1. Goal

Two user-requested refinements of the Food section (follow-up to stage
0024's charts page):

1. Everywhere the food entries show the macro abbreviations **P / C / F**
   (the user saw them in the food log's "added today" list), rename them
   to **Б / Ж / У** in the CORRECT order — protein (Б) first, fat (Ж)
   second, carbs (У) third (the conventional БЖУ order).
2. On the «Графики питания» page: a **legend below each chart**
   ("выбор что показывать") repeating the stage-0017 Health-charts
   convention — the chart cards lose their titles/sub-lines ("убрать
   надписи над графиками") and instead each chart gets a row of
   Health-style legend chips:
   - kcal chart: «Съеденные калории» (the olive line) +
     «Целевой показатель» (the dashed red target line — 2100 kcal for
     now; the user's plan is a dynamically settable target later);
   - macros chart: «Белки» / «Жиры» / «Углеводы» +
     «Целевые показатели» (the three dashed goal lines as a group).

## 2. Scope

- In:
  - `src/components/patterns/nutrition-log.tsx` — `RowHeader`'s macro
    sub-line: `P x · C x · F x` → `Б x · Ж x · У x` (the display order
    becomes protein → fat → carbs; the pending row's dashes follow:
    «Б – · Ж – · У –»). All the "P – C – F –" comments updated to match.
  - `src/components/patterns/food-analytics.tsx`:
    - `ChartCard` loses `title` / `sub` — the card is the chart itself
      (the Health-charts card, whose headline number/sub-line were
      removed in its user-feedback round);
    - new `LegendChip` component (the stage-0017 LegendChip design
      duplicated per the self-contained-patterns convention): a 12×12
      square whose colour IS the line's colour + the series' short
      name; MULTI-select — tapping toggles the series' visibility;
      selected state = series-coloured border + brighter label;
      press-scale 0.97 spring;
    - per-chart selection state (persists across period switches, like
      the Health page's metric selection): the kcal chart receives only
      the selected kcal line / target line; the macros chart receives
      the selected macro lines + (the "targets" chip) all three dashed
      goal lines at once (its square is neutral — it stands for the
      dashed lines as a group);
    - with nothing selected → the Health-page's empty state wording
      (a new `food_charts_select_series` key, distinct from
      `charts_no_data`);
    - the chart `id` includes the selection so the reveal animation
      replays on toggle (the Health-chart idiom);
    - KEPT: the point value labels ("цифры по месту" — the Health
      convention) and the dashed lines' value labels ("2100" / "120" /
      "70" / "230") — they carry the NUMBERS, the legend carries what
      the lines ARE.
  - `src/i18n/translations.ts` — new ru/en keys:
    `food_charts_legend_eaten`, `food_charts_legend_goal`,
    `food_charts_legend_goals`, `food_charts_select_series`; the now
    unused stage-0024 card-title keys removed
    (`food_charts_kcal_title`, `food_charts_kcal_sub`,
    `food_charts_macros_sub`).
  - Stage docs + index row.
- Out (explicitly NOT doing in this stage):
  - The dynamically settable target value the user mentioned ("в
    дальнейшем это будет динамически устанавливаемое число") — the
    constant stays `GOAL_KCAL = 2100` for now; only the LEGEND names
    the dashed line «Целевой показатель».
  - No changes to the chart geometry / axis / tooltip behaviour
    (stage 0024's axis-compression revision stays as is).
  - The English locale keeps its own wording for the new keys (en:
    "Calories eaten" / "Target" / "Targets"); the Б/Ж/У abbreviations
    are hardcoded (same status as the previously hardcoded P/C/F — the
    Food page's strings in this file are Russian-first).

## 3. Plan

1. Stage docs + index row.
2. `nutrition-log.tsx` — Б/Ж/У in `RowHeader` + comments.
3. `food-analytics.tsx` — LegendChip + title-less ChartCard +
   selection state + chip rows below the charts.
4. `translations.ts` — new/removed keys.
5. Verify: `pnpm --filter mentat-mobile typecheck` + ESLint + device
   pass (JS-only APK per docs/OPS.md).

## 4. Acceptance criteria

- [x] The food log's entry rows show «Б <value> · Ж <value> ·
      У <value>» (protein → fat → carbs order) instead of
      «P · C · F»; the pending (AI-estimating) row shows
      «Б – · Ж – · У –».
- [x] The charts page's cards have NO title/sub-line above the plots.
- [x] Below the kcal chart: chips «Съеденные калории» (olive square) +
      «Целевой показатель» (red square); tapping each toggles the
      respective line on/off; the tooltip / end markers / y-range
      follow the selection.
- [x] Below the macros chart: chips «Белки» / «Жиры» / «Углеводы»
      (line-coloured squares) + «Целевые показатели» (toggles all
      three dashed goal lines); same toggle semantics.
- [x] Nothing selected in a chart → the "select what to show"
      placeholder (distinct from the no-data state); the selection
      persists across 7/30/90 switches.
- [x] The point value labels and the dashed lines' value labels
      ("2100" / "120" / "70" / "230") remain on the charts.
- [x] `pnpm --filter mentat-mobile typecheck` and ESLint pass; device
      pass on the A56.
