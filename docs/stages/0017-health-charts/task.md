# Stage 0017: Health charts page

**Status:** in progress
**Started:** 2026-12-16

## 1. Goal

A new "Health charts" screen opened from the ChartLine button in the Health tab
header — the screen's structure, styling and interactions reconstructed from
the gluestack `analytics-dashboard` Pro pattern (public live preview + its
Metro JS bundle, as in stages 0004/0005/0007/0009/0010), rendered on our real
`health_entries` data.

## 2. Scope

- In:
  - New route `src/app/health-charts.tsx` (root-level stack screen, the first
    non-tab screen outside `(auth)`).
  - Screen body `src/components/patterns/health-analytics.tsx`: a faithful port
    of the analytics-dashboard layout — original header row (logo chip +
    kicker/title + pulsing-dot badge + bell button), segmented 7D/30D/90D
    control with a spring-sliding thumb, headline card (metric label + delta
    badge + count-up number + "vs previous N days" + interactive chart), 2×2
    KPI grid (Weight / Systolic / Diastolic / Pulse, sparklines, selected
    border), and the "Top products"-style demo section (static content, NOT
    data-bound, per user decision).
  - Chart engine hand-drawn on `react-native-svg` (the same "library" as the
    original — there is no chart library there): smooth cubic line
    (`M x0,y0 C midX,y0 midX,y1 x1,y1 …`), vertical-gradient area fill,
    dashed previous-period line, 3 grid lines, pulsing end-point marker,
    drag-to-inspect (cursor line + inverted tooltip + big number switches to
    the point's value + axis tick highlight, page scroll disabled while
    scrubbing).
  - All original animations ported with `react-native-reanimated`
    (already installed): staggered FadeInDown entrances, segmented-thumb
    spring, chart reveal-clip (width 0→100%, 850 ms), count-up number
    (rAF easeOutCubic 700 ms), marker halo pulse loop (1600 ms), live-dot
    pulse loop (1400 ms), KPI press-scale spring, demo-section bar grow
    springs.
  - Data semantics on real `health_entries`: window = last 7/30/90 days
    inclusive; weight = morning measurement (1 point/day); systolic /
    diastolic / pulse = up to 2 points/day (morning + bedtime, in order);
    headline number = window average; delta badge = % vs the previous window's
    average (hidden when the previous window has no data); dashed line = real
    previous-window series (x-aligned by index, omitted when empty); x-axis
    = dates (all labels when ≤ 7 points, else 4 ticks like the original);
    empty window → "no data" placeholder.
  - Button wiring: `Actions.onOpenCharts?` in
    `components/patterns/medication-reminders.tsx` (replaces the
    `onPress={() => undefined}` stub), `(tabs)/health.tsx` passes
    `router.push("/health-charts")`.
  - i18n keys (ru + en) for the new screen.
  - Stage docs + index row.

- Out (explicitly NOT doing in this stage):
  - No new dependencies (react-native-svg + reanimated + worklets + lucide are
    all already installed).
  - No data-binding of the bottom "Top products"-style section (demo content
    as in the original, per user decision).
  - No web-app changes (the screen is mobile-only; the sync API is untouched —
    the data already exists in `health_entries`).
  - No changes to the vitals-entry UI or the `meds`/`health_entries` schema.
  - No back button inside the cloned header (back = system Android back /
    iOS edge swipe), per the "duplicate the original header" decision.

## 3. Plan

1. Stage docs (`task.md`, `log.md`) + index row in `docs/README.md`.
2. `src/components/patterns/health-analytics.tsx` — the ported screen (palette
   tokens, header, segmented control, headline card + chart engine, KPI grid,
   demo bottom section, entrance animations).
3. `src/app/health-charts.tsx` — thin screen: auth + react-query
   `listHealth(user.id)` → series builder (4 metrics × current + previous
   window per period) → `<HealthAnalytics/>`.
4. Wiring: `Actions.onOpenCharts?` + ChartLine stub in
   `medication-reminders.tsx`; `onOpenCharts` in `(tabs)/health.tsx`.
5. i18n: new keys in `src/i18n/translations.ts` (ru + en).
6. Verify: `pnpm --filter mentat-mobile typecheck`, `npx expo lint`, manual
   pass on the device.

## 4. Acceptance criteria

- [x] The ChartLine button in the Health tab header opens the new screen
      (router push, back returns to the tab).
