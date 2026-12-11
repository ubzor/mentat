# Stage 0004 — Final Report

**Completed:** 2026-12-11

## 1. What was done

- Rebuilt the mobile Food tab as a faithful reconstruction of the gluestack
  "Nutrition log" pattern. The pattern is Pro-only via MCP, so it was
  reconstructed from a recorded live-preview recon (a11y tree + DOM geometry +
  computed styles — `task.md` Appendix A).
- **Key files:**
  - `apps/expo/src/components/patterns/nutrition-log.tsx` — the whole screen
    (~2,100 lines, single file per stage convention): header (date +
    Today/weekday + avatar), week strip (7 days with logged/empty/over status),
    summary card (136 px gradient SVG calorie ring r=62 stroke 12 +
    over-budget overlay + Goal/Eaten/Burned + 3 macro bars), 4 meal sections
    (per-food tinted tile + lucide icon, P/C/F sub-row, expand → Edit/Delete,
    empty-state hint + full-width add), water card (8 × 0.25 L glasses with
    spring-animated fill), insight card (per-day variants + CTA).
  - `apps/expo/src/components/ui/gluestack.tsx` — gluestack-ui v5 component
    module (GButton, GInput, GProgress, GRadio, GTabs, GAvatar, GToast,
    Overlay + `useGToast`) built from the installed v5 creators; structural
    styling only, palette passed at the call site (stage 2/3 convention).
  - `apps/expo/src/app/(tabs)/food.tsx` — now a one-line render of the
    pattern; all old food CRUD removed from that file only (Home's "today
    kcal" card untouched).
  - `apps/expo/src/app/_layout.tsx` — root wrapped in
    `GestureHandlerRootView` (RCGH v3 requirement; JS-only change, native
    module already autolinked).
  - `apps/expo/src/i18n/translations.ts` — ~60 new ru/en keys (meals, ring
    labels, hints, water, insight copy, sheet copy, unit words with
    one/few/many plural forms).
- **Decisions:**
  - gluestack-ui components first, RN + Reanimated fallback — the gradient
    ring, water glasses, and both bottom sheets are custom Reanimated (sheet
    shell on gluestack `Overlay`; gluestack's BottomSheet needs
    @gorhom/bottom-sheet, not installed — stage kept JS-only).
  - Kept the reference's olive-green brand (#9CC25A dark / #6A8D2F light,
    gradient #CACA70→#9CC25A) instead of the app blue — user decision.
  - Self-contained sample data (7 days, Appendix A verbatim) with the stage
    `Data`/`Actions` contract + `SAMPLE`; state is in-memory (resets on
    restart) — real persistence is a later stage. Entries store
    `{foodId, qty}`; every value is derived via `entryValues`
    (catalogue × portion multiplier), so kcal is canonical (salmon ×2 =
    1120, never the rounded-per-100 g 1116).
  - Barcode scan + profile buttons are deliberate stubs → RN Alert
    «Ментат / Скоро будет / OK». No photos (reference's Unsplash tiles
    replaced by the tinted-icon layer — user decision).

## 2. Verification

- **Static:** `tsc --noEmit` clean; `npx eslint .` 0 problems. (Note:
  `expo lint` now hard-fails on this box's Node 22.12.0 — CLI requires
  ≥22.13.0 — so lint runs via direct `npx eslint` with the same
  `eslint.config.js`.)
- **Device** (Galaxy A56, SM-A566B, Android 17, 1080×2340, 4 JS-only release
  APK builds): the agent model has no image input, so assertions went through
  mobile-mcp a11y trees (text + geometry) and raw PNG pixel sampling.
  - All sample values verified in a11y text: today remaining 960 (goal 2 100
    + burned 380 − eaten 1 520), macros 98/120 · 165/230 · 59/70, breakfast
    538 · 3 items, lunch 650, snacks 332, water 5/8 «1.25 из 2 L», insight
    «СВЕЖАЯ ПОДСКАЗКА» 82 % protein + yoghurt CTA; Sunday over-budget
    (Превышение 78, bars capped at 100 %, macros 140/120 · 246/230 · 92/70);
    Saturday empty (Остаток 2 100, all sections empty-state).
  - All interactions: day switching, water glass tap (fill + recalc), insight
    CTA (adds yoghurt, remaining + insight live-update), add sheet (header
    with remaining, search filter, Невдавние/Частые switch, quick-add →
    sheet closes + toast «Добавлено: …» + totals/ring/macros update), entry
    expand → edit sheet (per-100 g, serving radios unit⇄grams + stepper,
    meal radios, save → toast + entry moved) → delete (toast «Удалено: …»),
    barcode/profile stubs, sheet drag-to-close gesture (RCGH v3 pan, works in
    release).
  - **Six bugs found on device, fixed, re-verified in a later build:**
    raw i18n keys in add-sheet rows; doubled «ккал» in the per-100 g label;
    doubled grams caption («900 миски · 900 г»); non-canonical grams kcal
    preview (1116 vs 1120); cross-meal entry corruption on save (food present
    in two meals got edited in place + duplicated); row-expanded state shared
    between same-food rows in different meals (keyed by foodId → now
    `${meal}:${foodId}`).
  - **Palettes pixel-verified against Appendix A (raw reads + near-colour
    counts, not quantized histograms):**
    - Dark: page #090A08, card #141511, nested #23261F, track #2A2D25,
      brand #9CC25A, gradient #CACA70, protein #F07C96, carbs #F0BE45,
      fat #6CA6F6, text #F2F4EE, muted #969A8E, water #3CC4E0 — all present;
      macro bars sampled pixel-exact; gradient ring shows both #CACA70 and
      #9CC25A; water glasses exactly (60,196,224).
    - Light: page #F3F4F1, card #FFFFFF, nested/track #E6E9E2, strong
      #141710, muted #6B6F65, brand #6A8D2F, protein #DD5C7A, carbs #DDA41E,
      fat #4A8BE6, water #1EA9C6 — all present; water glasses exactly
      (30,169,198).
  - **Locales:** ru and en verified in a11y text — full live switch via the
    Settings language row; EN Food tab («Tuesday, December 1» / «Today»,
    «Goal 2,100 kcal» comma grouping, «Remaining … kcal», macro caps) and RU
    (all labels, «2 100» thin-space grouping, plural unit words
    «1 миска»/«2 миски»).
- **The «grayscale screen» episode (closed):** early pixel sampling reported
  the app as pure gray and triggered a device-side hunt (a11y colour
  adjustment, global/vendor settings, SurfaceFlinger colour transform) that
  found nothing. The user saw vivid colour on the physical device — correct.
  Root cause: the «zero chroma» conclusion came from a 16-level-quantized
  top-N histogram; on a dark, neutral-heavy UI the gray buckets dominate and
  small coloured elements (macro bars ≈0.1 % of pixels, ring ≈0.2 %) fall out
  of the top-N. Raw pixel reads of the same captures showed the exact
  Appendix A palette all along (page (9,10,8), macro colours, brand green).
  No device setting was ever changed or needed.

## 3. Gotchas worth remembering

- **RCGH 3.3.0 API break:** `useAnimatedGestureHandler` is gone — use
  `usePanGesture({onActivate,onUpdate,onFinalize})` worklets +
  `<GestureDetector gesture={…}>` (no `type` prop); `GestureDetector`
  requires a `GestureHandlerRootView` ancestor (DEV throws, release build
  silently dead). Reanimated 4.7.1: `SpringConfig` → `WithSpringConfig`.
- **gluestack-ui v5 (5.0.16):** `useRadio`/`InterfaceRadio` are not
  re-exported from `radio/creator` (deep import); a custom TabsList must
  attach the context `listRef`; Toast `show({render: (props) => <node>})`
  takes a render function, not a ReactNode.
- **Canonical kcal:** derive from the catalogue × portion multiplier, never
  from the rounded per-100 g value (salmon bowl ×2: 1120, not 1116).
- **Row identity in lists keyed by foodId** silently collides when the same
  food appears in two sections (shared expansion state) — key by
  `${section}:${foodId}`.
- **Pixel verification on dark/neutral UIs:** quantized top-N histograms are
  misleading (gray buckets dominate); use raw reads or near-colour counts.
- **expo CLI Node gate:** `expo lint` hard-fails on Node 22.12.0 (requires
  ≥22.13.0) → run `npx eslint .` directly on this box.
- **a11y-ref taps on small in-row buttons** (quick-add pill, Изменить/Удалить)
  are unreliable on this device → tap by explicit x,y.
- **i18n unit words** need one/few/many plural forms («1 миска» / «2 миски» /
  «5 миск»), and the `food_per100g` translations already contain «ккал»/
  «kcal» — don't prepend the unit again.

## 4. Hand-offs

- Sample data is in-memory — resets on app restart. Real persistence (food
  catalogue + per-day entries in the DB) is a later stage; the
  `Data`/`Actions` contract + `SAMPLE` is the seam for it.
- Barcode scan + profile buttons are stubs (Alert «Скоро будет»).
- Food tiles are per-food tint + lucide icon (no Unsplash photos — user
  decision; the reference swaps in 40 px photos).
- gluestack's BottomSheet remains unused (@gorhom/bottom-sheet not installed);
  sheets are custom Reanimated over `Overlay`.
- Build box Node is 22.12.0; `expo lint` is blocked until the Node upgrade
  (lint via direct eslint meanwhile).
