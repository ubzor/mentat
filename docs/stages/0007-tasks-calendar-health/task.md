# Stage 0007: Tasks → gluestack "Calendar agenda" + new Health tab → gluestack "Fitness today" (mobile)

**Status:** done (device pass completed 2026-12-13 — ru/en × dark/light matrix on device, see `log.md`)
**Started:** 2026-12-12

## 1. Goal

Rebuild the mobile **Tasks** tab as a faithful native reconstruction of the
gluestack **"Calendar agenda"** pattern screen
(https://gluestack.io/preview/calendar-agenda) and add a new **Health**
("Здоровье") tab between Money and Food whose content is the reconstructed
gluestack **"Fitness today"** screen
(https://gluestack.io/preview/fitness-today). The old local-CRUD tasks
surface is removed for this stage (to be reworked later). Mobile only — the
web service is untouched (Health is explicitly out of scope there for this
stage). No physical device work (device disconnected).

## 2. Scope

- In:
  - **Reference source.** Both patterns are **Pro** screens — the gluestack
    MCP (Hobby plan) cannot fetch their code, same as stages 0004/0005.
    The screens are reconstructed from the live previews (RN-Web, viewport
    390×844): a11y trees, DOM geometry, computed styles in **both themes**
    (`?theme=dark` / `?theme=light`), and all interaction states were
    recorded during planning (see appendices A/B — kept in `log.md`).
  - **Pattern files** (stage-4/5 convention: single self-contained file in
    `src/components/patterns/`):
    - `calendar-agenda.tsx` — month header, sliding week strip with
      event dots, day agenda (time column + timeline dots + event cards
      with category accent bars), expandable event card (description,
      participant chips, Directions button, "Remind me" switch),
      "now" indicator on today, empty-day state, FAB + quick-add menu.
    - `fitness-today.tsx` — header with date eyebrow / "Today" / streak
      pill / avatar, activity rings card (3 SVG rings with gradient
      strokes on a dark gradient panel + red bloom), Steps/Heart rate/
      Sleep stat cards, "This week" segmented control
      (Steps/Calories/Minutes) with bar chart (goal-hit bars, today bar,
      selectable day + value bubble), recent workouts list with
      sparklines.
    - `usePalette()` keyed on `useAppScheme()`: the reference's own
      hardcoded light/dark palettes (appendices) — each screen themes
      itself and works in both app themes.
    - All UI copy through `useLocale().t()`; new `cal_*` / `fitness_*`
      keys in both expo dictionaries; sample proper nouns (event titles,
      people, places, workout names) stay in English, like stage-5
      merchant names. Clock times keep the en form in both locales
      (stage-4/5 convention).
    - Self-contained on **SAMPLE data** with local state so the whole
      template is interactive: day switching (sliding indicator),
      expand/collapse, switch toggle, quick-add menu open/close, week
      metric tabs, day selection in the chart. Unwired actions (FAB items,
      Directions, See all, stat tiles) answer with the app's "coming
      soon" alert (stage-3 convention).
    - **No network**: everything is sample data.
  - **Routes**:
    - `src/app/(tabs)/tasks.tsx` — body replaced by
      `<CalendarAgendaPattern />` (like `money.tsx` does); the old
      local-CRUD screen is removed for this stage.
    - `src/app/(tabs)/health.tsx` (new) — renders
      `<FitnessTodayPattern />`.
    - `_layout.tsx` — new `health` screen between `money` and `food`
      (lucide `HeartPulse` icon, same `tabIcon` helper).
  - `translations.ts` — `health` tab label + `cal_*` / `fitness_*` keys,
    ru and en.
  - Checks: `pnpm --filter mentat-mobile typecheck` + lint clean.
- Out (explicitly NOT doing in this stage):
  - **Web service** — no calendar/health anywhere in the web app.
  - **Physical device** — it is disconnected; no build/run on device.
  - Real data wiring (API, local tables) — the patterns run on sample
    data via the Data/Actions contract, same as stages 0004/0005.
  - Creating events (the reference's "New event" form is a stub in the
    preview itself).
  - The other two fitness states (per-ring detail, workout detail).

## 3. Plan

1. RE both previews (done — appendices A/B).
2. Add i18n keys (`health` tab + `cal_*` + `fitness_*`).
3. Implement `calendar-agenda.tsx`; replace `tasks.tsx` body.
4. Implement `fitness-today.tsx`; add `health.tsx` + tab registration.
5. Typecheck + lint; fix.
6. Log + summary; commit + push.

## 4. Acceptance criteria

- [x] Tasks tab shows the Calendar-agenda pattern (dark + light, ru + en);
      old CRUD code is gone; week strip slides on day change; event cards
      expand; now indicator on the sample "today"; empty Sunday state;
      FAB opens the quick-add menu (items → "coming soon").
- [x] New **Health** tab appears in the bottom bar **between Money and
      Food** with the "Здоровье"/"Health" label and an icon; it renders
      the Fitness-today pattern (dark + light, ru + en).
- [x] Fitness: 3 rings with correct progress (486/600, 32/30 capped,
      9/12); Steps/Calories/Minutes tabs switch the bar chart, avg stats
      and goal-hit count; tapping a bar moves the value bubble and marks
      the bar (white in dark / near-black in light); today's bar stays
      orange.
- [x] Both screens use the reference palettes (appendices) and look as
      close as possible to the originals in both themes — verified on
      device 2026-12-13 (ru/en × dark/light matrix, pixel probes vs
      appendices A/B, all interactions; see `log.md`).
- [x] `pnpm --filter mentat-mobile typecheck` and `npx expo lint` pass.
- [x] Web service untouched; no device work.

## Appendix A — Calendar agenda: recorded reference data

> Source: https://gluestack.io/preview/calendar-agenda (RN-Web), viewport
> 390×844; a11y + DOM + computed styles, both themes, all states. Raw
> captures: `/tmp/opencode/gs/cal-*.json`, `snap*.txt`.

**Page:** bg `#000000` dark / `#FFFFFF` light (wrapper `#0A0A0A` behind).
Text: strong `#FAFAFA`/`#0B0B0F`, muted `#8E8E93`/`#6E6E76`,
faint `#5E5E66`/`#A1A1AA`, hairline `#232327`/`#E8E8EB`, brand
`#2563EB`.

**Header** (px 20, paddingTop ≈ 65 incl. status bar): h1 row (baseline,
gap 7) — month 28/800 ls −0.9 strong + year 28/400 faint; right: "Today"
pill (h 34, r 17, 1px hairline, px 14, 14/600 strong) + avatar 34 circle
(bg `rgba(136,136,136,0.27)`).

**Week strip** (px 12, mt 6, h 74; 7 equal cells ≈ 52 px): weekday
12/600 ls 0.2 muted (today: white 0.8), date 19/700 mt 3 strong
(today not selected: `#7FA8FF` dark / `#2563EB` light; selected: white),
dots mt 6 gap 3 (5×5 r 3, category accent, max 3).
- Today cell: absolute bg `rgba(37,99,235,0.26)` dark /
  `rgba(37,99,235,0.1)` light, r 18, 1px same-colour border, 46×74.
- Selected indicator: absolute 46×74 r 18, bg `#2563EB`, border-top
  1px `rgba(255,255,255,0.3)`, shadow `rgba(37,99,235,0.4) 0 6 12`;
  animates `translateX` between cells.
- Divider 1px hairline mt 10.

**Day header** (h 60, py 8/12, px 20): title ("Today" / weekday)
20/700 ls −0.4 strong; sub "Tuesday, November 17" 13.5 muted; right
badge (h 28, r 14, px 11, bg `#1C1C1F`/`#F1F1F3`) "4 events · 3h 30m"
12.5/600 muted.

**Agenda rows** (list inset left 10 / right 16; row pb 10):
- Time col 46, right-aligned, pt 14: "9:00" 13/600 lh 18 strong;
  "AM" 10.5/700 ls 0.4 faint.
- Dot col 22: vertical track 1.5px hairline; event dot 12 r 6 at mt 17
  (category accent).
- Card col flex-1: card r 16 overflow-hidden row — accent bar 4px
  full-height (category) + body flex-1 p 12:
  - optional eyebrow "UP NEXT · IN 40M" 10.5/800 (category deep colour,
    dark: blue `#0369A1` / light same) — first event after "now" on
    today only;
  - title row: title 16/600 ls −0.2 strong flex-1 + chevron 18 muted;
  - subtitle "9:00 – 10:00 AM · 1h" 13/600 mt 2 (category sub colour);
  - meta row mt 6 gap 8: location 13/400 muted flex-1 + avatar stack
    (26 circles, 2px border = card bg, overlap −8; overflow "+1" chip
    bg = category accent, border 2px card bg, r 13, white 10.5/700).
- **Expanded** (in place, after meta row): description 14/400 lh 20
  (`#D4D4D8`/`#3F3F46`); participant chip row (h 30, r 15, px 12,
  bg `rgba(255,255,255,0.09)`/`rgba(255,255,255,0.75)`, 13/500 strong,
  gap 6, wrap); "Directions" button full-width h 42 r 12
  (dark: bg `#C4B5FD` text `#0B0B0F`; light: bg `#6D28D9` white;
  14.5/700); remind row mt 8: label 13.5/500 + switch 42×42 r 12
  (track `rgba(255,255,255,0.09)` dark / `rgba(255,255,255,0.75)`
  light, knob 18 white, right = on).
- **Now indicator** (today only, in flow at the now time, h 28): red
  pill (h 18, r 9, px 6, "10:20" 11/700 white; red `#FF453A` dark /
  `#FF3B30` light) in the time col + 9px dot in the dot col + 1.5px
  red line across the card col.
- **Empty day** (centre, padding 56 40 0): chip 64 r 22
  bg `rgba(37,99,235,0.26)` + calendar icon 28 sw 1.8 (white dark /
  black light); "Nothing scheduled" 18/700 strong mt 18; caption
  14.5/400 lh 21 muted centre mt 6; "Add event" text button: plus 16 +
  14.5/700 (`#7FA8FF` dark / `#2563EB` light).

**FAB / quick add:** FAB 56 circle `#2563EB`, border-top 1px
`rgba(255,255,255,0.3)`, shadow `rgba(37,99,235,0.45) 0 8 16`, plus 26
white; right 20, bottom ≈ 50. Menu opens above the FAB (16 gap),
right-aligned column gap 14: rows h 46 = label 15.5/600 strong + chip
46 r 23 (bg `#1C1C1F`/white, 1px hairline, icon 20 sw 2.1 white).
Items (top→bottom): **Reminder** (bell-ring), **Focus time**
(hourglass), **Event** (calendar-plus). Items are stubs in the preview.

**Category palette** (accent / card dark / card light / sub dark /
sub light):
- violet `#8B5CF6` / `#1C1532` / `#F3EEFF` / `#C4B5FD` / `#6D28D9`
- blue `#0EA5E9` / `#0A1F2C` / `#E6F5FD` / `#7DD3FC` / `#0369A1`
- green `#10B981` / `#09231A` / `#E4F7F0` / `#6EE7B7` / `#047857`
- amber `#F59E0B` / `#2A1D07` / `#FEF4DD` / `#FCD34D` / `#B45309`

**Sample data (week Mon Nov 16 – Sun Nov 22, 2026; today = Tue 17):**
- Tue 17 (4 events, 3h 30m): 9:00–10:00 "Design review: checkout flow"
  violet, "Studio, 3rd floor", 3 attendees (Sofia Martinez, James
  Carter, Daniel Okafor), desc "Walk through the one-page checkout.
  Bring the tablet layouts and the open questions on guest checkout.",
  Directions + "Remind me 10 minutes before" switch; 11:00–11:30
  "1:1 with Daniel" blue, "Video call", 1 attendee, eyebrow
  "UP NEXT · IN 40M" (now = 10:20); 12:30–1:30 "Lunch with Priya"
  green, "Olive & Thyme, Market St", 1 attendee; 3:00–4:00 "Sprint
  demo" amber, "Video call", 3 + "+1" attendees.
- Wed 18 (2 events, 2h 45m): 10:00–12:00 "Focus time: Q1 roadmap"
  violet, "Quiet room, 2nd floor"; 4:30–5:15 "Dentist" amber,
  "Bright Smile Dental, 5th Ave".
- Dots: Mon 2 (blue, green), Tue 4 (violet, blue, green +), Wed 2
  (violet, amber), Thu 2 (violet, green), Fri 2 (blue, amber),
  Sat 1 (green), Sun 0. Thu/Fri/Sat event content not shown in the
  preview — invented in the same style (stage-5 convention).
- "Today" pill resets to today; unwired taps → "coming soon".

## Appendix B — Fitness today: recorded reference data

> Source: https://gluestack.io/preview/fitness-today (RN-Web), viewport
> 390×844; a11y + DOM + computed styles, both themes, tab states and
> bar selection. Raw captures: `/tmp/opencode/gs/fit-*.json`,
> `fit-snap1.txt`, `fit-light.png` (pixel-verified).

**Page:** bg `#000000` dark / `#F4F4F6` light. Text: strong
`#FAFAFA`/`#0A0A0A`, muted `#8E8E93`/`#6E6E76`. Card `#111113`/
`#FFFFFF` (1px border `#232327` dark / transparent light). Accent
orange `#FF5A45` dark / `#FF4530` light, tint `rgba(255,90,69,0.16)` /
`rgba(255,69,48,0.11)`.

**Header** (px 20, paddingTop ≈ 67): row [left col][right row gap 10,
centre-aligned] — left col (w 158): date eyebrow "SUNDAY, NOVEMBER 29"
12/700 ls 0.9 uppercase muted + "Today" h1 36/800 ls −1.2 lh 42;
right row: streak pill (h 36, r 18, tint bg, px ~9) = flame 19 box +
"12 day streak" 13.5/700 orange; avatar 42 circle.

**Rings card** (y 142, 350×236, r 28, 1px `rgba(255,255,255,0.07)`;
content p 18/10, row gap 10): dark gradient layer
`linear-gradient(124deg, #1C1C20, #0D0D0F)` dark /
`linear-gradient(124deg, #232327, #0C0C0E)` light + red bloom:
240×240 radial `#FF4530` glow at top-left (x −7, y −25 rel. card).
- Rings: 148×148 svg (3 stacked 2-circle layers), stroke 15:
  - Move: r 66.5, track `#FF2D55`, gradient `#FF2D55→#FF8A3C`
    (486/600 = 81%)
  - Exercise: r 48.5, track `#8FE000`, gradient `#8FE000→#D9FF4A`
    (32/30 = 100% capped)
  - Stand: r 30.5, track `#12B8F0`, gradient `#12B8F0→#5EEAD4`
    (9/12 = 75%)
- Legend (right of rings): 3 rows (≈ 52 px pitch): eyebrow 11/800 ls
  0.9 (Move `#FF8A3C`, Exercise `#D9FF4A`, Stand `#5EEAD4` — both
  themes) + value row: number 21/800 ls −0.6 white + "/ 600 kcal"
  12.5/500 `rgba(255,255,255,0.68)` dark / `0.55` light.
- Caption under the ring: "One ring closed, on pace for all three."
  13.5/400 lh 19 `rgba(255,255,255,0.68)`.

**Stat cards** (3 × 110×117, r 20, border; padding 12; gap 10):
row 1 = icon 14 + label 12/700 coloured (Steps `#B4F03A`/`#69B400`
footprints sw 2.4; Heart rate `#FF5A45`/`#FF4530` heart sw 2; Sleep
`#35D0F2`/`#0AA2CB` moon sw 2); value 22/800 ls −0.7 strong ("8,412",
"72" + unit "bpm" 12.5/600 muted, "7" + "h" + "24" + "m"); Sleep card
bottom row: "11:42" / "7:06" 10.5/500 muted, space-between.

**This week** (centred 312 px block, y ≈ 538): left col: "This week"
18/700 ls −0.3 + "Nov 23 to 29 · goal hit 2 of 7" 13 muted; right col
(right-aligned): "8,637" 22/800 ls −0.7 strong + "avg steps a day"
12 muted.
- Segmented (y 593, h 38, r 13, p 3; bg `#1C1C1F` dark / `#F0F0F3`
  light): 3 cells 102×32; active r 10 bg `#2E2E33` dark / `#191919`
  light; label 13.5 (700 strong / 500 muted).
- Chart (y ≈ 630–800): label col 28 px ("10k"/"600"/"30" 11/600
  muted) + plot 7 × 40 px cols starting x 67: bars 22 wide r 11,
  baseline y 795, max bar 124 px = max value of the metric; colours —
  normal `#2A2A2F`/`#E4E4E9`, goal-hit `#56565E`/`#BDBDC6`,
  today `#FF5A45`/`#FF4530`, **selected `#FAFAFA` dark / `#0A0A0A`
  light** (selected wins over goal-hit; today stays orange); faint
  1px goal line. Bubble above the selected bar (10 px gap): h 24 r 8
  px 8, bg white dark / `#0A0A0A` light, text `#111113` dark /
  `#FAFAFA` light, 12/700 ("8,412" / "486 kcal" / "32 min").
  Day letters below (y 803): 12/500 muted, today 12/700 orange.
- Tab data — steps [6240, 9120, 7480, 11260, 5310, 12640, 8412]
  goal 10 000, avg 8 637, hit 2/7; kcal [412, 548, 465, 642, 371, 705,
  486] goal 600, avg 518, hit 2/7; minutes [22, 41, 28, 52, 16, 64, 32]
  goal 30, avg 36, hit 4/7. (Mon→Sun, Nov 23–29.)

**Recent workouts** (y ≈ 862; card 350 r 24 border, padding 4 16,
rows 73 px, 1px dividers `#232327`/`#ECECF7` between): header row
"Recent workouts" 20/700 ls −0.4 + "See all" 14.5/600 orange (right).
Row = chip 46 r 15 (tint 15 % of row colour) + icon 22 sw 2.2 (row
colour: run `#FF5A45` footprints; ride `#35D0F2` bike; strength
`#B4F03A` dumbbell; light: `#FF4530`/`#0AA2CB`/`#69B400`) + title col
(title 16/600 ls −0.2 strong; sub 13 muted "Today, 7:05 AM") +
sparkline 48×28 (wavy path sw 1 row-colour + start dot 2.6 + end dot
3.2 filled) + right col (value 16/700 ls −0.3 strong + "kcal" 12/500
muted baseline; "31 min" 13 muted).
Workouts: Morning run (Today, 7:05 AM, 31 min, 342 kcal); Evening
ride (Yesterday, 6:20 PM, 46 min, 418 kcal); Upper body (Friday,
7:30 AM, 42 min, 268 kcal).

**Unwired:** See all, stat tiles, workout rows, avatar → "coming
soon" alert.
