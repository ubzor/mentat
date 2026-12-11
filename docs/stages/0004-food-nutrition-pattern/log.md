# Stage 0004 — Execution Log

> Live log. Append while working: what was done, key decisions, gotchas.
> Keep it factual and reproducible: commands, file paths, versions, results.

## 2026-12-11

- Stage opened after stage 0003 (settings pattern + auth headers, done
  2026-12-11). Task doc drafted during planning
  (`/home/ubz/.opencode/plan/0004-food-nutrition-pattern/task.md`),
  confirmed by the user (keep the reference's olive-green brand; no Pro
  access), copied to the repo and registered in the `docs/README.md`
  index.
- Recon during planning (headless Chrome 146 via chrome-devtools MCP,
  `https://gluestack.io/preview/nutrition-log`, viewport 393×852):
  - **The pattern is Pro** — gluestack MCP (Hobby plan) `search_patterns`
    returns `nutrition-log: Nutrition log [Pro, needs a paid plan]`;
    `get_pattern` is not available. The screen is reconstructed from the
    live preview (a11y tree + DOM geometry + computed styles).
  - The preview is an RN-Web app filling the viewport; its theme follows
    `matchMedia("(prefers-color-scheme: dark)")`. Headless Chrome here
    reports dark by default; the light theme was forced with a
    `navigate_page` `initScript` overriding `window.matchMedia` to return
    `matches: false` for `prefers-color-scheme` (verified in-page:
    `media: false` after reload).
  - chrome-devtools MCP `emulate` is broken on Chrome 146
    (`Network.emulateNetworkConditionsByRule` deserialization error even
    with an explicit `networkConditions`) — use `resize_page` + `initScript`
    instead. The MCP `evaluate_script` `args` uids arrive as a single
    element, not an array — resolve elements by text/aria inside the page.
  - Reference structure (full detail in task.md appendix A):
    header (date row + "Today" + 42 px profile circle) → week strip
    (7 × 52×58 tabs: weekday abbrev + day number + status; selected tinted
    with brand alpha 0.11 light / 0.14 dark) → summary card 361×235 r24
    (ring 136×136: SVG circles r=62 stroke 12, track + gradient arc
    `#CACA70→#9CC25A` + over-budget overlay `rgba(255,142,79,0.3)`;
    Goal/Eaten/Burned column; 3 macro bars) → 4 meal sections (row 56 h:
    40×40 tile r12 tinted per-food + lucide 18 px icon; name; sub
    "1 slice · P 7.2 C 24 F 16" macro-tinted; kcal right; expandable →
    Edit/Delete pills 58 px; empty meal = hint + full-width 337 px add
    button) → water card (8 glasses 28×38, cyan fill) → insight card r22
    (eyebrow 12 px fw700 brand green + body + CTA pill).
  - Food tiles load **Unsplash photos** (40 px, `images.unsplash.com
    ?w=120`) over the tinted icon layer — the user decision is to keep
    only the icon layer (placeholder), no images/network.
  - Interaction states verified live: day switch (Sat = empty day:
    "2,100 kcal remaining of 2,100", Eaten 0, all meals "Usually around …",
    water keeps its per-day 0.75 L, text-only insight; Sun = over budget:
    "78 kcal over today's budget", Eaten 2,328, macros 140/120 · 246/230 ·
    92/70) → add sheet ("Add to Breakfast" + "960 kcal left today" +
    Close + "Search foods" + "Scan a barcode" + Recent/Frequent tabs +
    rows "name, qty · kcal" + "Quick add … to Breakfast"; quick add
    appends item, updates meal total/ring/macros, fires a role=status
    toast) → edit sheet ("Edit entry" + name + "225 kcal per 100 g" +
    current kcal + macro rows + SERVING radios slice*/g + Less[1]More
    "slice · 120 g" + MEAL radios Breakfast*/Lunch/Dinner/Snacks +
    "Save changes, 270 kcal") → profile button is a **no-op** in the
    reference.
  - Palettes (computed styles) recorded in task.md appendix A: dark
    page #090A08 / card #141511 / nested #23261F / track #2A2D25 /
    strong #F2F4EE / muted #969A8E / brand #9CC25A (gradient
    #CACA70→#9CC25A) / protein #F07C96 / carbs #F0BE45 / fat #6CA6F6 /
    water #3CC4E0 / danger #FF6369; light page #F3F4F1 / card #FFFFFF /
    nested #E6E9E2 / strong #141710 / muted #6B6F65 / brand #6A8D2F /
    protein #DD5C7A / carbs #DDA41E / fat #4A8BE6 / water #1EA9C6 /
    danger #E5484D.

