# Stage 0009: Health tab → gluestack "Medication reminders" (mobile)

**Status:** done (2026-12-14)
**Started:** 2026-12-14

## 1. Goal

Rebuild the mobile **Health** ("Здоровье") tab — currently rendering the
stage-0007 "Fitness today" pattern — as a faithful native reconstruction of
the gluestack **"Medication reminders"** pattern screen
(https://gluestack.io/preview/medication-reminders). The pattern is a **Pro**
screen: the gluestack MCP (Hobby plan) cannot fetch its code, so the screen is
reconstructed from the live preview (RN-Web, viewport 390×844): a11y trees,
DOM geometry, computed styles in **both themes**
(`?theme=dark` / `?theme=light`), interaction states, and PNG pixel probes.
Same method as stages 0004/0005/0007.

## 2. Scope

- In:
  - **Reference source**: the live preview page (see appendix below —
    complete structure, both-theme palettes, sample data, interaction
    states). Raw captures in `/tmp/opencode/medrem/`.
  - **Pattern file** (stage-4/5 convention: single self-contained file in
    `src/components/patterns/`): `medication-reminders.tsx` — header
    (date eyebrow + "Medications" + bell button with green dot), hero
    "Today's doses" card (dark-green gradient panel in BOTH themes, 33%
    progress ring, "2 of 6 taken", streak pill, 7 mini week-bars),
    out-of-stock banner (Salbutamol, "Order now"), "NEXT IN 5H"
    Atorvastatin card (Snooze 30 min / Taken), three time-of-day sections
    (Morning 2/2, Afternoon 0/1, Evening 0/3) with med rows in
    taken / skipped / pending states, hint line, Refills card (5 meds with
    progress bars + Reorder links + "Order all"), "This week" card (77%
    badge, 7 bars, TAKEN / SKIPPED / DAY RUN stats + caption).
  - `usePalette()` keyed on `useAppScheme()`: the reference's own
    hardcoded light/dark palettes (appendix) — the screen themes itself
    and works in both app themes.
  - All UI copy through `useLocale().t()`; new `med_*` keys in both expo
    dictionaries. Med names, pharmacy name, dose units ("50 mcg") and
    clock times stay in the en form (stage-4/5 convention).
  - Self-contained **sample data** with local state so the screen is
    interactive like the reference: tapping the plus circle marks a dose
    as taken (ring %, "N of 6 taken", "N doses left", section counter,
    next-dose card and This-week stats all update — exactly like the
    preview); tapping the taken check circles it back (undo). Unwired
    actions (bell, Snooze, Order now / Order all / Reorder, dots menu,
    skipped row) answer with the app's "coming soon" alert
    (stage-3 convention).
  - **No network**: everything is sample data.
  - **Route**: `src/app/(tabs)/health.tsx` body swapped to
    `<MedicationRemindersPattern />` (tab stays between Money and Food,
    same label/icon).
  - `translations.ts` — `med_*` keys, ru + en.
  - Checks: `pnpm --filter mentat-mobile typecheck` + `npx expo lint`.
- Out (explicitly NOT doing in this stage):
  - **Web service** — untouched.
  - Real data wiring (API, local tables) — sample data via the
    Data/Actions contract, same as stages 0004/0005/0007.
  - The reference's hold-to-confirm vertical Undo/Skip buttons (rendered
    at opacity 0 in the reference — they are hold affordances, not
    default-state UI) and the dots-menu popup (toggles
    `aria-expanded` on the mark-as-taken button; the popup itself never
    appeared in the a11y tree).
  - Physical device work.

## 3. Plan

1. RE the preview (done — appendix below; raw captures
   `/tmp/opencode/medrem/`: `snap-dark.txt` a11y, `dom-dark-settled.json`
   dark DOM after entrance animations settled, `dom-light.json` light DOM,
   `svgs-dark.json` all 51 SVG markups, `dark.png` / `light.png` /
   `dark2.png` screenshots, `snap-after-taken.txt` mark-as-taken state,
   `snap-menu.txt` dots-menu probe).
2. Add i18n keys (`med_*`).
3. Implement `medication-reminders.tsx`; swap `health.tsx` body.
4. Typecheck + lint; fix.
5. Log + summary; commit + push.

## 4. Acceptance criteria

