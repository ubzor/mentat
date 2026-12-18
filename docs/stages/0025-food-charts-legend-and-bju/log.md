# Stage 0025 — Execution Log

> Live log. Append while working: what was done, key decisions, gotchas.
> Keep it factual and reproducible: commands, file paths, versions, results.

## 2026-12-18

- Stage created from the user's follow-up message after stage 0024
  closed. Two parts: (1) P/C/F → Б/Ж/У everywhere the macros are
  abbreviated (the user spotted it in the food log's daily entries
  list); (2) the «Графики питания» page gains a legend below each
  chart ("выбор что показывать") in the Health-charts style, and the
  card titles/subs above the plots are removed ("убрать надписи над
  графиками ... повторяем то как это сделано на графике здоровья").
- Codebase survey:
  - The ONLY rendered P/C/F in the whole app is `RowHeader` in
    `nutrition-log.tsx` (lines ~1714-1731 pre-edit): `P <num>` in
    `pal.protein`, `C <num>` in `pal.carbs`, `F <num>` in `pal.fat` —
    display order was protein → carbs → fat. All other "P – C – F –"
    hits were comments (8 places) or SVG path-syntax comments
    (`C midX,y ...` — NOT macro letters, left untouched).
  - The Health-charts convention to copy (health-analytics.tsx):
    the chart card has NO title/sub-line ("the card is the chart
    itself"); a row of `LegendChip`s sits BELOW the chart on the page
    background (height 44, radius 14, 12×12 square whose colour IS the
    line colour, MULTI-select toggle, selected = coloured border +
    brighter label, press-scale 0.97 spring); the chart's `id` includes
    the selection set so the reveal replays; the tooltip shows one row
    per SELECTED metric; point value labels stay ("цифры по месту").
  - i18n: existing keys `protein`/`fat`/`carbs` ("Белки"/"Жиры"/
    "Углеводы") are reused for the macro chips; stage-0024's card-title
    keys (`food_charts_kcal_title` / `_kcal_sub` / `_macros_sub`)
    become unused → removed.
- Implementation decisions:
  - Б/Ж/У display order = protein → fat → carbs (the conventional БЖУ
    order the user asked for: "только в правильной последовательности").
    The values move with their letters (Ж now takes `entry.f`, У takes
    `entry.c`).
  - Б/Ж/У hardcoded in `RowHeader` (the P/C/F were hardcoded too — no
    i18n round-trip for single letters; the Food page's strings in this
    file are Russian-first).
  - The "Целевые показатели" chip on the macros chart toggles all
    THREE dashed goal lines as a group (the user's wording lists it as
    one item); its square is neutral (`pal.muted`) since it stands for
    three coloured lines.
  - The "Целевой показатель" chip (kcal chart) uses `pal.danger` (the
    red of the dashed 2100 line).
  - Kept on the plots: point value labels + the dashed lines' value
    labels ("2100"/"120"/"70"/"230") — they carry numbers, the legend
    carries what the lines are (the user's own rationale covers only
    the "what they show" inscriptions).
  - The chip rows render only when the period has data (toggling series
    with zero points is pointless).
  - Nothing selected in a chart → `food_charts_select_series`
    placeholder («Выберите, что показывать»), distinct from
    `charts_no_data` («Нет данных за этот период»).
- Files changed (working tree, uncommitted per repo policy):
  - `apps/expo/src/components/patterns/nutrition-log.tsx` — RowHeader
    macro sub-line Б/Ж/У + 7 comment updates.
  - `apps/expo/src/components/patterns/food-analytics.tsx` — header
    doc comment rewritten (stage-0025 section), `LegendChip` added
    (~110 lines), `ChartCard` de-titled, per-chart selection state +
    filtered series/refLines + selection-keyed chart ids + two chip
    rows in the JSX.
  - `apps/expo/src/i18n/translations.ts` — +4 keys (ru+en), −3 keys
    (ru+en).
- Stage gate so far: `pnpm --filter mentat-mobile typecheck` exit 0;
  `npx eslint` on the three changed files exit 0 (`npx expo lint` is a
  no-op on this machine's Node v22.12.0 — same as stages 0017/0024).

- Rebuild: `./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a`
  BUILD SUCCESSFUL in 1m 29s; installed on the A56 with `adb install -r`.

- FINAL device pass on the fixed build (Galaxy A56, `R5GL33BX2PZ`; the
  device is in DARK theme — pixel assertions use the dark palette:
  card #141511, olive #9CC25A=(156,194,90), danger #FF6369, protein
  #F07C96, fat #6CA6F6, carbs #F0BE45; the goal lines render at opacity
  0.5/0.65 so their on-screen colour is the blend over the card bg):
  - Food log entry rows show «Б x · Ж y · У z» in the right order with
    the values bound to the right fields: паштет с индейкой «Б 3 ·
    Ж 4 · У 1», ржаной хлеб «Б 3,3 · Ж 1,5 · У 13,2», груша «Б 0,4 ·
    Ж 0,1 · У 24,1» (pear's 24.1 g correctly under У, not C) ✓.
  - Charts page: NO title/sub-line above either plot (the old
    «Съедено за день · максимум 2100 ккал» / «Белки · Жиры · Углеводы»
    texts are gone from the accessibility tree) ✓.
  - Legend chip row below the kcal chart: «Съеденные калории» (olive
    square) + «Целевой показатель» (red square), both 481×124 px
    (171 dp × 44 dp @ density 2.8125), selected by default ✓.
  - Legend chip row below the macros chart: «Белки» / «Жиры» /
    «Углеводы» (line-coloured squares) + «Целевые показатели» (neutral
    square), 226×124 px each ✓.
  - Toggle «Целевой показатель» OFF → the red dashed 2100 line is GONE
    at pixel level (no reddish pixels in the plot band), the olive
    data line stays; chip loses its `selected` state ✓.
  - Toggle BOTH kcal chips OFF → the placeholder «Выберите, что
    показывать» renders in the card (distinct from «Нет данных за
    этот период») ✓; re-enabling restores the chart.
  - Toggle «Целевые показатели» OFF → ALL THREE dashed goal lines
    disappear from the macros plot (pixel-diff: the 50 %-blended
    pink/blue/amber rows at y≈1687-1690 / y≈1731-1751 / y≈1560-1593
    are absent), while the three full-opacity data lines stay at the
    exact same positions ✓.
  - KEPT labels verified at pixel level: the point value labels (olive
    text above the Dec-15 point), the red «2100» label above the
    dashed limit line, and the «120» / «70» / «230» labels at the
    right edge of the macros plot (blended-colour text pixels present
    in all three) ✓.
  - Selection persists across period switches: with
    «Целевые показатели» OFF, switching to «30 дней» keeps it OFF
    (the Health-page behaviour) ✓; the 30D axis still shows the
    compressed Dec-14..18 span (stage-0024 revision intact) ✓.
- Gotcha #6 (device tooling): the A56 was switched to DARK theme at
  some point between stage-0024 and this pass — every pixel assertion
  has to use the dark palette blends, not the light-theme ones (the
  first "goal lines absent?" scan assumed a white card bg and
  produced useless all-dark rows).
- Stage gate (final): typecheck exit 0, ESLint exit 0, device pass all
  green → all acceptance criteria in task.md pass → status `done`.