- [x] The screen visually matches the original analytics-dashboard layout in
      both themes (header row, segmented 7D/30D/90D, headline card with chart,
      2×2 KPI grid, bottom demo section) — dark + light pixel-verified.
- [x] The headline chart is drawn with react-native-svg (smooth line +
      gradient area + dashed previous-period line) and supports
      drag-to-inspect (cursor + tooltip + number swap + tick highlight;
      scroll locked while scrubbing) — release path device-verified; the
      mid-drag state is not MCP-observable (logged in the summary).
- [x] Switching 7D/30D/90D slides the thumb, swaps the data, replays the
      chart reveal; tapping a KPI card selects the metric (accent border +
      label) and updates the headline card.
- [x] Data comes from the local `health_entries` rows: weight 1 point/day
      (morning), BP/pulse up to 2 points/day (morning + bedtime); averages +
      delta vs previous window computed client-side; empty window shows the
      placeholder.
- [x] Original animations ported (count-up, reveal clip, pulsing marker,
      live-dot pulse, staggered FadeInDown entrances, KPI press-scale, demo
      bars grow).
- [x] `pnpm --filter mentat-mobile typecheck` and `npx expo lint` pass
      (expo lint is a silent no-op on this machine's Node — ESLint run
      directly on the changed files, clean).

## 5. User-feedback round (2026-12-16 evening)

User-tested the device pass and required five changes:

- [x] The attached bottom tab bar must STAY on the charts page (it was
      gone — the route was root-level). The page now lives INSIDE the
      Health tab's nested Stack (`app/(tabs)/health/_layout.tsx` +
      `index.tsx` + `charts.tsx`, route `/health/charts`), so the tab
      bar is visible while it is open.
- [x] Tapping the «Здоровье» tab item on the charts page returns to
      the Health tab's MAIN page (the index screen) — not to the charts.
- [x] The header's "Обзор здоровья" eyebrow is removed.
- [x] The heart logo chip is replaced by a BACK button with a
      left-arrow icon (`ArrowLeft`, `Actions.onBack` → `router.back()`).
- [x] The header title "Ментат" is renamed to "Сводка здоровья"
      ("Health summary" in en).
- [x] The "N сегодня" live badge and the decorative bell are removed
      (with their dead code: `LiveBadge`, `todayCount`, the i18n keys).
- [x] The segmented control shows the full names — "7 дней" /
      "30 дней" / "90 дней" ("7/30/90 days" in en) instead of "7D/30D/90D"
      (the existing `charts_period_*` i18n values, previously a11y-only,
      are now the visible text).

## 6. User-feedback round 2 (2026-12-16 night) — multi-metric chart

User wanted the metric picker (below the chart) to become a compact
multi-select legend and the numbers to move ONTO the chart:

- [x] The four metric items (the 2×2 KPI cards) are a SINGLE ROW of four
      legend chips: a 12×12 coloured square + the short name only
      (Вес / Сист. / Диаст. / Пульс; en: Weight / Sys. / Dia. / Pulse).
      The square's colour IS the colour the metric's line is drawn in.
- [x] The chips MULTI-select (0…4 metrics at once); every selected metric
      is drawn on the shared chart simultaneously, each in its own
      colour with its own gradient area fill.
- [x] The X axis is DATE-based (the first/last dates pinned to the plot
      edges, intermediate dates evenly spaced; a day with two
      measurements takes two close positions around its date's centre)
      so weight (1 pt/day) and BP/pulse (up to 2 pt/day) stay aligned
      AND the line spans the full plot width (the first device build
      centred each date in its slot — the user saw a half-width chart —
      and it was fixed edge-to-edge).
- [x] The headline card loses its big number, the delta badge and the
      "vs previous N days" sub-line ("no sense showing numbers above the
      chart" — the numbers live ON the chart instead): value labels in the
      series' colour at every point when the total point count is small
      (≤ 12), else at each series' last point. Drag-to-inspect shows a
      multi-line tooltip (date + one row per selected metric).
- [x] The dashed previous-period line and the whole previous-window
      mechanism are removed from the UI (the user never saw it — the demo
      user's previous windows are empty — and its only consumer, the
      delta badge, was removed). `rowsToCharts` still maps `prev` points,
      so the feature is one render pass away from coming back.
- [x] i18n: new short-name keys + `charts_select_metric`; dead keys
      removed (`charts_systolic`, `charts_diastolic`,
      `charts_vs_previous`, `charts_kpi_a11y`).