- [x] Health tab renders the Medication-reminders pattern (dark + light,
      ru + en) instead of Fitness-today; header, hero card, banner,
      next-dose card, 3 sections / 6 med rows, Refills, This-week all
      present. (Device-passed 2026-12-14, all four ru/en × dark/light
      cells — see `log.md` "Device pass" and `summary.md`.)
- [x] Mark-as-taken works like the reference: tapping the plus circle on a
      pending row switches it to taken (emerald check, muted name,
      "Taken <time>"), the ring goes 33%→50%, "2 of 6"→"3 of 6",
      "3 doses left."→"2 doses left.", the section counter and the
      next-dose card update (Atorvastatin → Omega 3, "NEXT IN 6H",
      7:00 PM); tapping the check reverts it. (Local-state logic mirrors
      the reference's recorded interaction diff, `snap-after-taken.txt`.)
- [x] Both themes use the reference palettes (appendix); the hero card
      stays dark-green in both themes (verified against the rendered
      preview pixels).
- [x] Unwired actions → "coming soon" alert.
- [x] `pnpm --filter mentat-mobile typecheck` and `npx expo lint` pass.
- [x] Web service untouched.

## Appendix — Medication reminders: recorded reference data

> Source: https://gluestack.io/preview/medication-reminders (RN-Web),
> viewport 390×844; a11y + DOM + computed styles, both themes,
> interaction states; PNG pixel probes for the disputed layers. Raw
> captures: `/tmp/opencode/medrem/`.

**Page:** bg `#0A0B0E` dark / `#F4F6F8` light; content padding
`71px 18px 62px` (71 includes the safe area). Text dark: strong
`#F5F6F8`, muted `#8A8F99`, faint `#565B65`. Text light: strong
`#0D0F14`, muted `#6B717C`, faint `#A4A9B3`. Emerald: primary `#10B981`,
bright `#34D399` (dark-theme text) / `#0D9467` (light-theme text),
tints `rgba(16,185,129,0.16)` dark / `0.1` light.

**Header** (row gap 12): left col — date eyebrow "Tuesday, November 17"
12.5/700 ls 1 muted, **rendered UPPERCASE via CSS `text-transform:
uppercase`** (DOM text is title case; the a11y name is the transformed
form) + h1 "Medications" 34/800 ls −1 strong. Right — bell button 44×44 r 22: dark bg `#191C23` +
1px `#2A2E37` border; light white bg + 1px `#E0E4E9` border; bell icon
19 (`#F5F6F8` dark / `#0D0F14` light) + 8×8 r 4 emerald dot top-right
(1px border = card bg).

**Hero card** (y 141, 354×217, r 28, overflow hidden):
- Green zone (top 147 px, p 20, row gap 16): background = **dark emerald
  gradient in BOTH themes** (verified by pixels in both themes):
  `linear-gradient(112.388deg, #064631, #042A21)` dark /
  `linear-gradient(112.388deg, #053B29, #031E15)` light. (The preview
  DOM also carries a third, bright-emerald `#1EBD89→#0E9D6E` layer that
  is a theme-transition crossfade remnant — never visible in the
  settled state.) Decorative glows (absolute, clipped by the card;
  page-coord rects): white `rgba(255,255,255,0.08)` rect [167,36,308,372];
  1px `rgba(255,255,255,0.14)` border-only circle [141,137,300,300]
  r150; emerald circle [181,12,300,300] r150 `rgba(16,185,129,0.2)`
  dark / `0.24` light; emerald circle [−51,177,240,240] r120
  `rgba(16,185,129,0.12)` dark / `0.16` light; emerald circle
  [79,72,140,140] r70 same tint; white `rgba(255,255,255,0.14)` circle
  [−51,177,240,240] r120 (concentric with the 240 emerald circle).
- Ring (100×100 svg): track circle r 45 sw 10 `rgba(255,255,255,0.14)`
  dark / `0.18` light; progress circle r 45 sw 10 `#34D399` round cap,
  dasharray 282.743, offset = 282.743·(1−pct) (33% → 188.496),
  **rotated so the arc starts at 12 o'clock and sweeps clockwise**
  (reference rotates the whole ring parent; pixels confirm top→right
  arc; we apply `rotate(-90 50 50)` to the progress circle only so the
  centre text stays upright). Centre: "33" 34/800 ls −1 white +
  "%" 16/700 ls −1.
- Text col: "TODAY'S DOSES" 11/700 ls 1.1 uppercase
  `rgba(255,255,255,0.65)`; "2 of 6 taken" 24/800 ls −0.6 white;
  "3 doses left." 13 `rgba(255,255,255,0.76)`; streak pill (h 26 r 13,
  bg `rgba(255,255,255,0.16)`, 1px `rgba(255,255,255,0.1)` border, px 10,
  gap 6): lucide **pill-bottle** icon 13 `#34D399` (capped bottle +
  label rect — verified against the preview SVG markup; `PillBottle`
  from `lucide-react-native`) + "24-day streak" 12/700 white.
- Bar zone (bottom 90 px, r `0 0 28 28`, p `12 20 14`, row gap 8): bg
  **transparent in dark** (page bg shows through) / **white in light**.
  7 columns (w 38, gap 8; today = last): bar 6×40 r 3, track
  `rgba(255,255,255,0.14)` dark / `#E4E8EC` light; fill
  `rgba(255,255,255,0.78)` dark / `rgba(13,15,20,0.78)` light (full) or
  `0.5` (partial), today `#34D399` dark / `#10B981` light; label 10.5/800
  ls 0.6 `rgba(255,255,255,0.55)` dark / `rgba(13,15,20,0.55)` light
  (today emerald). Sample heights (of 40): W 40, T 33, F 40, S 40,
  S 33, M 27, T(today) 13. Week = rolling 7 days ending today,
  Wed 11 – Tue 17 Nov 2026 (en letters W T F S S M T; ru first letters
  С Ч П С В П В = Ср Чт Пт Сб Вс Пн Вт), today last.

**Out-of-stock banner** (y 370, 354×88, r 20, p `14 14 14 16`): dark bg
`rgba(252,165,165,0.14)` + 1px `rgba(252,165,165,0.26)` border; light bg
`rgba(220,38,38,0.08)` + 1px `rgba(220,38,38,0.26)` border. Left accent
bar 4×86: `#FCA5A5` dark /
`#DC2626` light. Content row (gap 11, centre-aligned): beacon chip
20×20 r 10 tint + pulsing 18 r 9 circle (`#FCA5A5`/`#DC2626`, opacity
oscillates ~0.4–0.97) + static 9 r 4.5 dot; text col — name 15.5/800
ls −0.2 strong + " 100 mcg" 13/600 muted ls −0.2, below "Out of stock ·
0 doses left" 12.5/700 `#FCA5A5` dark / `#DC2626` light; "Order now"
button (h 34 r 17, px 13, gap 5): bg `#FCA5A5` dark / `#DC2626` light,
refresh-cw icon 13 (`#7A1418` dark / white light), text 12.5/800
(`#7A1418` dark / white light). Footer row (mt 12, gap 10): 3 empty pill
glyphs 12×7 r 3.5 1px `rgba(252,165,165,0.45)` border gap 4 + "Last
filled Aug 4 · Bellmore Pharmacy" 11.5/600 muted.

**Next-dose card** (y 470, 354×192, r 22, p 16; row gaps ≈12): dark bg
`#22262F` + 1px `rgba(16,185,129,0.24)` border + shadow
`rgba(16,185,129,0.14) 0 10 26`; light white bg + same
`rgba(16,185,129,0.24)` border + shadow `rgba(13,15,20,0.08) 0 12 22`.
Glow: 148 circle r 74 at [269,425] (page coords), 1px
`rgba(16,185,129,0.22)` border, top-right (overflows the card, clipped).
Content: icon chip 60×60 r 18 bg red-tint `rgba(239,68,68,0.22)` dark /
`0.16` light (+ 1px `rgba(16,185,129,0.34)` border dark) with the
52×28 capsule svg; text col — pulsing emerald dot 9 (dark) / 8 (light)
r 4 `#10B981` + "NEXT IN 5H" 10.5/800 ls 1 `#34D399` dark / `#0D9467`
light; "Atorvastatin" 18/800 ls −0.4 strong; "20 mg · 1 capsule · 6:30
PM" 13 muted. Chip row: "Take with food" chip (h 24 r 12, px 9, gap 6,
bg `#15171D` dark / `#F0F2F5` light): utensils icon 13 muted + text
12/600 muted. Button row (gap 10): "Snooze 30 min" (h 48 r 14, flex-1:
bg `#15171D` dark + 1px `#2A2E37` / `#F0F2F5` light; clock icon 16 strong
+ label 14.5/700 strong); "Taken" (w 109 h 48 r 14, bg `#10B981`, shadow
`rgba(16,185,129,0.4) 0 8 14`, check 17 white + label 15/800 white).

