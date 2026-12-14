# Stage 0009 — Final Report

**Completed:** 2026-12-14

## 1. What was done

The mobile **Health** ("Здоровье") tab was rebuilt from the stage-0007
"Fitness today" pattern into a native reconstruction of the gluestack
**"Medication reminders"** pattern screen
(https://gluestack.io/preview/medication-reminders). The pattern is a
**Pro** screen (code not fetchable on this gluestack plan), so the screen
was reconstructed from the live preview (RN-Web, 390×844): a11y trees,
DOM geometry, computed styles in **both themes**, interaction states, and
PNG pixel probes — same method as stages 0004/0005/0007. Full reference
appendix in `task.md`; RE process + gotchas in `log.md`; raw captures in
`/tmp/opencode/medrem/`.

**Files:**

- `apps/expo/src/components/patterns/medication-reminders.tsx` (new,
  single self-contained file — stage-4/5 convention):
  - `usePalette()` — the reference's own hardcoded light/dark palettes
    (appendix), keyed on `useAppScheme()`: page `#0A0B0E/#F4F6F8`,
    rows/cards `#191C23`/white + 1px `#2A2E37`/`#E0E4E9`, chips
    `#15171D/#F0F2F5`, emerald `#10B981` + bright `#34D399/#0D9467`,
    pink/red OOS `#FCA5A5/#DC2626` families, amber refill
    `#FBBF24/#B45309`, the 6 med colours + their light-theme dark
    variants, hero glows. The hero card's green zone stays **dark
    emerald in BOTH themes** (`#064631→#042A21` dark /
    `#053B29→#031E15` light, `linear-gradient(112.388deg, …)` equivalent)
    — verified against rendered preview pixels in both themes.
  - `useMedFmt()` — locale-aware: eyebrow date ("Tuesday, November 17" /
    "Вторник, 17 ноября", uppercased via `textTransform` like the
    reference's CSS `text-transform: uppercase`) and the 7 day letters
    (W T F S S M T / С П В С С П В) for both bar charts.
  - `usePlural()` — ru/en 1/2-4/5+ plural helper (local duplicate of the
    nutrition-log convention) for dose quantities, "N doses left.",
    "Refill in N days".
  - Screen: header (eyebrow + "Medications" 34/800 + bell button with
    emerald dot); **hero card** — `LinearGradient` green zone (147 px,
    glows clipped at its boundary like the reference's
    `overflow:hidden`+`z-index` stacking) with the 100 px SVG progress
    ring (r 45 sw 10, track `rgba(255,255,255,0.14)/0.18`, `#34D399`
    round-cap arc starting at 12 o'clock via `rotate(-90 50 50)`),
    "2 of 6 taken" / "3 doses left." / 24-day streak pill (lucide
    `PillBottle`) + 7 mini week-bars (6×40 r3, full/partial/today
    fills); **out-of-stock banner** (Salbutamol, pulsing beacon chip —
    Reanimated opacity loop, empty-capsule glyphs, "Order now" pill
    `#FCA5A5`+`#7A1418` dark / `#DC2626`+white light); **next-dose card**
    (med-shape glyph in 60×60 tint chip, pulsing "NEXT IN 5H" eyebrow,
    "Take with food" chip, "Snooze 30 min" + "Taken" buttons);
    **3 time-of-day sections** (Morning 2/2, Afternoon 0/1, Evening 0/3,
    each with emerald icon chip + counter + 3 px progress track) with
    med rows in **taken / skipped / pending** states (accent bar, 44×44
    med-shape chip, name/dose/time-chip lines, status line, right
    controls: emerald check / skip-forward / pill-row + dots + plus
    circle); hint line (stateful — drops once the evening section has a
    taken dose, exactly like the reference); **Refills card** (5 meds,
    glyph chip, name/amount + "Fill by …", 5 px progress bar + "N of M",
    status chip "Out of stock · order now" / "Refill tomorrow" / "Refill
    in N days", "Reorder" + chevron, pharmacy line, "Order all" button);
    **"This week" card** (77% trending-up badge, 7-bar chart of 58,
    TAKEN / SKIPPED / DAY RUN stats with dividers, caption).
  - **Custom med-shape glyphs** (react-native-svg, viewBox 0 0 52 28,
    taken from the preview's SVG markup): capsule (split line), tablet
    (score line), inhaler (body + mouthpiece), dropper bottle (shoulder
    path + fill line) — coloured per med.
  - Sample data (fixed Tue Nov 17 2026, Bellmore Pharmacy, sample "now"
    1:30 PM) with local state so the screen is interactive like the
    reference: tapping the plus circle marks a dose taken (ring 33%→50%,
    "2 of 6"→"3 of 6", "3 doses left."→"2 doses left.", section counter,
    next-dose card advances Atorvastatin→Omega 3 "NEXT IN 6H", This-week
    subtext + TAKEN stat all update); tapping the taken check reverts
    it (undo). Unwired actions (bell, Snooze, Order now / Order all /
    Reorder, dots menu, skipped-row tap) answer with the app's
    "coming soon" alert (stage-3 convention). `Data`/`Actions` contract
    exported for future wiring.
- `apps/expo/src/app/(tabs)/health.tsx` — body swapped to
  `<MedicationRemindersPattern />` (tab stays between Money and Food,
  same label/icon). `fitness-today.tsx` kept in `components/patterns/`
  as the stage-0007 artifact, now unused.
- `apps/expo/src/i18n/translations.ts` — ~55 `med_*` keys, ru + en
  (copy matched against the a11y snapshot verbatim; med names,
  pharmacy, dose units and clock times stay en-form per stage-4/5
  convention).
- `docs/stages/0009-health-medication-reminders/{task,log,summary}.md`.

**gluestack-ui v5 components used:** `GPressable` (bell, banner button,
Snooze/Taken, dots, plus circle, taken check, skipped control, Reorder,
Order all). Plain RN + Reanimated + react-native-svg +
expo-linear-gradient where gluestack cannot (ring, glyphs, gradient
panel, pulsing beacons).

## 2. Verification

- `pnpm --filter mentat-mobile typecheck` — clean.
- `npx eslint src` (in `apps/expo`) — 0 problems. (`npx expo lint`
  prints a Node-version warning on this box but exits 0.)
- `npx expo export --platform android` — full bundle smoke test passed
  (10 MB Hermes bundle with the new screen).
- **Device pass run 2026-12-14 on the Galaxy A56** (ru/en × dark/light,
  full matrix — see `log.md` for the procedure):
  - **ru + dark:** every palette value probed against the appendix —
    page `#0A0B0E`, rows `#191C23`, next-dose card `#22262F`, Refills
    `#22262F`, banner `#FCA5A5` button + `rgba(252,165,165,0.14)` bg
    blend, Taken button `#10B981`, Snooze `#15171D`, section-chip blend
    `#0B2721` (exact), week bars `#34D399` today / `#D1D1D2` full
    (exact over-track blend), hero dark-emerald gradient zone,
    This-week card `#191C23` + fill `#434957` + today `#10B981` +
    track `#262A32` + M-bar emerald-50% blend `#1B725A` — all exact or
    exact-blend. All ru copy + sample data match the reference.
  - **ru + light:** page `#F4F6F8`, white cards/rows, "Order now"
    `#DC2626`, banner bg blend `#F2E6E8`, Snooze `#F0F2F5`, week bars
    `#10B981` today / `#3C3F44` full, **hero stays dark emerald in
    light theme** (device pixels match the reference decision),
    light-theme med text colours exact (`#0A77A8` sky, `#AC3131` red,
    `#6442B1` violet, `#B35310` orange), This-week fill `#BDC4CE` /
    track `#E4E8EC` / today `#10B981` exact.
  - **en + light / en + dark:** copy verified verbatim against the
    reference a11y snapshot ("TUESDAY, NOVEMBER 17", "3 of 6 taken",
    "2 doses left.", "Out of stock · 0 doses left", "Last filled
    Aug 4 · Bellmore Pharmacy", "NEXT IN 6H", "Take with food",
    "Snooze 30 min" + a11y "Snooze until later", "Order now" + a11y
    "Order a refill of Salbutamol", "Refill in N days",
    "3 taken and 1 skipped today"); dark palette re-probed exact.
  - **Interactions:** mark-as-taken (plus circle) → row taken
    ("Принято 6:30 PM"), ring 33%→50%, "2 of 6"→"3 of 6",
    "3 doses left."→"2 doses left.", Evening 0/3→1/3, next-dose card
    advances Atorvastatin→Omega 3 ("NEXT IN 6H", "7:00 PM"),
    This-week subtext "2 taken…"→"3 taken…", hint line drops;
    tapping the taken check reverts everything (hint returns).
    Stubs verified on device: bell, "Snooze 30 min", "Order now" →
    "Ментат / Скоро будет" alert (Order all / Reorder / dots share
    the same `soon()` path in code).
  - **Two deviations found on device and fixed** (rebuilt +
    re-verified):
    1. ru eyebrow rendered "ВТОРНИК, 17 НОЯБРЬ" — a standalone
       `toLocaleDateString("ru-RU", { month: "long" })` returns the
       nominative "ноябрь"; the genitive "ноября" is only produced
       when day+month are formatted in one call. Fix: ru eyebrow now
       uses `{ day: "numeric", month: "long" }` → "Вторник, 17
       ноября".
    2. Hero showed "4 приёма осталось." vs the reference's "3 doses
       left." — the "left" count must exclude the skipped
       out-of-stock dose (6 − 2 taken − 1 skipped = 3). Fix:
       `left = total − taken − skipped`.
  - Settings restored to the user's original state afterwards
    (Язык = Русский, Тема = Тёмная); app force-stopped so the local
    mark-as-taken state resets to the sample default.

## 3. Gotchas worth remembering

- **Mid-transition DOM dumps lie.** `dom-light.json` was captured during
  the theme crossfade: it showed the bright-emerald hero gradient layer
  as the visible one and *no borders* on the light-theme rows/cards/
  bell/refills card. Settled live computed-style probes show the dark-
  emerald hero in both themes and 1px `#E0E4E9` borders everywhere.
  Rule: for a transitionable preview, dump the DOM after a fresh reload
  + settle wait, and re-probe disputed values live
  (`getComputedStyle` on rect-matched elements).
- **The reference's hero is two stacked layout tricks**: the green-zone
  div is `overflow:hidden` + `z-index:1` over the white bar-zone div
  (`z-index:0`, y268 h90 in the absolute layout) — so visible green
  extends the full 147 px and white starts at y288. A plain flow layout
  (green zone 147 px + white bar zone below) reproduces the settled
  pixels exactly.
- **Ring start angle lives on the parent, not the circles**: the
  preview rotates the ring's parent div (`matrix(0,-1,1,0,0,0)`) so the
  33 % arc starts at 12 o'clock; we apply `rotate(-90 50 50)` to the
  progress circle only so the centre text stays upright (identical
  pixels).
- **The hint line is stateful**: it vanishes from the a11y tree once
  the evening section's first dose is taken — mirrored in the build
  (hint only while evening is 0/N).
- **lucide-react-native v1.90**: the streak icon is `PillBottle` (old
  `mug-hot` was removed from lucide v1) — confirmed by matching the
  preview's SVG path data against `dist/esm/icons/pill-bottle.mjs`.
- **`expo export` catches nothing that `tsc` didn't here**, but it's the
  cheap full-bundle smoke test — run it before declaring pattern stages
  done.

## 4. Hand-offs

- **Real health/medication data:** wire via the exported `Data`
  contract (`doses`, `refills`) + `Actions` (`onBell/onSnooze/
  onTakenFromCard/onOrderNow/onOrderAll/onReorder/onMoreOptions`) when
  a data source exists. The sample "now" (1:30 PM) drives the "NEXT IN
  NH" countdown — replace with the real clock when wiring data.
- **Fitness pattern**: `fitness-today.tsx` is now unused (the user
  replaced it on the Health tab). Keep or remove at the user's
  discretion; its `fit_*` i18n keys are still in `translations.ts`.
- **Web service** untouched by design (mobile-only pattern stage).
- **Infra note (2026-12-14):** the AI host `ai2.tfl.su` went down
  (502 on every path) mid-stage, which broke food-estimate from the
  phone ("не удалось рассчитать значение"). Switched
  `apps/next/.env.local` to the live host `AI_BASE_URL=https://ai.tfl.su/v1`
  + `AI_MODEL=qwen3.8-27b` (same `AI_API_KEY` accepted; verified
  end-to-end). `docs/OPS.md` updated. If the old host/model comes
  back, the values are one-line reverts.
