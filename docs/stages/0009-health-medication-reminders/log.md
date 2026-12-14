# Stage 0009 — Execution Log

> Live log. Append while working: what was done, key decisions, gotchas.
> Keep it factual and reproducible: commands, file paths, versions, results.

## 2026-12-14

- RE of the live preview (RN-Web, 390×844, pageId 8) via chrome-devtools
  MCP, same method as stages 0004/0005/0007 (gluestack MCP `get_pattern`
  refuses Pro screens on this Hobby account). Captures in
  `/tmp/opencode/medrem/`:
  - `snap-dark.txt` — full a11y tree (entire screen structure + all copy).
  - `dom-dark.json` — 403-node DOM dump (geometry + computed styles),
    captured mid-entrance-animation (see gotchas below).
  - `dom-dark-settled.json` — re-dump after a fresh reload + 6 s settle
    wait; this is the ground truth for dark theme.
  - `dom-light.json` — same dump for `?theme=light` (513 nodes).
  - `svgs-dark.json` — all 51 SVG markups (lucide icons + 4 custom med
    shapes + progress ring).
  - `dark.png`, `dark2.png`, `light.png`, `menu.png` — viewport
    screenshots (390×844; RN-Web scroll container clips fullPage shots).
  - `snap-after-taken.txt` — state after tapping "Mark Atorvastatin as
    taken" (a11y diff proves the screen is fully stateful: ring 33→50,
    "2 of 6"→"3 of 6", next-dose card advances to Omega 3 / "6H").
  - `snap-menu.txt` — "More options" dots probe.
- The preview's JS bundles are useless for RE again (entry/common are
  tiny; screen code lives in lazy Metro chunks) — same finding as
  stage 0007, confirmed without re-downloading the chunks.
- Gotchas hit this stage:
  - **Entrance-animation trap**: the first dark DOM dump recorded the
    taken-dose circle as bg `#15171D`, but the screenshot pixels are
    emerald `#10B981`. `elementFromPoint(343,783)` on a settled page
    reveals two stacked 30×30 circles: base `#15171D` + emerald overlay
    (the overlay fades in on mount). All dark values in the appendix are
    from the settled dump.
  - The hero card has a **dual-gradient layer trick**: an absolute dark
    emerald gradient layer + a relative light emerald gradient layer
    (`#1EBD89→#0E9D6E`) at the same rect. The light layer is fully
    covered by the dark one in BOTH themes (verified by pixels) — the
    rendered hero is always dark green. We reconstruct only the visible
    result.
  - RN-Web `scrollTo` on the preview's scroll container does not stick
    reliably between `evaluate_script` calls; viewport-only screenshots
    mean below-the-fold content must be read from the DOM dump, not
    pixels.
  - `lucide-react-native` is **v1.90** in this repo (breaking major
    vs. v0.x): icons live in per-file `dist/types/icons/*.d.ts`. The
    streak icon (old lucide `mug-hot`) was **removed** in v1 — inline
    its three paths as a small Svg component instead.
- Model cannot read screenshots visually; visual truth = a11y + DOM +
  computed styles + PIL pixel probes of the PNGs (used to resolve the
  emerald-circle and hero-gradient questions above).
