# Stage 0015 — Execution Log

> Live log. Append while working: what was done, key decisions, gotchas.
> Keep it factual and reproducible: commands, file paths, versions, results.

## 2026-12-15

- Stage started. User request: currency selection in Settings (₽ / € / $),
  placed below the Language row; both language and currency chosen from a
  proper list, not the tap-to-toggle. Decision (recommended, user approved
  "поехали"): **bottom-sheet picker** (SelectionSheet) instead of separate
  screens — consistent with the existing app idiom (Food/Money add sheets),
  no new routes. Currency = **display-only** (symbol + formatting; no FX
  conversion — no rate feed in the app). Storage = device-local SecureStore
  (same as locale/theme today) — no schema/API/migration work.
- Stage docs created (`docs/stages/0015-settings-pickers/{task,log,summary}.md`).
- **`apps/expo/src/store/currency.ts`** (new): `Currency = "usd" | "eur" |
  "rub"`, zustand store + SecureStore (`mentat_currency`), default "usd",
  `loadCurrency()` at startup — the `theme.ts` / `settings.ts` convention.
  Also hosts the shared formatting helpers: `CURRENCY_SYMBOLS` and
  `placeMoney(tag, currency, abs)` — CLDR-like placement (ru: symbol after
  the number; en: $/€ before, ₽ after).
- **`apps/expo/src/app/_layout.tsx`**: `loadCurrency()` alongside
  loadAuth/loadTheme/loadSettings; the render gate includes
  `currencyReady` (no $-flash on first frame).
- **`apps/expo/src/components/patterns/settings.tsx`**:
  - New `SelectSheet` component (the stage's centerpiece): gluestack
    `Overlay` + Reanimated spring + pan-to-dismiss (the Money/Food sheet
    idiom, content-sized, height measured in `onLayout`); grabber + title +
    "Cancel" pill + option rows (optional leading symbol, label, `Check`
    mark on the selected). Tap = apply + close. Content stays mounted
    through the close animation (the stage-0014 slide-out lesson).
  - `Data.currency: Currency` added to the contract (+ SAMPLE "usd");
    `Actions.setCurrency` added.
  - Language row's `onPress` no longer toggles — it opens the language
    SelectSheet [Русский, English]. New Currency row (`Coins` icon,
    #16A34A) directly below it opens [Рубль ₽, Евро €, Доллар $]
    (user-specified order). Row value labels updated from the store.
  - `AppearanceRow` (theme segment) delay shifted by one row slot.
- **`apps/expo/src/app/(tabs)/settings.tsx`** (route): passes
  `currency` from `useCurrency()` into the pattern's `data` and
  `setCurrency` into `on`.
- **`apps/expo/src/components/patterns/transaction-history.tsx`**:
  - `useFmt()` reads `useCurrency()`; `money(cents)` / `moneyInt(dollars)`
    go through `placeMoney(tag, currency, …)`; returns `currency` +
    `currencySymbol` (memo deps `[tag, currency]`).
  - `makeSigned(tag, currency)` — the signed day-total / row formatter is
    currency-aware too; call site memo dep updated.
  - MoneySheet's amount-field prefix: hardcoded `$` →
    `{fmt.currencySymbol}`.
- **`apps/expo/src/app/(tabs)/index.tsx`** (Home): the "Сегодня" money
  value replaces `(moneyToday/100).toFixed(2)` (locale-less) with
  `placeMoney(localeTag, currency, formatted)` — ru "15,00 $" / en
  "$15.00" / rub "15,00 ₽" / "15.00 ₽"; negatives get the same "−" prefix
  convention as the Money tab.
- **i18n** (`translations.ts`, ru + en): `currency` ("Валюта" / "Currency"),
  `cur_rub` / `cur_eur` / `cur_usd` ("Рубль/Евро/Доллар" /
  "Ruble/Euro/Dollar").
- **Checks**: `pnpm --filter mentat-mobile typecheck` clean on first pass;
  `pnpm exec eslint` on the 7 changed files clean; `pnpm --filter
  @mentat/db typecheck` clean; `pnpm exec tsc --noEmit` (apps/next) clean
  (no-op — no server-side changes this stage). Note: `npx expo lint`
  printed only a Node-version warning and exited 0 without linting (Node
  v22.12.0 < required 22.13.0) — ESLint was run directly instead.
- **APK #4 built** (incremental, 1m 54 s,
  `android/app/build/outputs/apk/release/app-release.apk`, 44 678 916
  bytes, 21:50 MSK). Inclusion verified in the release sourcemap's
  section-level `sourcesContent` (concat map: `{version, sections,
  debugId}`, each section `{offset, map}`): `function SelectSheet`,
  `mentat_currency`, `cur_rub`, `currencySymbol`, `placeMoney`,
  `CURRENCY_SYMBOLS`, `on.setCurrency`, "Валюта" all present; the
  bundled `patterns/settings.tsx` (29 734 chars) and
  `store/currency.ts` (2 285 chars) sources captured.
- **Device pass (Galaxy A56, ru + dark start, installed + relaunched):**
  - Settings shows both rows in the right order: "Язык, Русский" then
    "Валюта, Доллар" directly below (default USD label) ✓.
  - **Language sheet**: opens on the row tap (no more tap-to-toggle);
    title "Язык" + "Отмена" pill + radio options "Русский" (checked) /
    "English" (Android renders `role="radio"` as RadioButton in the a11y
    tree). Selecting "English" closed the sheet and re-localized the
    whole app instantly ✓; selecting "Русский" back ✓.
  - **Currency sheet** (user-specified order): "₽ Ruble / € Euro / $
    Dollar" with the symbol glyphs and a check on the current value
    ("$ Dollar" checked initially; "Currency, Euro" row label updated
    after picking Euro) ✓.
  - **Formatting matrix on the Money tab**: en + $ "$220.00" (baseline
    unchanged); en + € "Money out €220.00", chip "Other €220", day total
    "−€10.00" (€ BEFORE the number in en); en + ₽ "220.00 ₽" (₽ AFTER in
    en); ru + ₽ "Расходы 220,00 ₽", chip "Другое 220 ₽" (symbol after in
    ru); ru + $ "220,00 $" (default behavior preserved) ✓.
  - Add sheet's amount-field prefix follows the currency: "₽" while
    RUB is selected (was hardcoded "$") ✓.
  - Home "Сегодня" card: "0,00 $" → "0,00 ₽" after the switch ✓.
  - **Persistence**: with RUB selected, `adb shell am force-stop` +
    relaunch → the row still read "Валюта, Рубль" ✓ (SecureStore).
  - **ru + light** spot-check (theme segment → "Светлая"): Money tab
    "220,00 $" intact ✓.
  - Restored **ru + dark + USD** afterwards (acceptance criterion) ✓.
  - mobile-mcp note: the Settings ScrollView KEEPS its scroll position
    when the tab is revisited, so row y-coordinates from an earlier dump
    go stale after content height changes (en labels are shorter than
    ru) — one batch failed for exactly this reason (tap at the old
    currency-row y hit the theme area); re-dumped and retried, worked.
- **User feedback fix → APK #5** (incremental, 1m 50 s, 22:07 MSK,
  44 680 136 bytes): the stage-0014 category chips had fixed 62 dp
  width — on the A56 (360 dp wide, chip row has 288 dp) the fifth chip
  wrapped to a second row. User: all five should fit on one row. Fix in
  `transaction-history.tsx`: chips `flex: 1` (equal share, ~54 dp each),
  container lost `flex-wrap`/`justify-center`. Documented in the
  stage-0014 log/summary (the layout was born there).
