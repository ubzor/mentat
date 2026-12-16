# Stage 0017 — Execution Log

> Live log. Append while working: what was done, key decisions, gotchas.
> Keep it factual and reproducible: commands, file paths, versions, results.

## 2026-12-16

- Reference study: the gluestack `analytics-dashboard` Pro pattern is NOT a
  chart library — the screen is 563 lines of plain React Native drawing SVG
  paths by hand with `react-native-svg` (Defs/LinearGradient/Stop/Path),
  animated with `react-native-reanimated`. Confirmed at three levels:
  1. the official pattern page's "Packages" list
     (lucide-react-native, react-native-reanimated, react-native-safe-area-context,
     react-native-svg, react-native-worklets — ALL already in our package.json);
  2. the live preview's DOM/SVG at mobile width (393×852) and desktop, both
     themes (dark default, `?theme=light`);
  3. the preview's Metro app bundle (`index-ae1b089b…js`, fetched through
     Chrome DevTools Protocol `Network.getResponseBody` from a headless
     Chrome; curl from this server to gluestack.io keeps failing with exit
     56) — the full component logic was recovered (minified, prettier-formatted
     to `/tmp/opencode/gluestack-bundle/index.pretty.js`): data tables,
     chart geometry, previous-period synthesis, every animation constant.
- Extracted constants (dark / light): page bg #000000 / #F4F4F6; card
  #111113 / #FFFFFF; fg #FAFAFA / #0A0A0A; muted #8E8E93 / #6E6E76;
  faint (dashed prev line) #4A4A50 / #C4C4CC; grid line #232327 / #ECECEF;
  segmented track #1A1A1D / #E9E9ED; accent #3B82F6 / #1064FF; up #10B981;
  down #F43F5E.
- Chart geometry: height 168; points x = 8 … width−8 evenly spaced,
  y = 26 + 132·(1−(v−min)/(max−min)); y-range padded by 12% of (max−min) on
  both sides over BOTH series combined; smooth path via `C midX,y0 midX,y1
  x1,y1` (control points share the mid-x); area = line path + `L lastX,168
  L firstX,168 Z` filled with vertical linearGradient accent 0.3 → 0;
  previous period = same geometry, stroke 1.5, dasharray "3 5"; grid lines at
  top = 26 + 132·{0.25, 0.5, 0.75}.
- Interactions recovered: drag-to-inspect via RN responder events on an
  absoluteFill overlay (onResponderGrant/Move → nearest point index
  `clamp(round((x−8)/step))`; release → null); while scrubbing: 1px cursor
  line (top 20, bottom 0, faint color), inverted tooltip pill (radius 7,
  paddingH 7 / V 3, bg = fg, text = card bg, 11px/700) with the point's label,
  headline number shows the point's value, sub-line shows the point's label
  instead of "vs previous N days", scrubbed tick gets fg + weight 700;
  ScrollView `scrollEnabled = scrub === null`. Pulsing end-point marker:
  12×12 halo (opacity 0.45·(1−p), scale 1+1.8·p, loop 1600 ms out-quad) under
  a 13×13 dot (radius 7, borderWidth 2.5 in card color, bg accent).
- Segment control: track radius 14 padding 4; thumb absolutely positioned
  top/left/bottom 4, radius 10, width = innerWidth/3, spring translateX
  (damping 20, stiffness 240, mass 0.7); light theme only: shadow #000
  opacity 0.08 radius 6 offsetY 2. Tab height 34, label 14px/600, selected fg
  else muted.
- KPI card: radius 20 padding 14 borderWidth 1.5 (accent when selected else
  transparent); label 13px/600 (accent when selected else muted); delta
  badge pill radius 999 bg `color + "1F"` (≈12% alpha) with lucide
  ArrowUpRight/ArrowDownRight (11px, strokeWidth 2.6) + text 11px/700
  tabular-nums; bottom row space-between align-flex-end marginTop 12: value
  22px/700 letterSpacing −0.6 + sparkline 58×24 (straight L segments, stroke
  1.8, y = 2 + 20·(1−norm)); sparkline color = selected ? accent :
  (delta ≥ 0 ? emerald : rose). Press: scale 0.97 spring (damping 15,
  stiffness 300).
- Headline number count-up: rAF loop, 700 ms, easeOutCubic
  (v = from + (to−from)·(1−(1−s)³)), replays on target change.