- Full-geometry pass over `dom-dark-settled.json` (every node's
  rect + full style object) + live computed-style probes on the light
  page settled the last open questions and corrected a few earlier
  notes (all reflected in the `task.md` appendix):
  - **Streak icon is lucide `pill-bottle`** (paths
    `M18 11h-4a1…` / `M6 7v13a2…` + cap rect), NOT mug-hot/coffee —
    verified by grepping the installed `lucide-react-native` v1.90
    icon sources for the preview's exact path data
    (`dist/esm/icons/pill-bottle.mjs`).
  - **Header eyebrow is uppercase via CSS `text-transform: uppercase`**
    (DOM text stays "Tuesday, November 17"; Chrome's a11y name shows
    the transformed form — that's why the snapshot read "TUESDAY,
    NOVEMBER 17").
  - **The hero's bright-emerald `#1EBD89→#0E9D6E` gradient layer in
    `dom-light.json` is a theme-transition crossfade remnant.** Live
    probe of the settled light page: the visible green-zone layer is
    `linear-gradient(112.388deg, #053B29, #031E15)` (dark emerald) in
    BOTH themes; pixels in `light.png` confirm (e.g. (80,180) =
    (6,74,52) light vs (6,78,56) dark — both dark emerald).
  - **Ring arc starts at 12 o'clock**: no rotate on the circles in the
    markup — the preview rotates the ring's *parent* div
    (`matrix(0,-1,1,0,0,0)`); pixels in `dark2.png` confirm top→right
    arc. We apply `rotate(-90 50 50)` to the progress circle instead so
    the centre "33%" text stays upright (identical pixels).
  - Time chips render on **taken rows too**; dark-theme chip text =
    full med colour (e.g. amber #F59E0B), light-theme = dark variant
    (#B07208). Taken rows add a 1px `rgba(16,185,129,0.45)` border to
    the med icon chip. Light-theme "plus" circle border is
    `#A4A9B3` (2px), banner light keeps its 1px
    `rgba(220,38,38,0.26)` border, next-dose card light keeps the
    `rgba(16,185,129,0.24)` border. Hero card light shadow =
    `rgba(10,23,20,0.24) 0 14 22`; dark hero has none.
  - Hidden "Undo"/"Skip" vertical buttons (opacity 0) confirmed in DOM:
    taken rows bg `#15171D`, pending rows bg `#2A2E37` (dark theme);
    NOT rendered in our build.
- **`dom-light.json` border values are transition artifacts.** The dump
  shows the light-theme med rows / this-week card / bell / refills card
  with NO border, but a computed-style probe of the *settled* light
  page (element rects + `getComputedStyle`) shows 1px `#E0E4E9`
  borders on all of them (+ the recorded shadows). Same artifact class
  as the hero gradient layer: the light dump was captured mid
  theme-crossfade. Settled-probe values win and are in the appendix:
  rows/cards/bell/refills light = white + 1px `#E0E4E9`; dots circle
  light = `#F0F2F5` + 1px `#E0E4E9`; plus circle light = transparent +
  2px `#A4A9B3`; taken-check base circle light = `#F0F2F5` (2px
  transparent border) + emerald overlay.
- **Green-zone vs bar-zone stacking** (light theme): the green-zone
  div is `overflow: hidden` + `z-index: 1`, the white bar-zone div
  (`y268 h90` in the reference's absolute layout) sits at `z-index: 0`
  underneath — so the green zone visibly extends to its full 147 px
  and white starts at y288. Pixels in `light.png` confirm
  (y278 green, y286+ white). Our flow layout (green zone 147 px +
  white bar zone 70 px below) reproduces the settled pixels exactly;
  the glows clip at the green-zone boundary (overflow hidden), not the
  card boundary.
- **Hint line is stateful**: `snap-after-taken.txt` (after marking
  Atorvastatin taken) no longer contains "Tap the circle to log a
  dose…" — the reference drops the hint once the evening section has
  a taken dose. We mirror that (hint only while evening 0/N).
- Misc settled probes: banner "Order now" dark-theme text =
  rgb(122,20,24) `#7A1418` (on `#FCA5A5` bg); light banner pill glyphs
  (footer, empty capsules) border `rgba(220,38,38,0.45)`; pending-row
  pill glyphs = FULL med colour fill in BOTH themes (dark adds a 1px
  same-colour border, light none); section-header chip light bg =
  `rgba(16,185,129,0.1)` (dark 0.16); hero mini-bar columns are 38 px
  with 8 px gaps (7 columns from content x20), bars 6×40 r3 centred in
  their columns at content y145, labels +6 below.
- Build: `apps/expo/src/components/patterns/medication-reminders.tsx`
  (self-contained: palette keyed on `useAppScheme()`, ru/en copy via
  `useLocale().t()`, local `usePlural()` duplicate of the
  nutrition-log helper, react-native-svg ring + 4 med glyphs,
  expo-linear-gradient hero, Reanimated pulsing beacons); route swap
  in `src/app/(tabs)/health.tsx`; ~55 new `med_*` keys in
  `translations.ts` (ru + en). `tsc --noEmit` clean, `npx eslint src`
  clean (`npx expo lint` prints a Node-version warning on this box but
  exits 0).

## Device pass (2026-12-14, Galaxy A56 `R5GL33BX2PZ`)

Per user request the full matrix **ru/en × dark/light** was run on the
device after the JS-level verification (stage-0007 addendum
conventions).

- **Build/install:** `EXPO_PUBLIC_SERVER_URL=http://10.93.0.89:3000
  ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a`
  (3m27s first run after the disk cleared; 1m33s for the
  two-fix rebuild — JS-only changes stay incremental), `adb install
  -r app-release.apk`.
  - The `/home` disk had been 100 % full (1 MB free), which is what
    killed the first attempt ("No space left on device"); the user
    freed it to 84 % (16 GB) before the pass. `GRADLE_USER_HOME`
    stayed at the OPS.md value (`/var/tmp/gradle-home`).
  - **Session survived the reinstall this time** (secure-storage
    token persistence) — no re-login needed; the app went straight to
    the user's real account with live backend data.
- **Pre-pass backend incident:** the app's food-estimate failed with
  "не удалось рассчитать значение, проверьте сеть" — the backend log
  showed `POST /api/ai/food-estimate 502 in ~6s`. Root cause: the AI
  host `ai2.tfl.su` returned 502 on **every** path (upstream vLLM
  down). The sibling host `ai.tfl.su` (same IP 94.232.64.226) served
  the live model list with the existing `AI_API_KEY` →
  `qwen3.8-27b` (the only model there; `qwen4-35b-a3b` gone). Fixed
  `apps/next/.env.local` (`AI_BASE_URL=https://ai.tfl.su/v1`,
  `AI_MODEL=qwen3.8-27b`); Next dev auto-reloaded; end-to-end
  `food-estimate` then returned values (7.5s). `docs/OPS.md` updated.
- **Original user settings before touching anything:** `Язык =
  Русский`, `Тема = Тёмная`. Restored at the end; app force-stopped
  afterwards so the local mark-as-taken state resets to the sample
  default.
- **ru + dark (first pass):** full a11y + pixel capture of all
  regions. Palette probes vs appendix A — all exact or exact-blend:
  page `#0A0B0E`, row `#191C23`, next-dose card `#22262F` (the
  greenish halo above its top edge = the emerald shadow by design),
  Refills card `#22262F`, banner button `#FCA5A5` + banner bg
  `#2D2023` (= `rgba(252,165,165,0.14)` over page), Taken `#10B981`,
  Snooze `#15171D`, section chip `#0B2721` (exact 0.16 blend), hero
  bar zone: today `#34D399`, full bar `#D1D1D2` (= 0.78 white over
  the 0.14 track over page — exact chain), This-week card `#191C23`,
  fill `#434957`, track `#262A32`, M-bar `#1B725A` (= emerald 0.5
  over track), today bar `#10B981`. Copy + sample data all match
  (including «Пропущено сегодня» + «Нет в наличии» on the skipped
  row, «С едой» row notes vs «Принимать с едой» card chip,
  «5 закончатся в течение 3 недель», «2 принято и 1 пропущено
  сегодня», week letters С Ч П С В П В).
- **Two deviations found on device (fixed + rebuilt + re-verified):**
  1. ru eyebrow "ВТОРНИК, 17 НОЯБРЬ" — `toLocaleDateString("ru-RU",
     { month: "long" })` alone gives the **nominative** "ноябрь";
     ICU emits the genitive "ноября" only in a combined
     `{ day: "numeric", month: "long" }` call. (Node + Android ICU
     both reproduce it.) Fix in `useMedFmt().eyebrowDate`.
  2. "4 приёма осталось." vs the reference "3 doses left." — the
     count must exclude the skipped/out-of-stock dose. Fix in
     `HeroCard`: `left = total − taken − skipped` (6−2−1=3; after
     taking Atorvastatin: 6−3−1=2 = reference's "2 doses left.").
- **Interactions (device):** plus circle on Atorvastatin → row taken
  («Принято 6:30 PM», emerald check, a11y label switches to
  «Atorvastatin, принято. Удерживайте, чтобы изменить»), ring
  33→50, «2 из 6 принято»→«3 из 6 принято»,
  «3 приёма осталось.»→«2 приёма осталось.», Вечер 0/3→1/3,
  next-dose card Atorvastatin→Omega 3 («ЧЕРЕЗ 6 Ч»,
  «1000 mg · 1 капсула · 7:00 PM»), This-week subtext
  «2 принято…»→«3 принято и 1 пропущено сегодня», **hint line
  drops**. Tapping the taken check reverts all of it (hint returns).
  Stubs: bell / «Отложить на 30 минут» / «Заказать» (banner) →
  «Ментат / Скоро будет» alert ✓ (Order all / Reorder / dots share
  the same `soon()` fallback in code).
- **ru + light:** Settings → Тема → «Светлая». Page `#F4F6F8`,
  cards/rows white, banner bg blend `#F2E6E8` + button `#DC2626`,
  next-dose card white, Taken `#10B981` (same in both themes),
  Snooze `#F0F2F5`, section chip `#DDF0EC` (≈0.1 emerald over page),
  week bars today `#10B981` / full `#3C3F44` (dark fill over white —
  exact), **hero green zone stays dark emerald** (measured
  `#043928`/`#156A4E`/`#15513D` gradient+glow samples) — the key
  both-themes decision confirmed on device. Light med text colours
  exact: sky `#0A77A8`, red `#AC3131`, violet `#6442B1`, orange
  `#B35310` (time-chip glyphs); status text in the expected
  emerald/red families (glyph-edge pixels). This-week card: white bg,
  fill `#BDC4CE`, track `#E4E8EC`, today `#10B981` — exact.
- **en + light / en + dark:** Settings → «Язык» row tap toggles
  ru↔en (two supported languages). Copy verified verbatim vs the
  reference a11y snapshot: "TUESDAY, NOVEMBER 17", "Medications",
  "TODAY'S DOSES", "3 of 6 taken", "2 doses left.", "24-day streak",
  "Out of stock · 0 doses left", "Last filled Aug 4 · Bellmore
  Pharmacy", "Order now" + a11y "Order a refill of Salbutamol",
  "NEXT IN 6H", "Take with food", "Snooze 30 min" + a11y
  "Snooze until later", "Taken" + a11y "Mark as taken",
  "1 tablet · 50 mcg", row note "With food" (12.5/600 faint) vs the
  card chip "Take with food" — the reference's two-copy convention
  (verified on device), "Refill tomorrow" /
  "Refill in N days", "Reorder" + a11y "Reorder {name}",
  "5 run low within 3 weeks", "Order all", "This week",
  "3 taken and 1 skipped today", "77%", "On track for 25 days…"
  caption. en + dark palette re-probed exact (same values as ru +
  dark).
- **Gotchas hit on device:**
  - A tap issued while a swipe-inertia scroll is still settling can
    land on the wrong element (first mark-as-taken attempt produced
    the "coming soon" alert; re-tap after settle worked). Same
    class of gotcha as the stage-0007 alert-dismiss-animation one.
  - Scrolling to the absolute bottom and swiping further can drop
    onto a neighbouring tab screen (observed once: landed on the
    Food tab); a re-tap on the Health tab restores it.
  - uiautomator dumps right after a bottom-tab switch can list the
    *previous* screen — the screenshot + re-dump proves actual state
    (stage-0007 gotcha, still true).
- **Second build with the two fixes:** typecheck clean, lint 0
  problems; rebuilt the arm64 release APK (1m33s incremental),
  reinstalled, re-verified ru eyebrow "ВТОРНИК, 17 НОЯБРЯ" +
  "3 приёма осталось." on device; re-ran the mark-as-taken cycle to
  confirm "2 приёма осталось." in the taken state.
