# Stage 0004: Food page → gluestack "Nutrition log" pattern (mobile)

**Status:** in progress
**Started:** 2026-12-11

## 1. Goal

Rebuild the mobile **Food** tab (`src/app/(tabs)/food.tsx`) as a faithful
native reconstruction of the gluestack **"Nutrition log"** reference screen
(https://gluestack.io/preview/nutrition-log): week strip + calorie ring +
Goal/Eaten/Burned stats + macro bars + four meal sections + water tracker +
"Ripe insight" card, with the reference's two bottom sheets (add-food,
edit-entry) and its motion. All current page functionality (local CRUD) is
removed for now — it will be reworked against this surface in a later stage.
The screen works in **both themes** and both languages, on self-contained
sample data. Food photos are not used — each food keeps a coloured
placeholder tile with an icon instead.

## 2. Scope

- In:
  - **Reference source.** The pattern is a **Pro** screen — the gluestack MCP
    (Hobby plan) cannot fetch its code (`search_patterns` → `nutrition-log`,
    `Pro, needs a paid plan`). The screen is therefore **reconstructed** from
    the live preview: accessibility tree, DOM geometry, light/dark palettes
    and all interaction states were recorded during planning (see
    appendix A — kept in `log.md` at execution start). If the user supplies
    the actual Pro code (decision 6), it becomes the primary source and the
    appendix becomes a cross-check.
  - **gluestack-ui v5 components first** (user instruction: "gluestack —
    first priority"). The app already has `@gluestack-ui/core` 5.0.16 +
    `@gluestack-ui/utils` installed and `GluestackUIProvider` (Overlay +
    Toast) mounted at the root (`src/app/_layout.tsx`). v5 ships *creators*
    (`@gluestack-ui/core/<name>/creator`, the same import style the existing
    provider uses) that wrap styled primitives with a11y/press behaviour.
    New module `src/components/ui/gluestack.tsx` builds the needed set once
    (bases via `tva`/`tc` from `@gluestack-ui/utils`, styled with NativeWind
    classNames), wrapped by the creators:
    - `Pressable` → day tabs, food rows, water glasses, list rows
    - `Button` (+Text/Icon) → "Add" pills, insight CTA, sheet buttons,
      stepper Less/More
    - `Input` (+Slot/Icon) → "Search foods" in the add sheet
    - `BottomSheet` (+Backdrop/Content/Handle/Header/CloseTrigger/Body) →
      the add-food and edit-entry sheets (verify exact sub-components in the
      v5 docs at execution time)
    - `Radio` (+Group/Indicator/Label) → serving unit (slice/g) and meal
      picker in the edit sheet
    - `Progress` (+FilledTrack) → the three macro bars
    - `Tabs` (prebuilt export in `@gluestack-ui/core/tabs`) → Recent/Frequent
    - `Icon` + `lucide-react-native` → all icons (already installed)
    - `Avatar` → the profile circle (letter fallback; no photo)
    - `Toast` (`createToastHook`; provider already mounted) → add/save/delete
      feedback
    - `Divider` (if needed)
    Custom pieces where gluestack cannot express the reference (plain RN +
    Reanimated 4, which is the stated fallback):
    - **Calorie ring**: 136 px SVG, r=62, stroke 12 — track + gradient arc
      (`#CACA70 → #9CC25A`) + over-budget state; animated sweep on mount and
      on day change. (gluestack Progress has no gradient ring.)
    - **Water glasses**: 8 custom pressable glasses with animated cyan fill.
  - **Pattern file** `src/components/patterns/nutrition-log.tsx` (single
    file, same convention as the stage-2/3 patterns; expected larger — the
    screen + 2 sheets):
    - `usePalette()` keyed on `useAppScheme()` (same as `settings.tsx`):
      hardcoded light/dark values of the **reference's own palette**
      (appendix A) — the screen themes itself and works in both app themes.
    - All copy through `useLocale().t()`; new keys in both expo dictionaries.
    - Self-contained on **SAMPLE data** with a `Data`/`Actions` contract
      (settings-pattern convention) so a later stage can pass real data:
      7 days (Wed Nov 25 → Tue Dec 1, "today" = Tue Dec 1), per-day meals
      (Breakfast/Lunch/Dinner/Snacks) with items (name, quantity, unit,
      kcal, P/C/F, per-100g values, colour + lucide icon), per-day water
      (litres, 8 × 0.25 L glasses), goals (2,100 kcal; 120/230/70 g),
      per-day status (logged / nothing logged / over budget) and the daily
      insight (incl. the "Nothing logged…" empty variant).
    - Local state makes the whole template interactive on the sample:
      day switch (animated), expand row → Edit/Delete, delete removes the
      item + toast, add sheet (search filters, Recent/Frequent tabs,
      Quick add appends to the meal → ring/macros/totals update + toast),
      edit sheet (serving stepper slice⇄g, meal move, Save applies + toast),
      water glass tap (fill/reset, "N more glasses to go" + litres update),
      insight CTA "Add Greek yoghurt" (adds to Snacks + toast).
    - **No photos, no network**: the reference loads Unsplash images inside
      each food tile — replaced by the coloured tile + icon (the tile the
      reference already renders as the image fallback layer).
    - Motion (Reanimated 4, installed 4.7.1): ring sweep + macro bar fill +
      count-up numbers on mount/day change, day-switch fade/slide, sheet
      spring (BottomSheet's), water fill, item add/remove, toast.
  - **Route** `src/app/(tabs)/food.tsx`: body replaced by
    `<NutritionLogPattern />` (sample data). All `listFood/createFood/
    updateFood/deleteFood` usage and the old add/edit forms are deleted from
    this screen. Route file, tab options and `(tabs)/_layout.tsx` untouched.
  - **i18n**: new keys in `apps/expo/src/i18n/translations.ts` (ru + en):
    day names (short + long), "Today", "Remaining", Goal/Eaten/Burned,
    Protein/Carbs/Fat (reuse existing), "Nothing logged yet" meal hints,
    "Usually around …", "items" counter, "Add food to …", "Quick add …",
    "Search foods", "Scan a barcode", Recent/Frequent, "Edit entry",
    "kcal per 100 g", "SERVING"/"MEAL", slice/g units, "Save changes",
    "more glasses to go", "Ripe insight" (ru: «Свежая подсказка» — copy
    decision, user may adjust), "Add Greek yoghurt", toast texts,
    "left today".
  - **Docs**: stage folder `docs/stages/0004-food-nutrition-pattern/`
    (task/log/summary from `_template`), `log.md` opened with the planning
    recon (appendix A), index registered in `docs/README.md` as
    `in progress`.

- Out (explicitly NOT doing in this stage):
  - Any backend / API / DB change. The local `food` table, its data and the
    **Home tab's** "today kcal" card (which reads `listFood`) stay as-is —
    they are simply no longer written to by the Food page.
  - Rewiring real app data (DB/AI parsing) into the pattern — the
    `Data`/`Actions` contract is the hand-off for the next stage.
  - The **web** client — the pattern is mobile-only (stage-2/3 convention).
  - **Barcode scanning** — the button stays rendered but is a stub
    ("coming soon" alert, stage-3 convention): `expo-barcode-scanner`/
    camera modules are not installed and adding one forces a full native
    rebuild.
  - **Profile button** behaviour — visual only, stubbed (the reference's
    profile button is a no-op too).
  - Changes to other tabs, auth screens, theming infrastructure.

## 3. Plan

1. Create the stage docs in the repo from `docs/stages/_template/`
   (`0004-food-nutrition-pattern/{task,log,summary}.md`; log opened with
   the appendix-A recon), register in the `docs/README.md` index as
   `in progress`.
2. Build `src/components/ui/gluestack.tsx`: the component set from 2
   (verify each component's exact API/sub-components in the v5 docs —
   `https://gluestack.io/ui/docs/components/<name>/` — before wiring it;
   follow the installed package's own types as ground truth).
3. Write `src/components/patterns/nutrition-log.tsx`:
   palette → layout (header, week strip, summary card, meal sections,
   water card, insight card) → add sheet → edit sheet → sample data →
   Reanimated motion → `Data`/`Actions` contract.
4. i18n keys (ru + en).
5. Replace `src/app/(tabs)/food.tsx` with the pattern render; delete the old
   CRUD code and now-unused imports from that file only.
6. Verification (see 4): `tsc --noEmit`, `expo lint`, JS-only release APK
   (arm64, per OPS.md), device pass on the Galaxy A56 via mobile-mcp —
   light + dark, ru + en, all interactions; palette cross-check by pixel
   sampling against appendix A (png-sample.js).
7. `summary.md` + index status → `done`.

## 4. Acceptance criteria

- [ ] Mobile: the Food tab renders the reconstructed Nutrition log screen,
      in light and dark, ru and en (every string localized).
- [ ] Summary card: ring = "N kcal remaining of M" (960 of 2,480 on the
      sample today) with gradient arc and count-up; Goal 2,100 / Eaten 1,520
      / Burned 380; three macro bars in the reference colours
      (protein pink, carbs amber, fat blue) with "98 / 120 g" style values.
- [ ] Week strip: 7 days with status (logged / nothing logged / over
      budget); selecting a day switches meals/water/insight with motion.
      Sample Saturday = all-empty day ("Usually around …" hints, 0 kcal,
      empty ring, empty-state insight); sample Sunday = over budget (ring
      "78 kcal over today's budget", all macro bars over goal).
- [ ] Meals: rows show placeholder tile (colour + icon, **no images**),
      name, "1 slice · P 7.2 C 24 F 16" (macro-tinted numbers) and kcal;
      row expands to Edit/Delete; delete removes the row and updates
      meal total + ring + macros + toast; empty meals show the hint text
      and a full-width "Add food to …" button.
- [ ] Add sheet: per-meal header "Add to Breakfast" + "960 kcal left today",
      Close, search filters the list, "Scan a barcode" = stub alert,
      Recent/Frequent tabs switch, Quick add appends to the meal
      (state + totals + toast), sheet springs in/out.
- [ ] Edit sheet: name, "225 kcal per 100 g", current kcal, macro rows,
      SERVING radios (slice/g) + Less/More stepper ("1 slice · 120 g"),
      MEAL radios (move between meals), "Save changes, 270 kcal" applies
      (kcal/macros/meal update + toast).
- [ ] Water: 8 glasses (0.25 L each), full glasses filled cyan with
      animation, tap toggles (sets litres to that glass), "3 more glasses
      to go" + "1.25 of 2 L" update live.
- [ ] Insight: per-day text; CTA "Add Greek yoghurt (146 kcal)" adds to
      Snacks + toast; empty days show the text-only insight.
- [ ] Old food CRUD fully removed from the Food screen; Home tab's
      "today kcal" card still works (reads local DB, unchanged).
- [ ] `tsc --noEmit` clean in apps/expo; `expo lint` 0 problems.
- [ ] JS-only release APK (arm64, ~1–3 min rebuild — no new native deps)
      installs on the Galaxy A56; device pass (mobile-mcp + user
      confirmation): both themes, both locales, every interaction above,
      sampled colours match appendix A within a few RGB units.

## 5. Decisions

1. **Brand palette: keep the reference's green**, not the app's blue
   (default). The reference is olive/green (#9CC25A dark / #6A8D2F light,
   gradient #CACA70→#9CC25A) with macro pink/amber/blue, water cyan,
   danger red. User asked for "as close to the reference as possible", and
   a green Food tab differentiates from the blue primary used elsewhere in
   the app. Alternative considered: rebrand to app accent/tokens —
   rejected (deviates from reference; easy to flip later since all colours
   live in `usePalette()`).
2. **gluestack-ui components first** (user instruction): BottomSheet,
   Progress, Input, Radio, Tabs, Button, Pressable, Icon, Avatar, Toast
   from the installed v5 creators; plain RN + Reanimated only where
   gluestack cannot express the reference (gradient ring, water glasses,
   custom motion).
3. **Sample data only, zero DB wiring this stage** (user: the current
   functionality is removed and will be reworked). Pattern ships a
   `Data`/`Actions` contract + SAMPLE (settings-pattern convention) so the
   next stage plugs in real data without touching the UI.
4. **Barcode scan = stub** (visible row, "coming soon" alert): no camera
   module installed; adding one is a native-rebuild decision for a later
   stage.
5. **Profile = stub** (visual circle with letter fallback; the reference
   itself does nothing on tap).
6. **Pro code**: if the user has access to the actual pattern code
   (gluestack.io/patterns/nutrition-log), paste/drop it anywhere readable
   — it becomes the primary reference and fidelity goes from "reconstructed
   from the live preview" to "adapted original". Default (no code):
   reconstruction from the recorded preview data (appendix A).

## Appendix A — recorded reference data (from the live preview, planning recon)

> Copied into `log.md` at execution start. Source:
> https://gluestack.io/preview/nutrition-log (RN-Web preview), viewport
> 393×852; a11y tree + DOM geometry + computed styles.

**Screen order** (16 px gutters, cards radius 22–24 px, hairline border
`rgba(255,255,255,0.05)` dark / equivalent light):

1. Header: date row "Tuesday, December 1" (muted) + heading "Today" /
   weekday name (fs 29, fw 800) + profile circle 42×42 (right).
2. Week strip: 7 tabs 52×58 (weekday abbrev + day number + status);
   selected tab tinted with brand alpha (0.11 light / 0.14 dark).
3. Summary card (~361×235): ring 136×136 left (SVG circle r=62, stroke 12,
   track + gradient arc + over-budget overlay; centre "Remaining / 960 /
   kcal"); right column Goal/Eaten/Burned (muted label + bold number +
   unit); bottom: 3 macro bars (~100×47 each: coloured bar + label +
   "98 / 120 g").
4. Meal sections ×4 (Breakfast/Lunch/Dinner/Snacks): heading (fs 16.5,
   fw 700) + meta "7:40 AM · 3 items" or "Usually around 7:30 PM" + meal
   kcal total (right) + "Add" pill (32 h, radius 16, brand tint); item
   rows 56 h: 40×40 tile (radius 12, per-food colour @0.15–0.2 + lucide
   icon 18 px; the reference swaps in a 40 px Unsplash photo — we keep the
   tile as the placeholder) + name + sub "1 slice · P 7.2 C 24 F 16"
   (P/C/F in macro colours) + kcal right; row expandable → Edit + Delete
   pills (58 px) appear. Empty meal: "Nothing logged yet" + hint line +
   full-width "Add food to …" button (337 px).
5. Water card: heading + "3 more glasses to go" + "1.25 of 2 L" + 8 glasses
   28×38 (fill = cyan, animated translateY).
6. Insight card (radius 22): eyebrow "Ripe insight" (12 px fw 700, brand
   green, uppercase) + body + CTA pill "Add Greek yoghurt" (+kcal).

**States verified in the preview:**
- Day with no logs (Sat Nov 28): ring empty "2,100 kcal remaining of
  2,100", Eaten/Burned 0, macros 0/…, every meal in the empty variant,
  water keeps its own per-day value (0.75 L), insight = text only:
  "Nothing logged for Saturday yet. Insights show up as you add meals."
- Over budget (Sun Nov 29): ring "78 kcal over today's budget", Eaten
  2,328, macros over goal (140/120, 246/230, 92/70).
- Add sheet: "Add to Breakfast" + "960 kcal left today" + Close + search
  "Search foods" + "Scan a barcode" + tabs Recent/Frequent + rows
  "Flat white, 1 cup · 120 kcal" + per-row "Quick add … to Breakfast";
  quick add appends the item, updates meal total/ring/macros, fires a
  toast (role=status live region), sheet closes.
- Edit sheet: "Edit entry" + Close + "Avocado toast" + "225 kcal per 100 g"
  + "270 kcal" + Protein 7.2 g / Carbs 24 g / Fat 16 g + SERVING (radios
  slice* / g, Less [1] More, "slice · 120 g") + MEAL (radios Breakfast* /
  Lunch / Dinner / Snacks) + "Save changes, 270 kcal".
- Profile button: no-op in the reference.
- Food catalogue (sample): Avocado toast 270, Boiled eggs 148, Flat white
  120, Grilled salmon bowl 560, Apple 90, Peanut protein bar 222, Banana
  110, Quinoa power bowl 513, Baked salmon 309, Brown rice 218, Roasted
  almonds 174, Fruit salad 75, Buttermilk pancakes 511, Whole milk 149,
  Greek yoghurt 146.

**Palette (computed styles, both themes):**

| Role | Dark | Light |
|---|---|---|
| Page bg | #090A08 | #F3F4F1 |
| Card | #141511 | #FFFFFF |
| Card nested surface | #23261F | #E6E9E2 |
| Ring track | #2A2D25 | (≈ #E6E9E2) |
| Text strong | #F2F4EE | #141710 |
| Text muted | #969A8E | #6B6F65 |
| Brand (accent) | #9CC25A | #6A8D2F |
| Brand gradient | #CACA70 → #9CC25A | (same family) |
| Brand tint | rgba(156,194,90,.14) | rgba(106,141,47,.11) |
| Dark olive (icons/secondary) | #6A8D2F | #557126 |
| Protein | #F07C96 | #DD5C7A |
| Carbs | #F0BE45 | #DDA41E |
| Fat | #6CA6F6 | #4A8BE6 |
| Water | #3CC4E0 | #1EA9C6 |
| Danger / over budget | #FF6369 | #E5484D |
| Over-budget ring overlay | rgba(255,142,79,.3) | (analog) |
| Food tile tints | per-food hex @ .2 | per-food hex @ .15 |

Per-food tile colours (hex): #7FA43A, #D99A33, #A9744B, #E2774F, #D6453D,
#C68A3E, #CFA620, #3CC4E0, #6E9BD6 (+ more for the full catalogue —
sampled per item at execution time if needed).

**Sample day data (today = Tue Dec 1):** Goal 2,100 kcal; Eaten 1,520;
Burned 380; protein 98/120, carbs 165/230, fat 59/70. Breakfast 7:40 AM
(538): Avocado toast 1 slice 270 (P7.2 C24 F16), Boiled eggs 2 pcs 148
(P13 C0.7 F9.5), Flat white 1 cup 120 (P6.4 C9.4 F6.6). Lunch 12:55 PM
(650): Grilled salmon bowl 1 bowl 560 (P50 C54 F18), Apple 1 pc 90
(P0.5 C25 F0.4). Dinner: empty ("Usually around 7:30 PM"). Snacks 4:10 PM
(332): Peanut protein bar 1 bar 222 (P20 C23 F7.2), Banana 1 pc 110
(P1.4 C29 F0.4). Water 1.25 / 2 L. Insight: "Protein is 82% of goal. A
yoghurt would close the gap." → Add Greek yoghurt.
