# Stage 0007 — Execution Log

> Live log. Append while working: what was done, key decisions, gotchas.
> Keep it factual and reproducible: commands, file paths, versions, results.

## 2026-12-12

- Planning recon on the live previews (RN-Web, 390×844) via chrome-devtools
  MCP: a11y trees (`take_snapshot`), DOM geometry + computed styles
  (`evaluate_script`) in **both themes** (`?theme=dark` / `?theme=light`),
  and all interaction states. Same approach as stages 0004/0005, because
  gluestack MCP `search_patterns` → both screens = **Pro** (Hobby plan,
  `get_pattern` refused). Raw captures in `/tmp/opencode/gs/`
  (`cal-full.json` / `cal-wed.json` / `cal-empty2.json` / `cal-sheet.json` =
  calendar dark/light states; `fit-full390.json` / `fit-leaves390.json` /
  `fit-ringblock.json` / `fit-grad.json` / `fit-struct*.json` /
  `fit-rings.json` = fitness structure/palettes; `fit-light.png` = light
  theme pixel-verified via Python PNG decode; `snap*.txt` = a11y dumps;
  `fit-header.json` = final fitness header disambiguation). Appendices A/B
  in `task.md` are the distilled result.
- chrome-devtools quirks hit this stage:
  - `resize_page` only sticks on **fresh** pages (`new_page` → `wait_for`
    → `resize_page`); an existing page stuck at 780×493 was unusable and
    replaced by a fresh 390×844 page.
  - `evaluate_script` takes a function-expression string; results can be
    saved with `filePath`.
  - This model cannot read screenshots — all visual truth came from a11y
    + DOM + computed styles; one PNG was decoded in Python
    (`fit-light.png`) to pixel-verify the light palette.
  - The calendar FAB quick-add menu opens with an animation lag: an
    immediate re-snapshot may miss it — snapshot twice.
  - Quick-add DOM labels are "Reminder" / "Focus time" / "Event" (a11y
    labels are the longer "New reminder" etc.).
  - The gluestack preview JS bundle is useless for RE (entry 8.7 KB partial,
    common 1.4 KB — RN-Web splits everything else into lazy chunks the
    preview never loads).
