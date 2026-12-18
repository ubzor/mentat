# Stage 0025 — Final Report

**Status:** done
**Completed:** 2026-12-18

## What was delivered

Two user-requested refinements of the Food section (follow-up to
stage 0024's charts page):

1. **Б/Ж/У macro abbreviations** — everywhere the food log abbreviates
   the macros it now shows **Б / Ж / У** in the correct order
   (protein → fat → carbs) instead of **P / C / F** (which also ran
   protein → carbs → fat). The entry rows of the "added today" list —
   the place the user spotted it — are the only rendered P/C/F in the
   app; all comment references were updated too.
2. **Chart legends + no more inscriptions above the plots** — the
   «Графики питания» page now repeats the stage-0017 Health-charts
   convention: the chart cards carry NO title/sub-line ("убрать
   надписи над графиками"), and below each chart sits a row of
   Health-style MULTI-select legend chips ("выбор что показывать"):
   - **kcal chart**: «Съеденные калории» (the olive line) +
     «Целевой показатель» (the dashed red target line — 2100 kcal for
     now; the user's plan is a dynamically settable target later);
   - **macros chart**: «Белки» / «Жиры» / «Углеводы» (line-coloured
     squares) + «Целевые показатели» (all three dashed goal lines as
     a group).
   Tapping a chip toggles its series' visibility — the tooltip rows,
   end markers and the y-range all follow the selection, and the
   chart's reveal animation replays on toggle (the Health-chart idiom).
   Nothing selected → a distinct «Выберите, что показывать»
   placeholder; the selection persists across 7/30/90 switches. The
   NUMBERS stay on the plots ("цифры по месту", same as Health): the
   point value labels and the dashed lines' value labels ("2100" /
   "120" / "70" / "230") are kept.

## What was changed

- `src/components/patterns/nutrition-log.tsx` — `RowHeader`'s macro
  sub-line: `P <p> · C <c> · F <f>` → `Б <p> · Ж <f> · У <c>` (display
  order protein → fat → carbs; the values move with their letters);
  the pending row's dashes follow («Б – · Ж – · У –»); 7 comment
  updates ("P – C – F –" → "Б – Ж – У –").
- `src/components/patterns/food-analytics.tsx`:
  - `ChartCard` loses `title` / `sub` — the card is the chart itself
    (the Health-charts card);
  - new `LegendChip` component (the stage-0017 design duplicated per
    the self-contained-patterns convention): 12×12 square whose colour
    IS the line's colour + the series' name; selected state =
    series-coloured border + brighter label; press-scale 0.97 spring;
  - per-chart selection state (`showKcalLine` / `showKcalGoal` /
    `showMacro{protein,fat,carbs,goals}`), defaulting to all-on; the
    charts receive only the selected series/refLines so tooltip /
    markers / y-range follow automatically; the chart `id` includes
    the selection (reveal replay);
  - chip rows rendered below each card, on the page background
    (exactly the Health-page layout position), only when the period
    has data;
  - nothing-selected state → `food_charts_select_series` placeholder.
- `src/i18n/translations.ts` — +4 keys ru/en
  (`food_charts_legend_eaten`, `food_charts_legend_goal`,
  `food_charts_legend_goals`, `food_charts_select_series`); −3 now
  unused stage-0024 keys (`food_charts_kcal_title`,
  `food_charts_kcal_sub`, `food_charts_macros_sub`).

## Verification

- `pnpm --filter mentat-mobile typecheck` — exit 0.
- ESLint on the three changed files — exit 0 (`npx expo lint` no-ops
  on this machine's Node v22.12.0, as in stages 0017/0024).
- Device pass on Galaxy A56 (`R5GL33BX2PZ`), JS-only release APK
  (BUILD SUCCESSFUL 1m 29s), DARK theme (pixel assertions use the
  dark palette blends):
  - Entry rows: «Б 3 · Ж 4 · У 1» / «Б 3,3 · Ж 1,5 · У 13,2» /
    «Б 0,4 · Ж 0,1 · У 24,1» — right order, values bound to the right
    fields ✓.
  - No card titles above the plots ✓.
  - Both legend rows render with the correct squares/labels ✓.
  - Toggling «Целевой показатель» removes the red dashed line at
    pixel level (the olive line stays) ✓; toggling both kcal chips
    shows the «Выберите, что показывать» placeholder ✓.
  - Toggling «Целевые показатели» removes ALL THREE dashed goal lines
    (pixel-diff: the 50 %-blended pink/blue/amber rows vanish) while
    the three data lines stay at identical positions ✓.
  - Kept labels verified at pixel level: point value labels, the
    «2100» label, and the «120» / «70» / «230» labels at the right
    edge of the macros plot ✓.
  - Selection persists across the 7D → 30D switch ✓; the 30D axis
    still shows the compressed Dec-14..18 span (stage-0024 revision
    intact) ✓.

## Decisions / notes

- Б/Ж/У are hardcoded in `RowHeader` (the P/C/F were hardcoded too —
  single letters don't justify i18n keys; the Food page's strings in
  this file are Russian-first).
- The «Целевые показатели» chip's square is neutral (`pal.muted`) —
  it stands for three coloured lines as a group.
- The dynamically settable target value the user mentioned ("в
  дальнейшем это будет динамически устанавливаемое число") is OUT of
  scope for this stage — the constant stays `GOAL_KCAL = 2100`; only
  the legend now names the dashed line «Целевой показатель».
