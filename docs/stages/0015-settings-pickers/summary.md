# Stage 0015 — Final Report

**Completed:** 2026-12-15 (device pass finished the same evening; all
stage changes uncommitted in the working tree — commit only on explicit
user command)

## 1. What was done

Settings gains a proper list-based selection UI and a new currency
setting.

- **SelectionSheet** (`apps/expo/src/components/patterns/settings.tsx`):
  a reusable bottom sheet (title + "Cancel" pill + radio option rows,
  optional leading symbol glyph, check mark on the current value) on the
  app's established sheet idiom — gluestack `Overlay` + Reanimated
  spring + pan-to-dismiss, content-sized. Tap an option = apply + close.
- **Language row** no longer toggles ru⇄en in place; it opens the sheet
  [Русский, English].
- **New "Валюта / Currency" row** directly below Language opens the
  sheet [Рубль ₽, Евро €, Доллар $] (user-specified order).
- **Currency store** (`apps/expo/src/store/currency.ts`, new):
  `Currency = "usd" | "eur" | "rub"`, device-local SecureStore
  (`mentat_currency`), default `"usd"`, `loadCurrency()` at startup in
  the root layout (render gate includes currency-ready, no $-flash).
  The store also hosts the shared formatting helpers
  `CURRENCY_SYMBOLS` + `placeMoney(tag, currency, abs)` — CLDR-like
  placement: ru locale = symbol after the number; en locale = $/€
  before, ₽ after.
- **Currency-aware money formatting**: `useFmt().money/moneyInt` and the
  signed `makeSigned` day-total/row formatter in
  `transaction-history.tsx` (stat cards, chips, day groups, rows,
  expanded card) + the add-sheet amount-field symbol + the Home
  "Сегодня" card (`(tabs)/index.tsx`, which also gained proper
  locale formatting — it previously used locale-less `.toFixed(2)`).
- **i18n** (ru + en): `currency`, `cur_rub` / `cur_eur` / `cur_usd`.

Currency is **display-only**: the stored cents are never converted
(no FX feed in the app) — picking € relabels "220,00 $" as
"220,00 €".

## 2. Verification

- Typechecks: `pnpm --filter mentat-mobile typecheck`,
  `pnpm --filter @mentat/db typecheck`, `pnpm exec tsc --noEmit`
  (apps/next — no-op, no server changes) — all clean on the first pass.
  ESLint (direct, the 7 changed files) clean. (`npx expo lint` on this
  machine prints only a Node-version warning and exits 0 without
  linting — Node v22.12.0 < required 22.13.0.)
- Bundle inclusion: verified in the release sourcemap
  (`app/build/intermediates/sourcemaps/react/release/
  index.android.bundle.packager.map`) — the file is a CONCAT map
  (`{version, sections, debugId}`; per-section `map.sourcesContent`),
  so markers must be counted across `sections[].map`, not at the top
  level. All new-code markers present (`function SelectSheet`,
  `mentat_currency`, `cur_rub`, `placeMoney`, `on.setCurrency`, …).
- **Device pass (Galaxy A56, APK #4, mobile-mcp):**
  - Both rows present in the right order ("Валюта" below "Язык"),
    value labels live-update ("Доллар" → "Евро" → "Рубль" → "Доллар").
  - Language sheet: radio options with a check on the current value;
    selecting switches the app language and closes the sheet (both
    directions); whole-app re-localization verified (ru → en → ru).
  - Currency sheet: ₽/€/$ options with symbol glyphs, user-specified
    order, check on the current value.
  - Formatting matrix: en + $ "$220.00" (baseline unchanged); en + €
    "€220.00" / "Other €220" / "−€10.00"; en + ₽ "220.00 ₽"; ru + ₽
    "220,00 ₽" / "Другое 220 ₽"; ru + $ "220,00 $" (default preserved).
  - Add-sheet amount symbol "₽" under RUB; Home "Сегодня" card
    "0,00 $" → "0,00 ₽".
  - Persistence: `force-stop` + relaunch keeps the selection
    (SecureStore).
  - ru + light spot-check intact.
  - Restored ru + dark + USD afterwards.
  - **(APK #5, after user feedback):** all five category chips now
    share ONE row (`flex: 1`) on the Money tab ✓ (the stage-0014
    fixed-62 dp width wrapped the fifth chip on ~360 dp screens).
  - Persistence re-verified on APK #5: select "Доллар" →
    `force-stop` → relaunch → row reads "Валюта, Доллар" ✓.

## 3. Gotchas worth remembering

- **The release sourcemap is a concat map**: top-level keys are
  `version, sections, debugId`; each section is `{offset, map}` with its
  own `sources`/`sourcesContent`. Naive top-level `map.sourcesContent`
  iteration finds nothing — iterate `sections[].map` (the stage-0014
  byte-counting lesson still applies: the sourcemap remains the
  reliable inclusion tool).
- **Settings' ScrollView keeps its scroll position** across tab
  switches, and content height changes when the locale changes (en
  labels are shorter) — y-coordinates from an earlier dump go stale;
  re-dump before tapping (general stage-0014 stale-coordinate lesson,
  new trigger: locale-dependent row positions).
- **`npx expo lint` is a silent no-op on this machine's Node** (v22.12.0
  < the required 22.13.0): it prints a version warning and exits 0
  without running ESLint — run `pnpm exec eslint <files>` directly.
- **`role="radio"` renders as RadioButton** in Android's a11y tree — a
  handy verification signal that the picker rows expose the right
  semantics (`aria-checked` → the `[checked]` flag).
- **`SecureStore.setItemAsync` is fire-and-forget here**
  (`.catch(() => {})`): the zustand `set({ currency })` updates
  in-memory state regardless of whether the disk write landed, and
  expo-secure-store's `setItem` is a `suspend fun` (async JS→native
  dispatch; the synchronous `commit()` runs on a background thread).
  So "the UI shows value X" is NOT proof X was persisted — a transient
  write failure or a process kill inside the dispatch window is silent.
  Observed once at the end of the device pass (in-memory usd, disk
  still rub after `install -r`); re-verified to persist correctly
  across a clean `force-stop` + relaunch afterwards. Display-only
  setting, no user data at risk. For a critical setting, await
  `setItemAsync` before treating the choice as applied.

## 4. Hand-offs

- **Uncommitted working tree**: all stage-0015 changes sit uncommitted
  (repo rule: commit/push only on the user's explicit command). APK #5
  (the final build, incl. the stage-0014 chip one-row fix) at
  `apps/expo/android/app/build/outputs/apk/release/app-release.apk`
  matches the tree.
- **FX conversion is NOT implemented by design**: the currency is a
  display label. Real conversion needs an exchange-rate source
  (API/caching, rates-at-entry-time) — a separate future stage if
  wanted.
- **Device-local storage**: like locale and theme, the currency is per
  device (SecureStore), not per account — switching phones loses the
  choice. Server-side persistence (a `users.currency` column, the
  `users.locale` precedent) is a candidate follow-up if per-account
  settings matter.
- **Web UI untouched** (keeps $). The ai-chat money confirmation card
  still shows the raw amount number (display-only stage scope).