### Implementation (component module + pattern)

- `src/components/ui/gluestack.tsx` built from the installed v5 creators
  (`@gluestack-ui/core/<name>/creator` + `@gluestack-ui/utils/nativewind-utils`
  `tva`/`withStyleContext`/`useStyleContext` + className via NativeWind),
  following the official starter-kit component shape:
  GPressable, GButton(+Text), GInput(+Field/+Slot), GProgress(+FilledTrack),
  GRadio(+Group/Indicator/Label), GTabs(+List/Trigger/TriggerText/
  Indicator + sliding indicator), GAvatar(+FallbackText), GToast(+Title/
  Description), `useGToast`, `ToastProvider` re-export, `Overlay` re-export.
  Structural styling only (no brand colours) — screens pass the palette at
  the call site, same convention as the stage-2/3 patterns.
- **Core API gotchas found by reading the installed package**
  (`@gluestack-ui/core` 5.0.16, lib/esm):
  - `useRadio` / `InterfaceRadio` are NOT re-exported from
    `radio/creator` — deep import
    `@gluestack-ui/core/lib/esm/radio/creator/{RadioProvider,types}` (no
    `exports` map in the package, subpaths resolve).
  - **Tabs**: the installed core's `TabsList` attaches only an *internal*
    ref (web keyboard nav); the trigger measures against the **context**
    `listRef` (root Tabs), which nothing else assigns. So a custom list
    must attach `context.listRef.current` — `GTabsList` does (plain View;
    the reference's Recent/Frequent control never scrolls → no FlatList).
  - **Toast**: `useToast().show({ render: (props) => <node>, duration,
    placement })` — takes *props with a render function*, not a ReactNode.
    The root `ToastProvider` (already mounted in `_layout.tsx`) renders
    toasts via its own Overlay + RN-Animated enter/exit.
  - RadioGroup is controlled via react-stately (`value` + `onChange`);
    Progress `FilledTrack` merges caller `style` under its width%;
    Button/Pressable extend RN pressable props (onPress/style/
    accessibilityLabel pass through).
- `src/components/patterns/nutrition-log.tsx` — full screen: header (date +
  Today/weekday + avatar circle), week strip (7 days, status dots),
  summary card (136 px gradient SVG ring r=62 stroke 12 + over-budget
  overlay + Goal/Eaten/Burned + 3 macro Progress bars), 4 meal sections
  (tinted tile + lucide icon placeholder, P/C/F row, expand → Edit/Delete,
  empty-state hint + full-width add), water card (8 × 0.25 L glasses,
  animated cyan fill), insight card (per-day variants + CTA). Two sheets:
  add-food (header + search + scan stub + GTabs Recent/Frequent + rows with
  quick-add) and edit-entry (per-100 g, macro stats, SERVING radios
  slice⇄g + stepper, MEAL radios, Save). Sample data = appendix A verbatim
  (7 days, today Tue Dec 1: 1,520/2,480; Sat empty; Sun over by 78).
  `Data`/`Actions` contract + `SAMPLE` (settings convention);
  `NutritionLogPattern` is the default export.
- **Reanimated 4.7.1 / RCGH 3.3.0 API break**: `useAnimatedGestureHandler`
  is gone from `react-native-reanimated` (verified: symbol absent from the
  entire node_modules tree) and `SpringConfig` is now `WithSpringConfig`.
  Sheet drag-close uses the RCGH v3 API: `usePanGesture({ onActivate,
  onUpdate, onFinalize })` (worklet callbacks, `e.translationY`) +
  `<GestureDetector gesture={…}>` (no `type` prop in v3) + `runOnJS` to
  close from the gesture. Sheet shell = gluestack `Overlay` + custom
  Reanimated spring/backdrop (gluestack's BottomSheet build needs
  @gorhom/bottom-sheet, native, not installed — stage keeps JS-only).
- i18n: ~60 new ru/en keys in `src/i18n/translations.ts` (meals, ring
  labels, hints, water, insight texts, sheet copy, unit words with
  one/few/many plural forms). "Ripe insight" ru = «Свежая подсказка».
- `src/app/(tabs)/food.tsx` replaced with a one-line render of the pattern;
  all old CRUD (local `food` table writes, add/edit forms) removed from that
  file only. Home tab's "today kcal" card untouched.
- Verification so far: `tsc --noEmit` clean; `expo lint` 0 problems
  (fixed: conditional hook in GTabsList, set-state-in-effect ×3 → render-time
  "adjust state on prop change" idiom, ref-during-render ×4 → state-based
  last-value in the sheets + effect-synced close ref).

### Device pass 1 (build #1, before the fixes)

- JS-only release APK (arm64, 44.5 MB, incremental 1m35s) installed on the
  Galaxy A56 (SM-A566B, Android 17, 1080×2340, RU, system theme = dark).
- The agent model has no image input → assertions via the mobile-mcp a11y
  trees (text + geometry) and raw PNG pixel sampling. Verified:
  - Screen layout + all sample values (today: remaining 960 net of burned
    380; macros 98/120 · 165/230 · 59/70; breakfast 538 · 3 items, lunch 650,
    snacks 332; water 5/8 "1.25 из 2 L"; insight «СВЕЖАЯ ПОДСКАЗКА» 82 %
    protein + Greek-yoghurt CTA).
  - Water glass tap (fill + recalc), insight CTA (adds yoghurt, remaining
    960 → 814, insight live-updates to 94 %), add sheet (header with
    remaining, search filter, Невдавние/Частые switch, quick-add → sheet
    closes + toast «Добавлено: …»), entry expand → Изменить/Удалить,
    edit sheet (per-100 g, serving radios, stepper, meal radios, save →
    toast + entry moved), delete (toast «Удалено: …»), Sunday over-budget
    (Превышение 78, bars capped 100 %, macros 140/120 · 246/230 · 92/70),
    Saturday empty (Остаток 2 100, all sections empty-state), barcode +
    profile stubs (RN Alert «Ментат / Скоро будет / OK»).
  - **Sheet drag-to-close works in the release build** (RCGH v3 pan —
    confirms the `GestureHandlerRootView` wrap in `_layout.tsx` is enough
    on device).
- **Five bugs found on device, fixed in the pattern file:**
  1. Add-sheet rows rendered raw i18n keys («1 food_slice») → `useUnitWord()`
     added to `AddFoodSheet`; rows now use `unitWord(food.qty, food.unit)`.
  2. «124 ккал ккал на 100 г» → dropped the extra `t("kcal")`; the
     `food_per100g` translations already contain «ккал»/«kcal».
  3. Grams-mode caption «900 миски · 900 г» → conditional: unit mode
     `${qty} ${word} · ${grams} г`, grams mode `${grams} г`.
  4. Grams-mode kcal preview used the rounded per-100 g (salmon ×2 → 1116,
     not the canonical 1120) → `Math.round((gramsTotal / food.grams) * food.kcal)`.
  5. `updateEntry` iterated ALL meals for a foodId → a food present in two
     meals got corrupted (original edited in place + duplicate appended to
     the other meal). Now `updateEntry(sourceMeal, foodId, patch)` scoped to
     the source meal; `EditEntrySheet onSave(sourceMeal, foodId, qty, meal)`
     with the sheet passing `lastTarget?.meal ?? meal`.

### The «grayscale screen» false alarm (resolved)

- Every capture (mobile-mcp screenshots AND raw `adb exec-out screencap -p`)
  appeared pure grayscale; native launcher/Settings/camera view too. A long
  device-side hunt (a11y colour adjustment, global/vendor settings,
  SurfaceFlinger colour transform, night display) found **nothing** — all
  `color_adjustment*` settings null, no vendor colour settings, no SF colour
  transform, one device attached.
- The user saw vivid colour on the physical screen — correct. The real cause:
  the «zero chroma» conclusion came from a **16-level-quantized top-N
  histogram** (`png-sample.js dist:`). On a dark, neutral-heavy UI the gray
  buckets dominate, so small coloured elements (macro bars ≈0.1 % of pixels,
  ring ≈0.2 %) fell out of the top-N; the «pure black #000000» background was
  #090A08 quantized to 16-steps, «gray #F0F0F0» text was warm white #F2F4EE
  quantized.
- Disproof (raw, unquantized reads, PIL): page bg exactly (9,10,8); brand
  green / macro colours present with chroma values matching the palette
  (carbs #F0BE45 → chroma 171, brand #9CC25A → chroma 104); launcher capture
  94 % coloured pixels; user-confirmed colour on the physical display.
- Lesson: for dark/neutral UIs verify palettes with raw pixel reads or
  near-colour counts, never quantized top-N histograms. No device change was
  ever made or needed.

### Device pass 2 (build #2, after the 5 fixes)

- `tsc --noEmit` clean before rebuild; `npx eslint` (direct — see Node gate
  below) 0 problems.
- **expo CLI Node gate (new):** `expo lint` hard-fails on Node 22.12.0
  («required: >=22.13.0») → lint via `npx eslint .` with the same
  `eslint.config.js`; 0 problems.
- Fresh state (in-memory reset), RU/dark: all values re-matched Appendix A
  (Остаток 960, 2 100 / 1 520 / 380, 98/120 · 165/230 · 59/70, 538/650/332,
  water 1.25/2 L).
- Fix 1: add-sheet rows show translated unit words («1 кусок», «2 штуки»,
  «1 стакан», «1 миска», «1 штука», «1 батончик») — no raw keys.
- Fix 5 part 1: quick-add salmon bowl to Breakfast → toast «Добавлено:
  Grilled salmon bowl», remaining 960 → 400, eaten 2080, macros 148/120 ·
  219/230 · 77/70, breakfast «4 позиции / 1 098 ккал», lunch untouched 650.
- Fix 2: edit sheet «124 ккал на 100 г» — no duplication.
- Fix 4: qty 1 → 2 bowls in the edit sheet → preview «1120 ккал» (canonical;
  old build showed 1116), save button «Сохранить изменения, 1120 ккал»,
  plural «миски».
- Fix 3: serving → grams → stepper 900, caption «900 г» (no «миски»),
  preview stays 1120, source meal «Обед» retained.
- Fix 5 part 2: save → toast «Изменения сохранены»; lunch «2 позиции /
  1 210 ккал» with «2 миски, 1120 ккал»; **breakfast unchanged «4 позиции /
  1 098 ккал» with the salmon entry intact** — no cross-meal corruption.
  Ring flips to «Превышение» (2640 > 2480, over by 160).
- **New bug #6 found by this test:** row expanded state was keyed by foodId
  alone → with the same food in two meals, one tap expanded BOTH rows (both
  salmon rows showed Изменить/Удалить). Fixed: key = `` `${meal}:${foodId}` ``
  in both places — the row's `onToggle` call and the `expandedId ===`
  comparison inside `MealSection` (which knows its own `meal`). First rebuild
  only had the comparison half (tap expanded nothing — the device test
  caught it); both halves ship in build #4.
- Water glasses pixel-verified (scrolled to the water card): 5 full glasses
  exactly #3CC4E0 (60,196,224), empty glasses show card #141511 (animated
  fill parked below the clip); a11y labels «стакан 1..5, full» / «стакан
  6..8, empty»; «1.25 из 2 L», «3 стакана осталось».
- **Dark palette pixel-verified against Appendix A** (near-colour counts,
  raw reads, `final-dark.png` / `water-dark.png`): page #090A08, card
  #141511, nested #23261F, track #2A2D25, brand #9CC25A, gradient #CACA70,
  protein #F07C96, carbs #F0BE45, fat #6CA6F6, text #F2F4EE, muted #969A8E,
  water #3CC4E0 — all present in sane proportions; danger #FF6369 only 35
  samples (today is not over budget — expected).
- EN locale pass (build #2): Settings language row toggles live — whole UI
  re-renders in English («Tuesday, December 1» / «Today», «Remaining 254
  kcal» = 2480 − 2226 in the then test state, «Goal 2,100 kcal» comma
  grouping, weekday abbrevs, macro caps). Switched back to Russian.

### Device pass 3 (build #4, bug #6 complete) + final checks

- Build #4 (both halves of the expansion fix) built in 1m38s, installed
  23:55 (44.5 MB).
- Bug #6 re-verified on device (salmon in both Breakfast and Lunch after a
  quick-add):
  - tap LUNCH row → lunch row expands (name wraps 664×54 → 279×101,
    Изменить/Удалить pills in the lunch zone, y≈1702); breakfast row
    untouched (no pills).
  - tap BREAKFAST row → breakfast row expands (pills y≈1362) and the lunch
    row collapses (single-expanded-row semantics preserved).
  - regression: Avocado toast (single-meal food) still expands normally.
- Light-theme palette pixel-verified against Appendix A
  (`final-light.png`, `water-light.png`): page #F3F4F1 (raw (243,244,241)),
  card #FFFFFF (raw (255,255,255)), nested/track #E6E9E2, strong #141710,
  muted #6B6F65, brand #6A8D2F, protein #DD5C7A, carbs #DDA41E, fat
  #4A8BE6, water #1EA9C6 (full glass exactly (30,169,198)) — all present.
- Final static checks: `npx tsc --noEmit` clean; `npx eslint .` exit 0, no
  output (0 problems).
- Device left as found: theme Тёмная, language Russian.

### Close

- All acceptance criteria met: gluestack-first component usage, reference
  fidelity (layout/geometry per Appendix A in a11y, both palettes in
  pixels), both themes, both locales, self-contained sample data, old CRUD
  removed, JS-only APK (no new native deps), device-verified, tsc + lint
  clean. Six device-found bugs fixed and re-verified. Stage done.