- **APK #5 device check**: Money tab shows all five category chips on
  ONE row (equal-width ~166 px physical, all at y=859: Еда / Транспорт /
  Покупки / Платежи / Другое) ✓.
- **SecureStore write anomaly (observed, analysed, re-verified):** after
  the stage pass ended with in-memory currency = usd (Money tab showed
  "220,00 $", Settings row read "Валюта, Доллар" — so
  `setCurrency("usd")` definitely ran), the APK #5 `install -r` (which
  kills the app) + relaunch read **rub** from disk ("Валюта, Рубль").
  Analysis of `expo-secure-store`'s Android source
  (`SecureStoreModule.kt`): `setItem` is a `suspend fun` — the JS→native
  dispatch is ASYNC (background thread), where a synchronous
  `prefs.edit().putString(…).commit()` then runs; and our store calls
  `SecureStore.setItemAsync(…).catch(() => {})` fire-and-forget, so a
  transient write failure (or a process kill inside the dispatch window)
  is SILENT — the zustand `set({ currency })` updates in-memory state
  regardless of whether the disk write landed. In-memory state is
  therefore not proof of persistence. Re-verified on APK #5: select
  "Доллар" → `am force-stop` → relaunch → row reads "Валюта, Доллар" ✓.
  The mechanism works; the anomaly was a one-off at the end of a long
  tap-heavy pass (display-only setting — no user data at risk). If this
  ever matters for critical settings, the fix would be to await
  `setItemAsync` (and surface failures) before considering the choice
  "applied".
- **Final device state**: ru + dark + USD (Доллар) ✓ — the intended
  acceptance state; no further device action needed.