**Section header** (h 30, gap 9, px 2): chip 30×30 r 10 bg
`rgba(16,185,129,0.16)` dark / `0.1` light + 18 icon `#34D399` dark /
`#0D9467` light (lucide sunrise / sun / moon sw 2.4); title 17/800
strong + range 12/500 muted (baseline); right "2/2" 13/700 — emerald
when the section is complete, muted otherwise. Progress track below
(mt 8): 350×3 r 1.5, base `#262A32` dark / `#E4E8EC` light, fill
`#10B981` width = pct (Morning 100%, Afternoon 0%, Evening 0%).

**Med row** (h 84, r 20, p `10 6 10 12`; skipped row h 90):
- Backgrounds: dark `#191C23` + 1px `#2A2E37` border (+ shadow
  `rgba(255,255,255,0.07) 0 0 0`); light white + 1px `#E0E4E9` border +
  shadow `rgba(13,15,20,0.04) 0 8 14` (skipped row additionally opacity
  0.72 — in BOTH themes).
- Left accent bar 3×(h−2) r `20 0 0 20`: taken `#10B981`; skipped
  `#FCA5A5` dark / `#DC2626` light.
- Content row (gap 12): icon chip 44×44 r 14 bg = med colour 22% dark /
  16% light tint + med shape svg (≈36×20); **taken rows add a 1px
  `rgba(16,185,129,0.45)` border to the chip**; text col.
