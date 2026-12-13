# Stage 0007 — Final Report

**Completed:** 2026-12-12 (device pass addendum: 2026-12-13)

## 1. What was done

The mobile **Tasks** tab was rebuilt as a native reconstruction of the
gluestack **"Calendar agenda"** reference
(https://gluestack.io/preview/calendar-agenda), and a new **Health**
("Здоровье") tab was added between Money and Food rendering the
reconstructed **"Fitness today"** screen
(https://gluestack.io/preview/fitness-today). Both references are **Pro**
patterns (code not available on this gluestack plan), so both were
reconstructed from the live previews — a11y trees, DOM geometry, computed
styles in both themes, and all interaction states (appendices A/B in
`task.md`, raw captures in `/tmp/opencode/gs/`). Mobile only: the web
service is untouched by design.

**Files:**

- `apps/expo/src/components/patterns/calendar-agenda.tsx` (new, single
  self-contained file — stage-4/5 convention):
  - `usePalette()` — the reference's own iOS-system palette (not the
    app's blue primary), keyed on `useAppScheme()`: page
    `#000000/#FFFFFF`, strong/muted/faint/hairline, brand `#2563EB`,
    today tint/date, now-red, expanded-card values (description,
    participant chips, violet Directions button, switch track).
  - `useFmt()` — locale-aware: month/year header ("November 2026" /
    "Ноябрь 2026"), weekday short/long, "Tuesday, November 17" /
    "вторник, 17 ноября", and the "4 events · 3h 30m" / "4 события ·
    3 ч 30 м" badge with ru plural rules.
  - Sample week Mon 16 – Sun 22 Nov 2026, "today" = Tue 17, "now" =
    10:20 AM: 12 events across 6 days (Tue's 4 + Wed's 2 match the
    reference exactly; Thu–Sat invented in the same style), 4 category
    palettes (violet/blue/green/amber) with dark + light card/sub
    variants.
  - Screen: header (month 28/800 + year 28/400, "Today" pill, avatar),
    week strip with **sliding 46×74 r18 blue indicator**
    (`useSharedValue` + `withTiming`, 220 ms) + today-tint cell, event
    dots (max 3); day header with events/duration badge; agenda rows
    (time column, 1.5 px timeline track + 12 px category dot, card with
    4 px accent bar, category-coloured range line, meta row with
    map-pin/video icon + avatar stack + "+1" chip); "UP NEXT · IN 40M"
    eyebrow on the first upcoming event of today; the **now indicator**
    (red pill + dot + line) placed at the sample now time; expand/collapse
    (description, participant chips, Directions button, "Remind me 10
    minutes before" 42×42 animated switch); **empty-day state** (Sunday:
    tinted calendar chip + "Nothing scheduled" + "Add event"); **FAB +
    quick-add menu** (Reminder / Focus time / Event, chip rows,
    FadeInDown).
  - `Data`/`Actions` contract exported; unwired actions (FAB items,
    Directions, "Add event", avatar) answer with the app's "coming soon"
    alert.
- `apps/expo/src/components/patterns/fitness-today.tsx` (new):
  - `usePalette()` — the reference's own palette in both themes (page
    `#000000/#F4F4F6`, cards `#111113/#FFFFFF`, accent
    `#FF5A45/#FF4530` + tint, chart bar colours incl. selected
    `#FAFAFA/#0A0A0A`, stat/row icon colours); the rings card keeps its
    dark gradient panel in both themes (dark `#1C1C20→#0D0D0F` / light
    `#232327→#0C0C0E`) with the red radial bloom.
  - `useFmt()` — eyebrow date ("SUNDAY, NOVEMBER 29" / "ВОСКРЕСЕНЬЕ, 29
    НОЯБРЯ"), week range ("Nov 23 to 29" / "23–29 ноя"), day letters
    (M T W T F S S / П В С Ч П С В).
  - `useCountUp()` — JS rAF eased count-up (stat values, ring sweep,
    weekly average; replays on metric switch).
  - Screen: header (date eyebrow, "Today" 36/800, "12 day streak" flame
    pill, avatar); **activity rings card** — 3 stacked SVG rings
    (r 66.5/48.5/30.5, stroke 15, `LinearGradient` strokes
    `#FF2D55→#FF8A3C` / `#8FE000→#D9FF4A` / `#12B8F0→#5EEAD4` over solid
    tracks, `strokeDasharray`/`strokeDashoffset` sweep, 486/600, 32/30
    capped, 9/12), gradient panel via `onLayout`-measured `Rect`, 240×240
    `RadialGradient` bloom, legend (coloured 11/800 eyebrows, 21/800
    count-up numbers, white .68 units), caption; **3 stat cards**
    (Steps 8,412 / Heart rate 72 bpm / Sleep 7 h 24 m + 11:42–7:06);
    **"This week" section** — range + "goal hit N of 7" + right-aligned
    count-up average, `GTabs` segmented control (Steps/Calories/Minutes)
    with the `GTabsIndicator` sliding pill, 7-bar chart (40 px columns,
    22 px r11 bars, 124 px max, goal line + "10k"/"600"/"30" label,
    normal/goal-hit/selected/today colours with today winning, value
    bubble above the selected bar, per-day tap targets with a11y labels,
    today's letter orange); **recent workouts card** — 3 rows (46 r15
    tint icon chip, title + day/time, 48×28 sparkline with start/end
    dots, kcal + min), "See all" stub.
  - Sample data: Sun Nov 29, 2026; week Nov 23–29 for all three metrics
    (goals 10 000 / 600 / 30); 3 workouts. `Data`/`Actions` contract
    exported; unwired actions (See all, stat tiles, workout rows, avatar)
    → "coming soon".
- `apps/expo/src/app/(tabs)/tasks.tsx` — body replaced by
  `<CalendarAgendaPattern />`; the 292-line local-CRUD screen is removed
  from this file (reworked later, per the stage goal). The local `tasks`
  data layer is untouched — the Home tab's task card still reads it
  (same situation as stage 0005's `money` table).
- `apps/expo/src/app/(tabs)/health.tsx` (new, 3-line route like
  `money.tsx`) + `(tabs)/_layout.tsx`: `health` screen between `money`
  and `food`, `tabIcon(HeartPulse)`, `t("health")`.
- `apps/expo/src/i18n/translations.ts` — `health` tab label + 19 `cal_*`
  + 30 `fit_*` keys, ru + en. Sample proper nouns (event titles, people,
  places, workout names) stay English; clock times keep the en form in
  both locales (stage-4/5 convention).
- `docs/stages/0007-tasks-calendar-health/{task,log,summary}.md` + index
  entry in `docs/README.md`.

**gluestack-ui v5 components first:** `GButton`/`GButtonText` (Today pill,
Directions, FAB), `GPressable` (rows, cells, chips, stat tiles, day
selection), `GTabs` + `GTabsIndicator` (sliding segmented control). Plain
RN + Reanimated where gluestack cannot (sliding week indicator, switch
knob, expansions, now line); react-native-svg (rings, gradient panel,
bloom, sparklines); Reanimated `FadeInUp`/`FadeInDown`/`FadeIn` for
entrances.

## 2. Verification

- `pnpm --filter mentat-mobile typecheck` — clean; `npx expo lint` — 0
  problems (in `apps/expo`).
- `npx expo export --platform ios` — full bundle smoke test passed (Hermes
  bundle built with both new screens).
- **Device pass completed 2026-12-13** (Galaxy A56 `SM-A566B`, Android
  17; arm64 release APK per `docs/OPS.md`; full detail in the 2026-12-13
  section of `log.md`): full matrix **ru/en × dark/light** on both tabs.
  Every palette value probed from device screenshots matches appendices
  A/B exactly (dark: indicator `#2563EB`, cards `#1C1532`/badge
  `#1C1C1F`, now-pill `#FF453A`, ring track `#FF2D55`, bars
  `#2A2A2F`/`#56565E`/`#FF5A45`/selected `#FAFAFA`; light: page
  `#FFFFFF`/`#F4F4F6`, card `#F3EEFF`, badge `#F1F1F3`, hairline
  `#E8E8EB`, now-pill `#FF3B30`, segment `#F0F0F3`/active `#191919`,
  bars `#E4E4E9`/`#BDBDC6`/`#FF4530`/selected `#0A0A0A`; today-tint
  `rgba(37,99,235,0.26)` over black measured as `#0A1A3D`). The rings
  card staying dark in light theme matches the original preview. All
  reference values on screen (Tue badge «4 события · 3 ч 30 м», Wed
  «2 события · 2 ч 45 м», steps/kcal/minutes week arrays, averages
  8 637/518/36, goal-hit 2/2/4 of 7, streak 12) confirmed; all
  interactions exercised (day switching + sliding indicator, expand +
  remind switch, quick-add menu, "Today" pill, metric tabs, bar
  selection + bubble, empty day, every "coming soon" stub in both
  locales — alert title «Ментат»/"Mentat").
- The device pass caught **two minor en deviations**, fixed and
  re-verified on a second APK build: day subtitle "tuesday, November
  17" → "Tuesday, November 17" (`fullDate()` capitalized only for en)
  and streak pill "12-day streak" → "12 day streak" (`fit_streak` en).
- Regression: Home tab's task card still reads the local `tasks` table
  (the "3 Active tasks" tile rendered from it on device); Money/Food/
  Settings tabs render fine; tab bar order Home / Tasks / Money /
  Health / Food / Settings confirmed; web service untouched.
- User's original app settings (Русский + Тёмная) restored after the
  matrix run.

## 3. Gotchas worth remembering

- **RN-SVG `Rect` does not take `width="100%"`** (numbers only) — measure
  the container with `onLayout` and pass explicit px.
- **`accessibilityRole="chart"` is not a valid RN role** — omit it; give
  the interactive elements (bar columns as `GPressable`) real labels
  instead.
- **`useAnimatedProps` → RN-SVG props** has no clean typing
  (`strokeDasharray` array vs string, spread type errors) — for a one-shot
  sweep, a JS rAF count-up driving `strokeDashoffset` is simpler and
  type-safe.
- **Lowercase JSX tag from a prop** (`<icon …/>`) is parsed as an
  intrinsic element — assign `const Icon = icon` first.
- **Week-strip containers need `flex-row` explicitly** — the 7 day cells
  stack vertically without it (cells are plain `GPressable`s, not a
  list).
- Percentage transforms (`translateX: "-50%"`) are supported on RN 0.88
  (new architecture) — fine for centring bars/tints inside measured-free
  columns.
- gluestack `GButton` tva base has **no border** — pass
  `borderWidth: 1` in `style` for the outlined "Today" pill; `h-[34px]`
  etc. in `className` override the size-variant classes (merged last).
- `GTabs onValueChange` is typed `(value: string) => void` in the
  installed `@gluestack-ui/core` — cast to the app's union in the handler.

## 4. Hand-offs

- **Real calendar data (next stage):** replace `SAMPLE` in
  `calendar-agenda.tsx` via the exported `Data` contract (`week: { isos,
  todayIdx, nowMin, events }`) and wire `Actions`
  (`onNewReminder/onNewFocus/onNewEvent/onDirections`) — the old
  local-CRUD surface is removed from `tasks.tsx` for this stage by
  design and will be reworked against this surface.
- **Real health data:** the Health tab is mobile-only in this stage; the
  web service gets no calendar/health at all yet. Wire via `fitness-today`
  `Data` (`stats`, `workouts`) + `Actions` (`onSeeAll/onStatTap/
  onWorkoutTap`) when a data source exists.
- Sample "now" (10:20 AM) and "today" (Tue 17 / Sun 29) are part of the
  sample data — replace with real clock/today when wiring data; the
  now-indicator and "UP NEXT" eyebrow are computed from `week.nowMin` /
  `event time` already, so they follow the data.
- Visual sign-off on device (both themes × both locales) completed
  2026-12-13 — see the device-pass section of `log.md`.