- RE highlights recorded in the appendices (both themes):
  - Calendar: header (28/800 month + 28/400 year, "Today" pill 34/17/r,
    avatar 34); week strip 7×52 px with **animated 46×74 r18 #2563EB
    sliding indicator** (border-top white .3, blue shadow) + **today tint**
    46×74 r18 rgba(37,99,235,.26) dark/.1 light; 5 px category dots (max 3);
    day header with "4 events · 3h 30m" badge; agenda rows = time col 46 +
    dot col 22 (1.5 px track, 12 px category dot) + card (r16, 4 px accent
    bar, title/chevron, category-coloured range line, meta row with 14 px
    map-pin/video icon + avatar stack + "+1" chip); expand adds description,
    participant chips, violet "Directions" button (dark #C4B5FD/#0B0B0F,
    light #6D28D9/white), "Remind me 10 minutes before" 42×42 switch;
    now-indicator at 10:20 (red pill 18 h + dot + 1.5 px line); empty Sunday
    state (64 r22 chip + calendar icon + "Nothing scheduled" + "Add event");
    FAB 56 #2563EB + quick-add column (label + 46 px chip, bell-ring /
    hourglass / calendar-plus). Sample week Mon 16 – Sun 22 Nov 2026,
    today = Tue 17, now = 10:20 AM; all event data + category palette
    (violet/blue/green/amber, dark + light card/sub variants) in
    appendix A.
  - Fitness: header eyebrow "SUNDAY, NOVEMBER 29" + "Today" 36/800 +
    "12 day streak" pill (flame, tint bg) + avatar 42; rings card 350×236
    r28 with dark gradient layer (stays dark in light theme) + 240×240 red
    radial bloom top-left, three stacked SVG rings (r 66.5/48.5/30.5,
    stroke 15, gradient strokes, track circles underneath) 486/600,
    32/30→capped, 9/12, right legend (coloured 11/800 eyebrows +
    21/800 numbers + white .68 units) + caption; 3 stat cards 110×117
    r20 (Steps #B4F03A footprints 8,412 / Heart rate #FF5A45 heart
    72 bpm / Sleep #35D0F2 moon 7 h 24 m + 11:42/7:06 row); "This week"
    312 px block (range + "goal hit 2 of 7" + right-aligned avg 22/800) +
    312×38 r13 segmented (3×102 cells, active r10 #2E2E33 dark / #191919
    light) + 7-bar chart (40 px cols, 22 px r11 bars, baseline, max 124 px,
    goal line + "10k/600/30" label, colours: normal #2A2A2F/#E4E4E9,
    goal-hit #56565E/#BDBDC6, **selected #FAFAFA/#0A0A0A**, today
    #FF5A45/#FF4530 wins; value bubble 24 h r8 above the selected bar;
    day letters M T W T F S S, today orange 700) + "Recent workouts"
    card 350 r24 with 3 rows (46 r15 tint chip + icon 22, title + day/time,
    48×28 sparkline with start/end dots, kcal 16/700 + min 13); all data
    (three metrics × 7 days, goals 10000/600/30, workouts) in appendix B.
- Repo recon: `transaction-history.tsx` (stage-5 precedent: `usePalette()`
  on `useAppScheme()`, `useFmt()`, Data/Actions contract, "coming soon"
  alerts, i18n keys, header comment), `(tabs)/_layout.tsx` (5 tabs,
  `tabIcon(lucide)` helper — every tab needs an explicit icon, stage-0006
  note), `money.tsx` (3-line route precedent), `tasks.tsx` (292-line
  local-CRUD screen, to be replaced), `translations.ts` (ru + en dicts),
  `ui/gluestack.tsx` exports (GButton/GButtonText, GPressable, GInput*,
  GProgress*, GRadio*, GTabs* + GTabsIndicator sliding pill, GAvatar*,
  GToast* — note `GTabs onValueChange?: (value: string) => void` from
  `@gluestack-ui/core/tabs/creator/types.d.ts`), `react-native-svg` 15.16
  + `react-native-reanimated` 4.7.1 + `lucide-react-native` 1.90 already
  in `package.json` (no new dependencies).
- Implementation decisions:
  - Two self-contained pattern files in `src/components/patterns/`
    (stage-4/5 convention), each with its own `usePalette()` keyed on
    `useAppScheme()` — the reference's own palettes, not the app's blue
    primary (stage-5 precedent). The fitness rings card keeps its dark
    gradient panel in BOTH themes (it is the reference's dark hero panel,
    in light theme the page is `#F4F4F6` around it).
  - i18n: all UI chrome through `t()` — `health` tab label + 19 `cal_*` +
    30 `fit_*` keys in both dictionaries (ru + en). Sample proper nouns
    (event titles, people, places, workout names) stay English (stage-5
    precedent for merchant names); clock times keep the en form ("9:00 AM")
    in both locales; localized dates via `toLocaleDateString("ru-RU")` /
    `("en-US")`.
  - Sample data drives all local interactivity: calendar day switching
    (sliding indicator via `useSharedValue` + `withTiming`), expand/collapse
    (one at a time, `FadeInDown`), "Remind me" switch (Reanimated knob),
    quick-add menu open/close, "Today" pill resets to Tue 17; fitness metric
    tabs (`GTabs` + `GTabsIndicator` sliding pill, chart re-animates on
    switch), day selection (bar tap → selected colour + value bubble),
    ring sweep + count-ups (JS rAF `useCountUp`, 900 ms ease-out).
  - Unwired actions (FAB quick-add items, Directions, "Add event", "See
    all", stat tiles, workout rows, avatars) → the app's "coming soon"
    alert (`Alert.alert(t("app_name"), t("coming_soon"))`, stage-3/5
    convention).
  - `Data`/`Actions` contracts exported from both patterns (stage-4/5
    convention) — a later stage plugs real data in.
- Files changed:
  - `apps/expo/src/components/patterns/calendar-agenda.tsx` (new).
  - `apps/expo/src/components/patterns/fitness-today.tsx` (new).
  - `apps/expo/src/app/(tabs)/tasks.tsx` — body replaced by
    `<CalendarAgendaPattern />` (292-line local-CRUD screen removed from
    this file; `@/data/local` task functions untouched — the Home tab's
    task card still reads the local `tasks` table, same situation as stage
    0005's `money` table).
  - `apps/expo/src/app/(tabs)/health.tsx` (new, 3-line route like
    `money.tsx`).
  - `apps/expo/src/app/(tabs)/_layout.tsx` — `health` screen between
    `money` and `food`, `tabIcon(HeartPulse)`, `t("health")`.
  - `apps/expo/src/i18n/translations.ts` — `health` + `cal_*` + `fit_*`
    keys, ru + en.
  - `docs/stages/0007-tasks-calendar-health/{task,log,summary}.md` + index
    entry in `docs/README.md`.
- Fixes found during implementation (caught by review/typecheck/lint):
  - Calendar: the week strip container was missing `flex-row` (cells would
    stack vertically) — added; cells now `items-center justify-center`.
  - Calendar: the today-tint used `absolute` without a horizontal anchor —
    anchored with `left: "50%"` + `translateX: "-50%"`.
  - Calendar: `stripIdx0` helper was called before its definition (hoisting
    risk + no-use-before-define) — inlined `Math.round(selIdx * cellW)`.
  - Calendar: `NowRow` hardcoded "10:20" — now derived from
    `week.nowMin` (`nowLabel`), so the pill follows the data.
  - Calendar: a leftover `const { t } = useLocale()` in `AvatarStack`
    became unused after the "+1" chip fix — removed.
  - Calendar: the "Today" pill `GButton` needed explicit `borderWidth: 1`
    (the tva base has no border) — added.
  - Fitness: `useAnimatedProps` → `strokeDasharray` array had no clean
    typing for RN-SVG props — replaced with plain
    `strokeDasharray={C}` / `strokeDashoffset={C·(1−v)}` driven by the
    `useCountUp(1, 900)` sweep (JS rAF), removing the reanimated import
    from the SVG layer entirely.
  - Fitness: the rings-card background `Rect width="100%"` is not a valid
    RN-SVG prop — panel now measures itself via `onLayout` and the
    `LinearGradient`+`Rect` use explicit px.
  - Fitness: `accessibilityRole="chart"` is not a valid RN role — removed;
    day selection got real a11y labels instead (each bar column is a
    `GPressable` with "Steps 6,240"-style labels).
  - Fitness: `<icon …/>` (lowercase prop used as JSX tag) → TS error;
    `const Icon = icon` in `StatCard`.
  - Fitness: the fragile absolutely-positioned invisible tap-target
    overlay over the chart was replaced by making each bar column itself
    the tap target (no geometry guessing).
  - Fitness: unused `GButton`/`GButtonText` imports (and a `void` hack) —
    removed; `KIND_STYLE` carried an unused `tint` field — removed.
  - Fitness: the day letters were hardcoded "MTWTFSS" — localized via
    `fmt.dayLetter` (first letter of the short weekday: П В С Ч П С В in
    ru).
  - Fitness: `react-hooks/exhaustive-deps` warning for an unused `t` dep
    in `useFmt` — removed from destructuring + deps.
- Verification:
  - `pnpm --filter mentat-mobile typecheck` — clean.
  - `npx expo lint` — 0 problems (after the `useFmt` dep fix).
  - `npx expo export --platform ios` — bundle smoke test (see below).
  - **No device pass this stage**: the physical device is disconnected
    (user instruction), so layout/palette fidelity rests on the recorded
    reference data (appendices A/B) rather than a device screenshot pass.
    First on-device check is expected in the next stage (or as soon as the
    device is back).

## 2026-12-13 — device pass (addendum to stage 0007)

Device is back (user's Galaxy A56, `SM-A566B`, Android 17, adb id
`R5GL33BX2PZ`, 1080×2340 @ 450 dpi → RN width ≈ 384 pt vs reference 390).
Per user instruction this is an **addition to stage 0007**, not a new
stage: full matrix **ru/en × dark/light** on both new tabs + interactions
+ regression, mirroring the stage-0005 device-pass conventions
(`docs/stages/0005-money-transaction-pattern/log.md`).

- **Build/install:** `./gradlew assembleRelease
  -PreactNativeArchitectures=arm64-v8a` (JS-only changes → incremental,
  2m19s), `adb install -r app-release.apk` (43 MB), launch. Session does
  not survive reinstall → signed in with the demo account
  (`demo@mentat.local` / `demo1234`), same as stage 5.
- **Original user settings (before touching anything):** `Язык = Русский`,
  `Тема = Тёмная` (explicitly selected in the segmented control —
  recorded from the Settings screen, not assumed). Restored at the end.
- **Tasks tab (ru + dark, first pass):** renders correctly —
  «Ноябрь 2026», «Сегодня» pill, MC avatar; week strip пн 16 – вс 22 with
  the sliding blue indicator on Tuesday; «Сегодня / вторник, 17 ноября» +
  badge «4 события · 3 ч 30 м»; now-pill «10:20» between the 9:00 and
  11:00 events; «СКОРО · ЧЕРЕЗ 40 МИН» eyebrow on "1:1 with Daniel";
  avatars SM/JC/DO. Interactions verified one by one:
  - expand "Design review" → description + participant chips
    (Sofia Martinez / James Carter / Daniel Okafor) + «Маршрут» +
    «Напомнить за 10 минут» switch (ON → tapped → OFF, `checked` flag
    dropped in the a11y tree);
  - «Маршрут» → native alert «Ментат / Скоро будет» / OK ✓;
  - tap Wednesday → indicator slides, badge «2 события · 2 ч 45 м»,
    "Focus time: Q1 roadmap" + "Dentist", now-pill gone ✓;
  - tap Sunday → empty state «Ничего не запланировано» + caption +
    «Добавить событие» → alert ✓;
  - «Сегодня» pill → back to Tuesday ✓;
  - FAB → quick-add menu (Напоминание / Фокус-время / Событие); all three
    items → «Ментат / Скоро будет» + menu closes ✓ (two taps "failed"
    because the tap landed during the previous alert's dismiss animation
    — re-tap worked; see gotchas).
- **Pixel probes, Tasks dark** (vs appendix A): pageBg `#000000`,
  indicator `#2563EB`, violet card `#1C1532`, accent bar `#8B5CF6`,
  badge `#1C1C1F`, hairline `#232327`, now-pill `#FF453A`, Tuesday event
  dots `#8B5CF6`/`#0EA5E9`/`#10B981` — all exact. Bonus: with Wednesday
  selected, the Tuesday cell shows the today-tint = `rgba(37,99,235,0.26)`
  over black → measured `#0A1A3D` (37·0.26≈10, 99·0.26≈26, 235·0.26≈61)
  and the «вт» letter `#7FA8FF` — exact.
- **Health tab (ru + dark):** header «ВОСКРЕСЕНЬЕ, 29 НОЯБРЯ» +
  «Сегодня» + «12 дней подряд» + MC; rings 486/600 ккал · 32/30 мин ·
  9/12 ч + «Одно кольцо закрыто, по плану — все три.»; stat cards Шаги
  8 412 / Пульс 72 уд/мин / Сон 7 ч 24 м (11:42 → 7:06); «Эта неделя ·
  23–29 нояб. · цель 2 из 7» + avg «8 637 шагов в день»; segmented
  Шаги/Калории/Минуты switches with correct data:
  kcal [412, 548, 465, 642, 371, 705, 486] goal line «600» avg 518 hit
  2/7; minutes [22, 41, 28, 52, 16, 64, 32] goal «30» avg 36 hit 4/7
  (appendix B values). Bar selection: tap Thursday (52 мин) → value
  bubble «52 мин» moves above the bar, bar repaints `#FAFAFA`
  (dark selected), today's bar stays `#FF5A45` ✓. Day letters П В С Ч П
  С В, today orange ✓. Workouts: Morning run (Сегодня, 7:05 AM, 31 мин,
  342 ккал) / Evening ride (Вчера, 6:20 PM, 46 мин, 418 ккал) / Upper
  body (Пятница, 7:30 AM, 42 мин, 268 ккал) ✓. Stubs verified: workout
  row, «Все», stat tile, avatar → all «Ментат / Скоро будет» ✓.
- **Pixel probes, Health dark** (vs appendix B): ring track `#FF2D55`
  exact; Move gradient midpoints `#FF7342`/`#FF444F` (between
  `#FF2D55→#FF8A3C`), Exercise top `#C6F737` (between `#8FE000→#D9FF4A`),
  Stand top `#4BDDDB` (between `#12B8F0→#5EEAD4`); bars `#2A2A2F` normal /
  `#56565E` goal-hit / `#FF5A45` today / `#FAFAFA` selected — exact;
  bubble `#FAFAFA` bg + `#111113` text ✓.
- **ru + light** (theme switched in Settings → «Светлая»):
  - Tasks: pageBg `#FFFFFF`, violet card `#F3EEFF`, badge `#F1F1F3`,
    indicator `#2563EB`, hairline `#E8E8EB` (rgb 232,232,235), now-pill
    `#FF3B30` (rgb 255,59,48) — all exact per appendix A light values.
  - Health: page `#F4F4F6`; **rings card stays dark in light theme**
    (corner probe `#212125` inside the `#232327→#0C0C0E` gradient layer)
    — matches the original preview (`fit-light.png` reference capture
    shows the same dark panel); streak-pill tint ≈ `#F5E1DE` =
    `rgba(255,69,48,0.11)` over `#F4F4F6`; stat cards `#FFFFFF`; segment
    track `#F0F0F3`, active segment `#191919` exact; bars `#E4E4E9`
    normal / `#BDBDC6` goal-hit / `#FF4530` today / `#0A0A0A` selected
    (light selected colour) — all exact per appendix B light values.
  - Observed (not a bug): tab screens stay mounted, so internal pattern
    state (active metric + selected bar) survives tab switching —
    expected React Navigation behaviour.
- **en + light** (Settings → «Язык» → English): Tasks fully translated —
  "November 2026", "Today" pill, Mon–Sun, "4 events · 3h 30m", "UP NEXT ·
  IN 40M", empty state "Nothing scheduled" + "Add event", FAB menu
  "Reminder / Focus time / Event", alert title "Mentat" + "Coming soon".
  Health: "SUNDAY, NOVEMBER 29", "Today", MOVE/EXERCISE/STAND legend,
  "486 / 600 kcal" "32 / 30 min" "9 / 12 hr", "One ring closed, on pace
  for all three.", "Steps 8,412" "Heart rate 72 bpm" "Sleep 7 h 24 m",
  "This week / Nov 23 to 29 · goal hit 2 of 7 / 8,637 avg steps a day",
  "10k" goal label, day letters M T W T F S S, "Recent workouts" +
  "See all", workout rows "Today, 7:05 AM" etc. en number grouping
  ("8,412") vs ru non-breaking space ("8 412") ✓.
- **Two deviations from the reference found on device (fixed):**
  1. en day subtitle rendered **"tuesday, November 17"** —
     `fullDate()` lowercases the weekday for the ru convention
     ("вторник, 17 ноября"), which is wrong for en; the original preview
     shows "Tuesday, November 17" (verified in `cal-today.json` /
     `snap1.txt`). Fix in `calendar-agenda.tsx`: cap only for
     `en-US` (`tag === "ru-RU" ? wd : cap(wd)`).
  2. en streak pill **"12-day streak"** vs original "12 day streak"
     (verified in `fit-header.json`). Fix: `fit_streak` en dict value
     `"{n} day streak"`.
- **en + dark** (theme → «Dark»): Tasks palette exact (indicator
  `#2563EB`, violet card `#1C1532`, accent `#8B5CF6`, badge `#1C1C1F`,
  now-pill `#FF453A`); Health palette exact (track `#FF2D55`, bars
  `#2A2A2F`/`#56565E`/`#FAFAFA` selected/`#FF5A45` today).
- **Gotchas hit on device:**
  - A tap issued immediately after closing a native alert is swallowed
    by the dismiss animation (hit 3×: quick-add "Focus time", "See all").
    Re-tap works; not an app bug.
  - A screenshot taken immediately after a bottom-tab switch can capture
    the *previous* screen (transition not finished) — the accessibility
    listing taken afterwards proves the actual state; re-shoot if pixels
    look wrong. (One "mystery grey band" screenshot turned out to be the
    Settings screen mid-transition: `#141416` = settings dark card,
    `#0A0A0A` = nav dark background.)
  - `mobile_batch_commands` `delay` step expects `milliseconds`, not `ms`.
  - APK reinstall clears the session → demo re-login needed.
- **Regression pass (same build):** Home tab — AI input + "Today" card
  render, **"3 Active tasks" tile reads the local `tasks` table**
  (stage-6/7 regression item) ✓; Money tab (transaction-history pattern,
  en labels, $4,676.00 in / $1,054.15 out) ✓; Food tab (week strip) ✓;
  tab bar order Home / Tasks / Money / **Health** / Food / Settings ✓
  (Health between Money and Food).
- **Settings restored to the user's original state:** Язык = Русский,
  Тема = Тёмная ✓.
- **Second build with the two fixes:** typecheck clean, lint 0 problems;
  rebuilt the arm64 release APK, reinstalled, re-signed in (session lost
  again), re-verified in en: Tasks subtitle now "Tuesday, November 17"
  and Health streak pill "12 day streak"; settings switched back to
  Русский + Тёмная afterwards.