- Chart reveal: wrapper `overflow: hidden` with animated width 0 → full
  (850 ms, Easing.out(Cubic)) whenever the series identity changes
  (period + metric key).
- Entrance stagger (FadeInDown, 420 ms): store row delay 0, periods 70,
  chart card 140, KPI rows 210 / 280, products section 350.
- Demo "Top products" rows: icon chip 42×42 radius 13 bg `tint + "22"`,
  icon 20px tint; name 15px/600 + value 15px/700 tabular; meta row
  (kind + "N sold") 12.5px muted marginTop 2; track height 5 radius 3
  marginTop 8 bg track overflow hidden; bar height 5 radius 3 bg tint,
  width animated 0 → (share / maxShare)·100% with
  withDelay(350 + 80·i, withSpring(damping 18, stiffness 110)); row separator
  borderTop 1 line-color on rows 2..n.
- Original demo data (for reference / bottom section): 7D revenue
  [2140, 2680, 2310, 3020, 3460, 2890, 1900] Mon–Sun; 30D = 10 points
  (Oct 29 … Nov 25, every 3 days); 90D = 12 points (Sep 7 … Nov 23, weekly);
  products: Weekend Derby (Shoes, share .34, #1064FF, Footprints), Canvas
  Tote (Bags, .26, #F59E0B, ShoppingBag), Linen Overshirt (Apparel, .22,
  #10B981, Shirt), Field Watch (Accessories, .18, #EC4899, Watch).
- User decisions (via question round): charts = weight + BP + pulse;
  period switcher 7/30/90 days; bottom section kept as in the original
  (demo content, not data-bound); header duplicates the original (no back
  button in it); BP/pulse show up to 2 points per day (morning + bedtime —
  the "evening" slot has no vital rows per VITALS_BY_SLOT).
- Implementation (all under `apps/expo` unless noted):
  - `src/components/patterns/health-analytics.tsx` (new, ~1400 lines):
    the ported screen. Exact palette tokens (dark: pageBg #000000,
    card #111113, fg #FAFAFA, muted #8E8E93, faint #4A4A50, grid #232327,
    track #1A1A1D, accent #3B82F6; light: #F4F4F6 / #FFFFFF / #0A0A0A /
    #6E6E76 / #C4C4CC / #ECECEF / #E9E9ED / #1064FF; up #10B981,
    down #F43F5E) via `usePalette()` on `useAppScheme()` (live theme
    switch). Exports: `HealthAnalytics` (default), `rowsToCharts(rows,
    now)`, `SAMPLE_CHARTS`, types `ChartsData` / `MetricSeries` /
    `ChartPoint` / `PeriodKey` / `MetricKey`.
  - `src/app/health-charts.tsx` (new): THIN screen — `useAuth` +
    react-query `listHealth(user.id)` (the same cache key the Health tab
    reads) → `rowsToCharts(health, today)` with `useToday()` (stage
    0012 midnight flip = the window anchor) → `<HealthAnalytics/>`.
    Returns null without user/data (same guard style as the tab).
  - `medication-reminders.tsx`: `Actions.onOpenCharts?: () => void`
    (documented in the contract); the header's ChartLine button now calls
    `on.onOpenCharts?.()` (was `onPress={() => undefined}` stub); comment
    block updated.
  - `(tabs)/health.tsx`: `import { router } from "expo-router"`;
    `onOpenCharts: () => router.push("/health-charts")`.
  - `src/i18n/translations.ts`: 21 new keys per locale (`charts_period_*`,
    `charts_systolic/diastolic`, `charts_eyebrow/title/today_badge/
    bell_a11y/vs_previous/no_data/kpi_a11y/top_products/see_all(+_a11y)/
    sold/cat_shoes/bags/apparel/accessories`); ru + en.
  - Reused existing keys: `health_weight`, `health_pulse`, `health_kg`,
    `health_mmhg`, `health_bpm`, `health_chart` (the button label).
- Data semantics implemented (the stage-6 contract): window = last
  7/30/90 local days inclusive (today = the `useToday` midnight date);
  previous window = the days before that; weight = the day's weight row
  (1 point/day); BP/pulse = the slot's bp/pulse row for morning + bedtime
  (up to 2 points/day, oldest→newest). NOTE: one slot can carry BOTH a
  bp row and a pulse row (one row per (kind, date, slot)) — the first
  draft matched on slot only and would have picked the wrong row when a
  slot held both; fixed to match `slot AND kind`. Headline number =
  window average (count-up replays from the previously displayed value);
  delta badge = % vs previous-window average for BP/pulse, ABSOLUTE kg
  difference for weight (readable at kg magnitudes; a stage decision
  beyond the "all %" plan wording); badge hidden when either window is
  empty. Dashed line = the real previous-window series (x-aligned by
  index). X axis = short dates ("5 дек" / "Dec 5"); all labels when
  ≤ 7 points else the reference's 4 tick positions.
- Gotchas / decisions during implementation:
  - `requestAnimationFrame` in `useCountUp` is fine here: four existing
    patterns (nutrition-log, medication-reminders, fitness-today,
    transaction-history, settings) already use rAF in this app.
  - Reanimated 4: `useAnimatedStyle()` handles may only be passed to
    `Animated.View` `style` (not a plain RN `View`) — the KPI card's
    press-scale container had to become `Animated.View` (same
    convention as medication-reminders' `formClip`/`formFade`).
  - Expo Router typed routes: `router.push("/health-charts")` fails
    `tsc --noEmit` until `.expo/types/router.d.ts` is regenerated
    (gitignored local cache, regenerated by `expo start`). Added the
    route entry to the generated file by hand (generator-faithful union
    members) so the gate passes now; the next dev-server start
    regenerates it from `src/app/health-charts.tsx` anyway.
  - `npx expo lint` on this machine is a silent no-op (Node v22.12.0
    < 22.13.0): ran `npx eslint <5 changed files>` directly — clean.
  - KPI card `accessibilityState` uses `{ selected }` (not `{ pressed }`
    — Pressable manages `pressed` itself; project convention from the
    day-chip / med-unit chips).
  - The drag-scrub overlay is a plain RN `View` with responder events
    (`onStartShouldSetResponder={() => true}`,
    `onResponderTerminationRequest={() => false}`) over the plot area;
    index = `clamp(round((locationX − 8) / step))`; the parent ScrollView
    gets `scrollEnabled={scrub === null}` (the reference's
    scroll-lock-during-scrub).
- Device pass (Galaxy A56, the fresh stage-0017 APK — verified the bundle
  inside the APK contains the `charts_eyebrow` / `health-charts` markers
  before installing; demo user, ru + dark theme):
  - The header's ChartLine button opens the new screen; Android back
    returns to the Health tab.
  - Real-data correctness (the demo user has vitals rows for 12-15 and
    12-16 only): headline 7D Weight = **89,7 кг** (avg of 89.6 + 89.8);
    KPI cards Weight **89,7**, Systolic **115** (avg 113 + 117),
    Diastolic **75** (avg 71 + 78, .5 rounds up in toLocaleString),
    Pulse **66** (avg 67 + 64). X-axis ticks "15 дек." / "16 дек."
    (2 points). Header badge "3 сегодня" (3 vital rows dated today).
    No delta badges anywhere (previous windows are empty for all
    metrics) — as expected.
  - 30D / 90D switch: the segment becomes `selected`, the sub-line
    updates to "к предыдущим 30/90 дням", data unchanged (all points
    fall inside the wider window) — correct.
  - KPI selection: tapping "Систолическое" selects it (accent border,
    `selected` a11y state), the headline card switches to
    "Систолическое / 115 мм рт. ст."; tapping Weight back restores it.
  - Chart drag (point "16 дек" → "15 дек"): after release the screen
    returns to idle (average restored, sub-line back to
    "к предыдущим …") — the responder release path works. The
    mid-drag scrub state (cursor + tooltip + number swap) is not
    observable between MCP round-trips (the finger lifts between
    calls) — not visually verified.
  - Pixel sampling (dark theme) against the reference palette: page
    bg #000000 ✓, card bg #111113 ✓, accent chart line #3B82F6
    (1479 px, bbox matching the expected 2-point geometry) ✓, area
    fill #1A2945 (= accent 0.3 alpha blended over the #111113 card —
    exact expected blend) ✓, emerald live dot #10B880 ≈ #10B981 ✓,
    muted label #8E8E93 ✓; the selected KPI card's border carries
    801 accent px vs 0 on the unselected Weight card ✓.
  - Light theme (switched in Settings → Тема → Светлая, chart screen
    re-opened, then reverted to Тёмная): page bg #F4F4F6 ✓, card
    #FFFFFF ✓, fg text #0A0A0A ✓, accent chart line #1064FF (1511 px,
    same bbox as dark) ✓, emerald dot ✓ — the light palette matches
    the reference tokens.

## User-feedback round (2026-12-16 evening)

User requirements after testing the device pass: keep the attached
bottom tab bar on the charts page (tapping «Здоровье» there must land
on the Health tab's MAIN page), remove the "Обзор здоровья" eyebrow,
replace the heart logo chip with a back button (left arrow), rename
"Ментат" → "Сводка здоровья", remove the "N сегодня" badge + the bell,
and show full period names ("7 дней" / "30 дней" / "90 дней").

Implementation:

- **Routing — the charts page is now a screen of the Health tab's
  nested Stack.** `app/(tabs)/health.tsx` → `app/(tabs)/health/index.tsx`
  + new `app/(tabs)/health/_layout.tsx` (`<Stack
  screenOptions={{ headerShown: false }}/>`); the thin screen moved
  `app/health-charts.tsx` → `app/(tabs)/health/charts.tsx` (route
  `/health/charts`). Because the charts screen is pushed INSIDE the
  "health" tab, the Tabs navigator's bottom bar stays attached.
  Android back pops the charts screen off the stack → the main Health
  page. The ChartLine button now does `router.push("/health/charts")`.
- **«Здоровье» tab-item tap → main Health page — explicit handling.**
  Device-verified during the round: tapping the ALREADY-FOCUSED «Здоровье»
  tab item from the charts page is a NO-OP in React Navigation (re-tap of
  a focused tab does not reset a nested stack — the assumption that
  "navigating to the tab's route pops the charts screen" is false;
  expo-router 58 descriptors carry no nested `state` to inspect either).
  So `MentatTabBar` (`app/(tabs)/_layout.tsx`) special-cases it:
  `useSegments()` from expo-router returns the focused screen's segments
  (group names included, e.g. `["(tabs)", "health", "charts"]` — the
  container's `RouteInfoContext` is fed by `getRouteInfoFromState`, which
  walks to the deepest focused route), and when the «Здоровье» item is
  pressed while focused AND the last two segments are `"health"`,
  `"charts"` the bar calls `router.dismissTo("/health")` (SDK 58: "go
  back to an earlier page and remove the pages above it") instead of
  `navigateToTab(route.key)`. Any other tap keeps the original
  `navigateToTab(route.key)` behaviour.
- **Header** (`health-analytics.tsx`): the 44×44 logo chip with
  `HeartPulse` became a `GPressable` with `ArrowLeft` (20 px,
  `pal.fg` on `pal.card`, radius 14 — the reference chip's geometry)
  calling `Actions.onBack` (new `Actions` type on the pattern, same
  convention as medication-reminders); the thin screen passes
  `on={{ onBack: () => router.back() }}`. The eyebrow RNText, the
  `LiveBadge` component (pulsing emerald dot + "N сегодня") and the
  decorative bell `GPressable` are removed entirely — including
  `todayCount` from `ChartsData` / `rowsToCharts` / `SAMPLE_CHARTS`
  and the `charts_eyebrow` / `charts_today_badge` / `charts_bell_a11y`
  i18n keys (ru + en). New key `charts_back` ("Назад" / "Back") = the
  button's a11y label. Title value: `charts_title` "Ментат" →
  "Сводка здоровья" ("Mentat" → "Health summary").
- **Segmented control**: the visible text was the internal PeriodKey
  ("7D"…); it now renders `t(p.ariaKey)` — the existing
  `charts_period_*` values ("7 дней"… / "7 days"…), previously used
  only as a11y labels. The internal keys and the `periods` record
  stay "7D/30D/90D".
- **Typed routes** (`.expo/types/router.d.ts`, gitignored): replaced
  the hand-added `/health-charts` members with the generator-faithful
  `` `${'/(tabs)'}/health/charts` | `/health/charts` `` form in all
  four union positions (the file regenerates on the next
  `expo start` anyway).
- Gates after the revision: `pnpm --filter mentat-mobile typecheck`
  ✓, ESLint on the 6 changed app files ✓ (exit 0, no findings),
  `pnpm --filter @mentat/db typecheck` ✓, `tsc --noEmit` (apps/next,
  no server changes) ✓. (`npx expo lint` remains the Node-version
  no-op on this machine.)

## User-feedback round 2 (2026-12-16 night) — multi-metric chart

User requirements (verbatim, ru): the metric picker below the chart
should keep ONLY the name in each item (Систолическое/Диастолическое
shortened to Сист./Диаст.), with a coloured square in front of the name
— "именно этим цветом будем рисовать график для него" (the square's
colour = the line colour); the four items fit in ONE row; items can be
multi-selected and all selected ones are drawn on the chart at the
same time. Follow-up decisions A/B/C from the plan discussion:
(A) no numbers ABOVE the chart at all — "показать цифры по месту, на
самом графике" (the numbers live on the chart); (B) "что за пунктир? не
вижу что это" — the user never saw the dashed previous-period line
(the demo user's previous windows are empty), so it goes away together
with the delta badge; (C) fill ALL lines with their gradients.

Implementation (all in `apps/expo`):

- **Per-metric colours** (`health-analytics.tsx`): `METRIC_COLORS` +
  `metricColor(key, pal)` — weight #3B82F6/#1064FF (the screen accent),
  systolic #F43F5E (rose), diastolic #10B981 (emerald), pulse
  #F59E0B/#D97706 (amber). The old `UP`/`DOWN` constants left the
  palette (their only consumers were the removed delta badge /
  sparkline colouring).
- **`MetricMeta`**: `labelKey`/`unitKey`/`deltaMode` → `shortKey`
  (legend chip label) + `decimals`.
- **Dead code removed** (with their last consumers): `avgOf`,
  `computeDelta`, `useCountUp` (rAF loop), `DeltaBadge`, `Sparkline`,
  `mapPoints` (the old index-based x mapper); `ArrowDownRight` /
  `ArrowUpRight` imports; `useRef` import (was only `useCountUp`'s
  from-ref).
- **`KpiCard` → `LegendChip`**: the 2×2 KPI cards became a single row
  of four chips (each `flex: 1`, height 44, radius 14, paddingH 8):
  12×12 square (radius 3) in the metric's exact line colour + the
  short name (13 px, muted/600 unselected → fg/700 selected);
  selected = metric-coloured 1.5 px border (+ soft coloured shadow in
  light theme); MULTI-select toggle; press-scale 0.97 spring
  (damping 15, stiffness 300 — the KPI card's constant); a11y
  `selected` state.
- **`HealthChart` rewritten for N series on a shared DATE axis**:
  - X axis = one slot per unique date across the selected series
    (ISO dates sort lexically); slot width = (width−2·8)/nSlots. A day
    with two measurements of a metric (morning + bedtime) takes two
    positions at 0.28/0.72 of its slot's width; a single measurement
    sits at the slot centre; with a single date slot the sub-positions
    span the full plot width.
  - Y axis = min/max over ALL selected series' points, padded 12% of
    (max−min) both sides (the reference's algorithm, now over the
    combined set).
  - Per series: smooth cubic line (stroke 2.5) in its own colour +
    its own vertical-gradient area fill (0.3 → 0, the reference's
    stop opacity).
  - Value labels ("цифры по месту"): when the total point count over
    the selected series ≤ 12 EVERY point carries a label in the
    series' colour above it (SVG `Text`, 12 px/600); otherwise only
    each series' LAST point does (90D × 2/day × 4 metrics would be
    unreadable). A collision pass (sort by x then y; push a label down
    15 px when the previous one is < 28 px away in x AND < 15 px in y).
    Labels clamp into the plot horizontally (x ∈ [20, width−20]) and
    vertically (y ≥ CHART_TOP−6).
  - Scrubbing is SLOT-based now: grant/move map `locationX` to the
    nearest slot centre; the cursor line sits at the slot centre; each
    selected series shows a dot on its LATEST measurement of that
    date; the inverted tooltip is multi-line (date row + one row per
    selected metric present on that date: 8×8 coloured square + the
    value, tabular-nums).
  - Idle markers: the pulsing halo + card-bordered dot on EVERY
    selected series' last point, in the series' colour.
  - Axis ticks: every date slot when ≤ 7 slots, else the reference's
    4 positions (first / two thirds / last).
  - Reveal clip (width 0 → full, 850 ms) replays on `id` =
    `${period}-${selected.join(".")}` (period switch OR selection
    change).
- **Screen body** (`HealthAnalytics`): state `selected: MetricKey[]`
  (default `["weight"]`); chip tap toggles the metric in/out (and
  clears the scrub). The headline card lost its label row, delta
  badge, 40 px number + unit and the "vs previous N days" sub-line —
  it is the chart card itself. Empty states: nothing selected →
  `charts_select_metric`; selected but the window has no points →
  `charts_no_data` (both reuse the 168-px chart height placeholder).
- **i18n** (`translations.ts`, ru + en): added `charts_weight_s`
  ("Вес"/"Weight"), `charts_systolic_s` ("Сист."/"Sys."),
  `charts_diastolic_s` ("Диаст."/"Dia."), `charts_pulse_s`
  ("Пульс"/"Pulse"), `charts_select_metric` ("Выберите
  параметр"/"Select a metric"); removed the now-dead `charts_systolic`,
  `charts_diastolic`, `charts_vs_previous`, `charts_kpi_a11y`.
- Data contract unchanged: `rowsToCharts` still maps `prev` points
  (documented in the file header: the feature is one render pass away
  from coming back).
- Gates: `pnpm --filter mentat-mobile typecheck` ✓; ESLint on the
  changed app files ✓ (exit 0 — after removing the then-unused
  `useRef` import).
- The APK for this round also carries the round-1 tab-bar fix
  (`MentatTabBar` + `useSegments()` + `router.dismissTo("/health")`),
  which was built but not yet installed when this round started.

### Round-2 revision (user report: "the chart became half-width")

First device look at the multi-metric build: with 2 dates the drawn
line spanned only the MIDDLE of the plot (device x ≈ 335…745 of the
~850 px plot) — the user saw it as a half-width chart. Cause: the
slot-based X layout put each date's points at the CENTRE of its slot
(slot 0 centre = 8 + slotW/2, slot 1 centre = 8 + 3·slotW/2), so with
2 slots the outer half of the plot on each side stayed empty. The old
single-series mapper pinned the first/last points to the plot edges
(x = 8 … width−8).

Fix (`HealthChart` geo): date centres now span the plot edge-to-edge —
first date at x = 8, last date at x = width−8, intermediate dates even
between them (`centers[di] = CHART_SIDE + spanW·di/(nSlots−1)`). With
2 dates that reproduces the pre-revision geometry exactly. The
morning/bedtime split stays: two positions ±inset around the date's
centre, `inset = min(14 dp, 22% of the date gap)` (dense 90D data →
the inset shrinks to a fraction of the date gap), clamped into the
plot. Cursor line, scrubbing and the axis ticks all read the same
`centers` array (`slotCenterX = centers[i]`).

Side note from the device pixel audit (the same screenshot): the
SVG `Text` value labels ARE rendered (they are not in the
accessibility tree — react-native-svg Text exposes no a11y node — so
their presence was verified by pixel row-profiles: the label glyph
bands sit ~10 dp above each point's line band, in the series' colour).

Device pass after the half-width fix (A56, demo user, ru + dark):

- Default state (weight only): the line now spans the FULL plot width
  (device x ≈ 126…960 across the ~850 px plot — previously
  x ≈ 335…745, i.e. the middle half). Value labels "89,6" / "89,8"
  rendered at the two points (blue glyph bands verified by pixel
  row-profile). NOTE: with a single selected metric whose two values
  differ by 0.2 kg, the reference's 12%-of-(max−min) padding stretches
  them across the whole plot height — same behaviour as the
  pre-revision build, not a regression.
- Multi-select: "Сист." → blue + rose lines, both full width, no
  amber/emerald px; +"Диаст." → emerald joins; +"Пульс" → all four
  lines full width (pixel x-extents 126…960 for every colour).
- **Round-1 fix finally device-verified**: tapping the «Здоровье» tab
  item from the charts page now lands on the Health tab's MAIN page
  ("среда" day selector + Вес/Давление/Пульс cards) —
  `MentatTabBar`'s `useSegments()` + `router.dismissTo("/health")` path
  works. (The round-1 build's re-tap was a no-op — that is what the
  fix was for.)
- "Назад" header button from the charts page → main Health page ✓.
- Android BACK from the charts page → main Health page ✓.
- Tab switching from the charts page: tap «Еда» → Food tab ✓; tap
  «Здоровье» back → the charts page is STILL open (it remains on top
  of the tab's nested Stack — standard stack behaviour) ✓.
- Period switch "90 дней" on the new engine: segment selected, chart
  re-reveals, line full width ✓.
- Light theme (Settings → Тема → Светлая, charts re-checked, then
  reverted to Тёмная): page bg #F4F4F6 ✓, card #FFFFFF ✓, weight line
  #1064FF full width ✓, selected chip border in the metric's light
  variant ✓.
- Mid-drag tooltip state remains MCP-unobservable (the finger lifts
  between round-trips); the release path and the idle state are
  verified.