- Name 16/700: pending strong; taken muted (`#8A8F99`/`#6B717C`);
  skipped faint (`#565B65`/`#A4A9B3`) + 2px strikethrough `#94A3B8`.
- Dose row (flex-wrap, gap `4px 8px`): quantity 13/800 strong ("1
  tablet") + "· 50 mcg" 13/500 muted + **time chip on ALL row states**
  (taken rows keep theirs too) — h 20 r 10, px 8, bg = med colour
  20% dark / 12% light tint, text 11.5/800 = **full med colour in dark**
  (e.g. amber `#F59E0B`) / dark variant in light (amber `#B07208`).
  When the row is narrow the chip wraps to its own line (Omega 3 row).
- Status/note row (mt 4, gap 8, 12.5/600): taken "Taken 7:02 AM"
  `#34D399` dark / `#0D9467` light; skipped "Skipped today" `#94A3B8` +
  chip (h 20 r 10, px 8, bg `rgba(252,165,165,0.14)` dark /
  `rgba(220,38,38,0.08)` light) "Out of stock" 10.5/800
  `#FCA5A5`/`#DC2626`; pending note ("With food", "Two drops under the
  tongue") faint.
- Right controls:
  - **taken**: 44×44 button → circle 30 r 15: base `#15171D` dark /
    `#F0F2F5` light + emerald `#10B981` overlay circle (both 30 r 15,
    stacked — the base shows during the entrance animation) + check
    icon 15 white sw 3.4.
  - **skipped**: circle 30 r 15 bg `#15171D`/`#F0F2F5` (2px transparent
    border) + skip-forward icon 13 `#94A3B8` sw 2.4.
  - **pending**: right column (w 46, gap 8) = pill row (3 × 12×7 r 3.5,
    med-colour fill + 1px med-colour border, gap 4) above the "More
    options" button 30 r 15 (bg `#15171D` dark + 1px `#2A2E37` /
    `#F0F2F5` light) with ellipsis-vertical icon 16 `#8A8F99` dark /
    `#6B717C` light; plus the "Mark as taken" button 44×44 → circle
    30 r 15 transparent fill, 2px border `#565B65` dark /
    `#A4A9B3` light + plus icon 15 `#565B65` dark /
    `#A4A9B3` light.
- Hint under the first pending row (mt 6, px 4): "Tap the circle to log
  a dose. Hold it, or use the menu, to skip." 11.5/600 faint.
- Hidden hold affordances (opacity 0 in the reference, NOT rendered):
  vertical 80-px "Undo" (taken rows, bg `#15171D` dark / `#F0F2F5`
  light) / "Skip" (pending rows, bg `#2A2E37` dark / `#DDE2E8` light)
  buttons with undo-2 / skip-forward icon 17 + label 12/700.

**Refills card** (y 1502, 354×648, r 24, p 16; rows stacked, each
p `14 0`): dark bg `#22262F` + 1px `rgba(16,185,129,0.18)` border +
shadow `rgba(16,185,129,0.14) 0 10 26`; light white + 1px `#E0E4E9`
border, shadow `rgba(13,15,20,0.07) 0 12 22`. Header row (gap 10): "Refills" 17/800 +
"5 run low within 3 weeks" 13/500 muted; right "Order all" button (h 32
r 16, px 12, gap 5, bg emerald tint): refresh-cw 14 `#34D399`/`#0D9467`
+ label 12.5/700 same colour. Med row (gap 12): icon chip 40×40 r 13
(tint + svg ≈34×18); text col (w 268, rows gap 8):
- line 1 (gap 8): name 15/700 ls −0.2 strong + amount 12.5/600 muted
  ls −0.2 | "Fill by Nov 17" 11.5/700 muted (right);
- line 2 (gap 8): track 230×5 r 3 (`#262A32`/`#E4E8EC`) + fill
  (`#FBBF24` dark / `#B45309` light) | "0 of 1" 11.5/600 muted;
- line 3 (gap 8): status chip (h 22 r 11, px 8, gap 5): out-of-stock →
  bg `rgba(252,165,165,0.14)`/`rgba(220,38,38,0.08)`, refresh-cw 11 +
  "Out of stock · order now" 11.5/700 `#FCA5A5`/`#DC2626`; low →
  bg `rgba(251,191,36,0.15)`/`rgba(180,83,9,0.09)`, refresh-cw 11 +
  "Refill tomorrow" / "Refill in N days" 11.5/700 `#FBBF24`/`#B45309`;
  right "Reorder" = label 12/800 `#34D399`/`#0D9467` + chevron-right 15
  (gap 2);
- line 4: "Bellmore Pharmacy, 4th St · last filled Aug 4" 11/500 faint.

**This-week card** (y 2170, 354×302, r 22, p 16): dark bg `#191C23` +
1px `#2A2E37` border + shadow `rgba(255,255,255,0.07)`; light white +
1px `#E0E4E9` border, shadow `rgba(13,15,20,0.05) 0 8 16`. Header: "This week" 17/800 ls −0.3
+ "2 taken and 1 skipped today" 13/500 muted; right badge (h 26 r 13,
px 10, gap 5, emerald tint bg): trending-up 13 `#34D399`/`#0D9467` +
"77%" 12/800. Bars (mt 16, row gap 8, 7 × w 39 gap 7): track 39×58 r 7
(`#262A32`/`#E4E8EC`); fill `#434957` dark / `#BDC4CE` light — heights
(of 58): W 58, T 48, F 58, S 58, S 48, M 39
(`rgba(16,185,129,0.5)`), T 19 (`#10B981`); labels 10.5/800 ls 0.6
faint (today emerald). Stats row (mt 18, 1px top border
`rgba(128,128,128,0.16)` dark / `#E6E9ED` light, pt 14): 3 × flex-1
centre blocks = value 24/800 ls −0.6 strong + label 10.5/700 ls 1 muted
uppercase, 1×34 dividers (`#24272F`/`#E6E9ED`) between ("2 TAKEN", "1
SKIPPED", "24 DAY RUN"). Caption row (mt 14, gap 8): trending-up 14
emerald + "On track for 25 days. Best run this month was 31 days."
12.5/600 muted.

**Sample data (Tue 17 Nov 2026):** 6 doses, 2 taken, 33%.
- Morning ("6 to 10 AM") 2/2: **Levothyroxine** — 1 tablet · 50 mcg,
  7:00 AM, taken 7:02 AM (amber `#F59E0B`, tablet shape); **Metformin**
  — 2 tablets · 500 mg, 7:30 AM, taken 7:41 AM (sky `#0EA5E9`, tablet).
- Afternoon ("12 to 4 PM") 0/1: **Salbutamol** — 2 puffs · 100 mcg,
  2:00 PM, skipped today + out of stock (teal `#14B8A6`, inhaler shape).
- Evening ("6 to 9 PM") 0/3: **Atorvastatin** — 1 capsule · 20 mg,
  6:30 PM, with food, NEXT IN 5H (red `#EF4444`, capsule); **Omega 3**
  — 1 capsule · 1000 mg, 7:00 PM, with food (violet `#8B5CF6`, capsule);
  **Vitamin D3** — 2 drops · 2000 IU, 8:00 PM, two drops under the
  tongue (orange `#F97316`, bottle).
- Light-theme med text colours (time chips etc.): amber `#B07208`,
  sky `#0A77A8`, teal `#0E8478`, red `#AC3131`, violet `#6442B1`,
  orange `#B35310`.
- Hero week bars (Wed 11 → Tue 17 Nov, rolling 7 days ending today):
  [100, 82.5, 100, 100, 82.5, 67.5, 32.5]%.
- Streak: 24 days. Bellmore Pharmacy, 4th St.
- Refills (5): Salbutamol 100 mcg — fill by Nov 17, 0 of 1, out of
  stock · order now, last filled Aug 4; Atorvastatin 20 mg — Nov 18,
  6 of 30, refill tomorrow, Oct 18; Levothyroxine 50 mcg — Nov 20, 9 of
  30, refill in 3 days, Oct 22; Vitamin D3 2000 IU — Nov 26, 24 of 60,
  refill in 9 days, Oct 30; Metformin 500 mg — Dec 5, 42 of 90, refill
  in 18 days, Nov 2.
- This week: 77%, bars [100, 82.8, 100, 100, 82.8, 67.2, 32.8]% (Mon →
  Tue, today last), 2 TAKEN / 1 SKIPPED / 24 DAY RUN, caption as above.

**Interaction states (recorded):**
- Tap "Mark X as taken" (plus circle) → row becomes taken (emerald
  check, muted name, "Taken <scheduled time>"), ring 33%→50%, "2 of 6
  taken"→"3 of 6", "3 doses left."→"2 doses left.", Evening counter
  0/3→1/3, next-dose card advances to the next pending med ("NEXT IN
  6H", "Omega 3", "1000 mg · 1 capsule · 7:00 PM"), This-week "2 taken
  and 1 skipped" updates. (Verified via a11y diff
  `snap-dark.txt` vs `snap-after-taken.txt`.)
- Tap the taken check circle → "Undo X" (row back to pending).
- Tap "More options" (dots) → toggles `aria-expanded` on the mark-as-
  taken button; the popup menu itself never appeared in the a11y tree
  (animated overlay).
- Hidden vertical Undo/Skip buttons (opacity 0) are hold-to-confirm
  affordances per the hint text; not part of the default-state UI.
- "Snooze 30 min", "Taken" (next card), "Order now", "Order all",
  "Reorder", bell, out-of-stock banner tap → actions (unwired here).

**Med shape SVGs** (viewBox `0 0 52 28`; dark: fill = colour @ 0.22,
stroke = colour @ 0.6 sw 1.6; light: fill @ 0.16, stroke @ 0.5):
- **capsule** (Atorvastatin, Omega 3): rounded rect (1.5,1.5,49,25,
  rx 12.5) + centre line `M26 2 V 26` (full colour sw 1.8, opacity 0.65).
- **tablet** (Levothyroxine, Metformin): circle (26,14, r 12.5) +
  score line `M19 14 H 33` (full colour sw 1.8 round).
- **inhaler** (Salbutamol): rect (17,3,18,22, rx 4.5) + rect
  (20.5,18,11,4.5, rx 1.8) filled colour @ 0.7.
- **bottle** (Vitamin D3): path `M17 4 H 35 L 37 21 Q 26 27 15 21 Z` +
  line `M18 9 H 34` (sw 1.6, opacity 0.6).

**Unwired in our build:** bell, Snooze 30 min, Order now / Order all /
Reorder, dots menu, skipped-row tap → "coming soon" alert. Interactive:
mark-as-taken / undo (local state, mirrors the reference behaviour).
