# Stage 0017 — Final Report

**Completed:** 2026-12-16 (device pass finished the same evening; all
stage changes uncommitted in the working tree — commit only on explicit
user command)

## 1. What was done

The Health tab header's ChartLine button (a stage-0013 stub) now opens a
new **"Health charts"** screen — a faithful native reconstruction of the
gluestack "Analytics dashboard" Pro pattern (recovered from its public
live preview + Metro JS bundle, the same method as stages
0004/0005/0007/0009/0010), running on the user's real `health_entries`
data.

- **The chart engine is NOT a library** — exactly like the original:
  hand-drawn SVG via `react-native-svg` (Defs/LinearGradient/Stop/Path).
  The reference's exact geometry is reused: height 168, plot y = 26…158,
  x = 8…width−8 evenly spaced, y-range padded 12% over BOTH series,
  smooth cubic segments (`C midX,y0 midX,y1 x1,y1`), vertical-gradient
  area fill (accent 0.3 → 0), dashed previous-period line (1.5,
  "3 5"), three grid lines, pulsing end-point marker (halo 1600 ms loop
  + card-bordered dot).
- **`src/components/patterns/health-analytics.tsx`** (new): the ported
  screen — the original palette tokens (dark: page #000000, card
  #111113, fg #FAFAFA, muted #8E8E93, faint #4A4A50, grid #232327,
  track #1A1A1D, accent #3B82F6; light: #F4F4F6/#FFFFFF/#0A0A0A/
  #6E6E76/#C4C4CC/#ECECEF/#E9E9ED/#1064FF), the duplicated header row
  (44 px logo chip with the HeartPulse glyph, eyebrow + title,
  pulsing-dot "N сегодня" badge, decorative bell — simplified in the user-feedback
   round, see below), the 7D/30D/90D
  segmented control (spring thumb, damping 20 / stiffness 240 / mass
  0.7), the headline card (metric label + delta badge + count-up
  number + "к предыдущим N дням" + the interactive chart), the 2×2 KPI
  grid (Weight / Systolic / Diastolic / Pulse — sparklines, accent
  border on the selected card, press-scale spring), and the reference's
  "Top products" demo section **kept as-is, NOT data-bound** (user
  decision). All reference animations ported: staggered FadeInDown
  entrances (0/70/140/210/280/350 ms), chart reveal clip (width
  0→full, 850 ms, Easing.out(Cubic)) on every period/metric switch,
  count-up (rAF 700 ms easeOutCubic), marker halo loop, live-dot pulse
  loop, demo-bar springs (withDelay 350+80·i).
- **Drag-to-inspect** (the reference's signature interaction): a
  responder-event overlay over the plot area maps touch x to the
  nearest point; while scrubbing — 1 px cursor line, inverted tooltip
  pill with the point's date, the headline number swaps to the point's
  value, the sub-line shows the date, the scrubbed tick highlights, and
  page scrolling is disabled (`scrollEnabled={scrub === null}`);
  release resets to idle.
- **Data semantics** (real `health_entries`): window = the last
  7/30/90 local days inclusive; previous window = the days before that.
  Weight = 1 point/day (the day's weight row); BP/pulse = up to 2
  points/day (morning + bedtime rows, in order). Headline number =
  window average; delta badge = % vs the previous window's average for
  BP/pulse, **absolute kg** for weight (a stage decision — more
  readable at kg magnitudes); badge hidden when either window is
  empty. The dashed line is the REAL previous-window series (the
  reference synthesized a sine-wiggle fake — demo-only). X axis = short
  dates; all labels when ≤ 7 points else 4 tick positions like the
  reference. Empty window → "Нет данных за этот период" placeholder.
- **`src/app/(tabs)/health/charts.tsx`** (new; created root-level at
  `src/app/health-charts.tsx` and moved into the Health tab's nested
  Stack in the user-feedback round): the thin screen (the
  screen-thin + pattern-component convention) — `useAuth` + react-query
  `listHealth(user.id)` (the same cache key the Health tab reads) →
  `rowsToCharts(health, today)` (stage-0012 midnight-flip anchor) →
  `<HealthAnalytics on={{ onBack: () => router.back() }}/>`.
- **Wiring**: `Actions.onOpenCharts?: () => void` in
  `medication-reminders.tsx`; the ChartLine button calls it (was
  `onPress={() => undefined}`); the Health tab (now
  `(tabs)/health/index.tsx`) passes
  `router.push("/health/charts")`.
- **i18n** (ru + en): 19 final-state keys per locale
  (`charts_period_*`, `charts_weight_s/systolic_s/diastolic_s/pulse_s`
  short legend names, `charts_back/title/no_data/select_metric`,
  `charts_top_products/see_all(+_a11y)/sold/cat_*`; the round-1 set was
  19 keys too, with different membership — `charts_eyebrow/
  today_badge/bell_a11y` removed and `charts_back` added in round 1;
  `charts_systolic/diastolic/vs_previous/kpi_a11y` removed and the four
  short names + `charts_select_metric` added in round 2). Reused
  existing keys where possible.
- **No new dependencies** — react-native-svg, reanimated, worklets,
  lucide were all already installed.

### User-feedback round (2026-12-16 evening, after the device pass)

The user tested the screen on the device and required five changes,
all implemented and re-verified:

- **The attached bottom tab bar stays on the charts page.** The route
  was root-level, so the tab bar disappeared. The page is now a screen
  of the Health tab's **nested Stack** (`app/(tabs)/health/_layout.tsx`
  → `Stack`, `index.tsx` = the old tab screen, `charts.tsx` = the thin
  screen; route `/health/charts`). Pushed inside the "health" tab, the
  Tabs navigator's bar remains attached. **Tapping the «Здоровье» tab
  item from the charts page returns to the Health tab's main page** —
  this needed EXPLICIT handling: React Navigation's re-tap of an
  already-focused tab is a no-op (it does not reset the nested stack;
  verified on the device), so `MentatTabBar`
  (`app/(tabs)/_layout.tsx`) checks `useSegments()` — when the focused
  screen is `(tabs)/health/charts` and the «Здоровье» item is pressed,
  it calls `router.dismissTo("/health")` (pops the charts screen)
  instead of the usual `navigateToTab`. Android back pops the charts
  screen the same way.
- **Header simplification**: the "Обзор здоровья" eyebrow removed; the
  heart logo chip replaced by a **back button** (`ArrowLeft`,
  `Actions.onBack` → `router.back()`); the title "Ментат" renamed to
  **"Сводка здоровья"** ("Health summary"); the "N сегодня" pulsing
  badge and the decorative bell removed (with their dead code —
  `LiveBadge`, `todayCount`, 3 i18n keys; new `charts_back` key for the
  button's a11y label).
- **Segmented control shows full names**: "7 дней" / "30 дней" /
  "90 дней" ("7/30/90 days" in en) instead of "7D/30D/90D" — the
  existing `charts_period_*` values, previously a11y-only labels, are
  now the visible text.

### User-feedback round 2 (2026-12-16 night) — multi-metric chart

The user re-shaped the metric picker and the chart itself:

- **The 2×2 KPI cards became a SINGLE ROW of four legend chips**:
  12×12 coloured square + short name only (Вес / Сист. / Диаст. /
  Пульс; en: Weight / Sys. / Dia. / Pulse). The square's colour IS the
  colour the metric's line is drawn in (weight = the screen accent
  #3B82F6/#1064FF, systolic rose #F43F5E, diastolic emerald #10B981,
  pulse amber #F59E0B/#D97706). Selected chip = metric-coloured border
  + brighter label; MULTI-select (0…4 at once), a11y `selected`.
- **Every selected metric is drawn on the shared chart at the same
  time**, each in its own colour with its own gradient area fill (user
  explicitly wanted ALL lines filled). The X axis is now DATE-based
  (one slot per unique date across the selected series; a day with two
  measurements takes two close positions inside its slot) so weight
  (1 pt/day) and BP/pulse (up to 2 pt/day) stay aligned; the Y range
  is min/max over all selected series + the reference's 12% padding.
- **The numbers moved ONTO the chart** ("цифры по месту"): the
  headline card lost its big number, the delta badge and the "vs
  previous N days" sub-line entirely — the card is the chart itself.
  Value labels in the series' colour sit at every point when the total
  point count ≤ 12, else at each series' last point; drag-to-inspect
  shows a multi-line tooltip (date + one coloured-square row per
  selected metric with the day's latest value).
- **The dashed previous-period line and the whole previous-window
  mechanism are gone** (the user never saw the line — the demo user's
  previous windows are empty — and its only consumer, the delta badge,
  was removed in the same round). `rowsToCharts` still maps `prev`
  points, so the feature is one render pass away from coming back.
- Dead code removed with them: `avgOf`, `computeDelta`, `useCountUp`,
  `DeltaBadge`, `Sparkline`, `mapPoints`, the `UP`/`DOWN` palette
  tokens, `ArrowDownRight`/`ArrowUpRight` imports.

## 2. Verification

- Typechecks: `pnpm --filter mentat-mobile typecheck`,
  `pnpm --filter @mentat/db typecheck`, `npx tsc --noEmit` (apps/next —
  no server changes) — clean. ESLint (direct, the 5 changed files)
  clean. (`npx expo lint` on this machine prints only a Node-version
  warning and exits 0 without linting — Node v22.12.0 < required
  22.13.0; same no-op as stage 0015.)
- **Device pass (Galaxy A56, fresh stage-0017 APK, demo user, ru +
  dark):**
  - The header's ChartLine button opens the screen; Android back
    returns to the Health tab.
  - **Real-data correctness** (demo user has vitals for 12-15/12-16
    only): headline 7D Weight = **89,7 кг** (avg 89.6/89.8), Systolic
    **115** (avg 113/117), Diastolic **75** (avg 71/78), Pulse **66**
    (avg 67/64) — every value matches the hand-computed expectation;
    x-axis "15 дек." / "16 дек."; badge "3 сегодня"; no delta badges
    (previous windows empty) — all correct.
  - 30D/90D switch: segment selected, sub-line "к предыдущим 30/90
    дням", data correctly unchanged (all points inside the wider
    window).
  - KPI selection: tapping "Систолическое" selects it (accent border +
    `selected` a11y state) and the headline card switches to
    "Систолическое / 115 мм рт. ст."; selecting Weight back restores
    it.
  - Chart drag (right point → left point): release correctly resets to
    idle (average restored, sub-line back). The mid-drag scrub state
    (cursor + tooltip + number swap) is not observable between MCP
    round-trips — not visually verified.
  - **Pixel sampling** (the model has no image input): page bg
    #000000 ✓, card #111113 ✓, accent line #3B82F6 (bbox matching the
    expected 2-point geometry) ✓, area fill #1A2945 = the exact
    expected blend of accent 0.3 over the #111113 card ✓, emerald
    live dot #10B880 ≈ #10B981 ✓, selected-KPI accent border vs
    0 px on the unselected card ✓.
  - **Light theme** (Settings → Тема → Светлая → screen re-opened →
    reverted to Тёмная): page bg #F4F4F6 ✓, card #FFFFFF ✓, fg
    #0A0A0A ✓, accent line #1064FF (same geometry as dark) ✓, emerald
    dot ✓ — both themes match the reference palette.

### Round-2 verification (multi-metric chart + tab-bar fix, A56)

- **Full-width line**: default state (weight only) spans device
  x ≈ 126…960 across the plot (the first multi-metric build drew the
  middle half only — user-reported, fixed by pinning the first/last
  dates to the plot edges). Value labels ("89,6"/"89,8") verified by
  pixel row-profiles (SVG Text is absent from the accessibility tree).
- **Multi-select**: 2 metrics → blue + rose lines (no amber/emerald
  pixels); all 4 → four full-width lines, each in its own colour.
- **«Здоровье» tab re-tap from the charts page → main Health page**
  (the round-1 no-op, fixed by `useSegments()` +
  `router.dismissTo("/health")` in `MentatTabBar`) — device-verified.
- "Назад" header button → main Health page ✓; Android BACK → main
  Health page ✓; «Еда» tab from the charts page → Food tab ✓ and
  returning to «Здоровье» keeps the charts page on top of the tab's
  stack ✓; "90 дней" switch re-reveals the full-width chart ✓.
- **Light theme**: page #F4F4F6 ✓, card #FFFFFF ✓, weight line
  #1064FF ✓, selected chip border in the metric's light variant ✓
  (reverted to Тёмная afterwards).
- Gates for the round: typecheck ✓, ESLint on the changed files ✓
  (exit 0). APK bundle markers verified before install (new keys
  present as UTF-16LE/ASCII string-table entries; removed keys
  absent).

## 3. Gotchas worth remembering

- **Expo Router typed routes**: `router.push("/health-charts")` fails
  `tsc --noEmit` until `.expo/types/router.d.ts` (gitignored local
  cache) is regenerated by a dev-server start. For the gate it was
  extended by hand with generator-faithful union members; the next
  `expo start` regenerates it from the route file anyway. Any future
  new root-level route hits the same wall.
- **Reanimated 4**: `useAnimatedStyle()` handles may only be passed to
  `Animated.View` `style`, never a plain RN `View` (TS2322 otherwise)
  — same convention as medication-reminders' `formClip`/`formFade`.
- **One slot can carry BOTH a bp row and a pulse row** (one row per
  (kind, date, slot)): the first draft of `rowsToCharts` matched on
  slot only and would have read the wrong kind's value when a slot
  held both — the lookup matches `slot AND kind`.
- **React Navigation tab re-tap is a no-op**: tapping an ALREADY-
  FOCUSED tab item does nothing — it does not reset/re-index a nested
  stack (device-verified on the charts page: the screen stayed). To
  "return to the tab's main page" on re-tap you must handle it
  explicitly in the custom tab bar: `useSegments()` from expo-router
  (the container's `RouteInfoContext` is fed by `getRouteInfoFromState`,
  which walks to the deepest focused route, so the tab bar sees
  `["(tabs)", "health", "charts"]`) + `router.dismissTo("/health")`.
  expo-router 58 route descriptors carry no nested `state`, so this
  cannot be inspected from the tab-bar props instead.
- **The Food tab's selected day sticks after midnight** (observed
  during the pass, pre-existing, NOT this stage's code): the app
  process survived 12-15 → 12-16 and `NutritionLogPattern`'s
  `selected` index state pointed at the index that is now yesterday —
  the header showed "вторник, 15 декабря" instead of "Сегодня" until
  the day strip was tapped. Candidate for a follow-up fix
  (re-anchor `selected` when `useToday()` flips).
- **The app process outlives the date**: after a host reboot + reinstall
  the app had been running since yesterday — `mobile_launch_app` just
  foregrounds it. Anything date-anchored in screen-local state can go
  stale across midnights (see the Food-tab note above).

## 4. Hand-offs

- **Uncommitted working tree**: all stage-0017 changes sit uncommitted
  (repo rule: commit/push only on the user's explicit command). The
  installed APK at `apps/expo/android/app/build/outputs/apk/release/
  app-release.apk` (arm64-only, 44 MB) carries BOTH user-feedback
  rounds (tab-bar routing + header/period simplifications, and the
  multi-metric chart) plus the «Здоровье» re-tap fix in `MentatTabBar`.
- **The demo "Top products" section is intentionally data-less**
  (user decision: "оставить пока как есть, не привязываясь к данным") —
  the original's demo products/sales stay as static content.
- **Mid-drag scrub state unverified** (MCP limitation — the finger
  lifts between round-trips); the release path is device-verified.
  The logic is a 1:1 port of the reference's recovered code.
- **Back button**: added in the user-feedback round — the header's
  left-arrow button (`Actions.onBack` → `router.back()`), replacing the
  reference's logo chip. Returning to the Health tab's main page also
  works via the tab bar («Здоровье» item — explicit `useSegments()` +
  `router.dismissTo("/health")` handling in `MentatTabBar`, see the
  gotcha above) and Android back, because the page is a screen of the
  tab's nested Stack.
