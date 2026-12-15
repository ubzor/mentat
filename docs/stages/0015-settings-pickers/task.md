# Stage 0015: Settings pickers — currency selection + list-based language selection

**Status:** done (2026-12-15)
**Started:** 2026-12-15

## 1. Goal

Add a **currency** setting (₽ / € / $) to the Settings tab, placed right
below the Language row, and replace the tap-to-toggle language row with a
proper **list-based picker**. Both pickers share one reusable
bottom-sheet UI ("SelectionSheet") on the existing app sheet idiom
(gluestack `Overlay` + Reanimated spring + pan-to-dismiss, the Food/Money
add-sheet convention). Currency changes the money **display formatting**
app-wide (Money tab + Home "Сегодня" card); amounts are NOT converted —
there is no FX feed, conversion is explicitly out of scope.

## 2. Scope

- In:
  - **Selection sheet** in
    `apps/expo/src/components/patterns/settings.tsx` (or a sibling
    component): title + a list of options (label + optional symbol /
    sub-label + a check/radio on the current value); tap an option →
    apply + close. Same shell/motion as the Money `MoneySheet` / Food
    add-sheet (Overlay + `SPRING` + pan-to-dismiss + grabber).
  - **Language row** → opens the selection sheet
    [Русский, English] instead of the current
    `onPress → setLocale(locale === 'ru' ? 'en' : 'ru')` toggle. The row
    keeps showing the current value.
  - **New "Валюта / Currency" row** directly below the Language row →
    opens the selection sheet [Рубль ₽, Евро €, Доллар $].
  - **Currency store** `apps/expo/src/store/currency.ts` (new, follows
    the `theme.ts` / `settings.ts` convention): values
    `"usd" | "eur" | "rub"`, default `"usd"` (keeps today's behavior),
    persisted in SecureStore (`mentat_currency`), read once at startup.
    Device-local by design — exactly how locale and theme already work
    (no server column, no API, no migrations).
  - **Money formatting becomes currency-aware**
    (`apps/expo/src/components/patterns/transaction-history.tsx`):
    `useFmt()`'s `money(cents)` / `moneyInt(dollars)` take the selected
    currency — symbol + placement per currency/locale
    (ru locale: symbol after the number, en locale: `$`/`€` before, `₽`
    after — matching Intl currency conventions). Applied to: stat cards
    (Money in/out), category chip values, signed day-group totals, row
    amounts, the expanded-card amount, and the add-sheet's amount-field
    symbol.
  - **Home "Сегодня" card** (`apps/expo/src/app/(tabs)/index.tsx`): the
    money value gets the currency symbol/format.
  - **i18n** (`apps/expo/src/i18n/translations.ts`, ru + en): the
    "Валюта"/"Currency" row label, the three currency option labels,
    and the selection-sheet title keys as needed.
  - **Checks**: `pnpm --filter mentat-mobile typecheck`,
    `npx expo lint` (apps/expo), `tsc --noEmit` (apps/next — expected
    no-op), `pnpm --filter @mentat/db typecheck` (no-op).
  - **Device pass** (Galaxy A56, release APK): open both sheets,
    select each currency → Money tab + Home card reformat; switch
    language via the new sheet in both directions; spot-check ru/en ×
    dark/light; restore $ + ru + dark afterwards.
- Out (explicitly NOT doing in this stage):
  - **FX conversion** — amounts stay numerically unchanged; picking €
    relabels "220,00 $" as "220,00 €". Real conversion needs an exchange
    rate source (API/updates) — a separate future stage.
  - **Server-side persistence** of the currency (or moving the locale
    to per-user storage) — device-local SecureStore, same as locale and
    theme today.
  - **Currency in the web UI** — untouched (web keeps $).
  - **Amount input unit changes** — the add-sheet amount field accepts
    the same plain number regardless of currency.
  - Voice/AI paths — unaffected (they store cents; display-only change).

## 3. Plan

1. Stage docs from `_template`, register in `docs/README.md`.
2. `src/store/currency.ts` (zustand + SecureStore, startup load in the
   root layout like `loadSettings()`).
3. SelectionSheet component in the settings pattern (title, options
   list with check, sheet shell reuse).
4. Wire the Language row + new Currency row through `on.setLanguagePicker`
   / the sheet; remove the toggle.
5. Currency-aware `useFmt()` money/moneyInt in `transaction-history.tsx`
   (+ add-sheet amount symbol).
6. Home "Сегодня" card currency formatting.
7. i18n ru + en.
8. Typechecks + lint; fix.
9. Release APK (arm64) → device pass on the Galaxy A56 (mobile-mcp):
   both pickers, all three currencies on Money + Home, language switch
   both ways, 4-combo spot-check, restore defaults.
10. `log.md` + `summary.md`; index status → `done`.

## 4. Acceptance criteria

- [x] Settings: tapping "Язык" opens a bottom sheet listing Русский /
      English with a check on the current one; tapping an option
      switches the app language and closes the sheet (no more
      tap-to-toggle).
- [x] Settings: a "Валюта" row exists directly below "Язык" and opens a
      bottom sheet with Рубль ₽ / Евро € / Доллар $; selecting one
      closes the sheet and updates the row's value label.
- [x] Money tab reformats for the selected currency (stat cards, chips,
      day totals, rows, expanded card, add-sheet amount symbol) in both
      ru and en locales.
- [x] Home "Сегодня" card money value carries the selected currency.
- [x] Default (fresh device / no stored value) is USD — behavior
      identical to pre-stage ("220,00 $" / "$220.00" on the A56).
- [x] The selection is persisted across app restarts (SecureStore —
      verified via `am force-stop` + relaunch with RUB selected).
- [x] `pnpm --filter mentat-mobile typecheck`, ESLint (changed files —
      `npx expo lint` is a silent no-op on this machine's Node, see
      log), `tsc --noEmit` (apps/next), `pnpm --filter
      @mentat/db typecheck` — all clean.
- [x] JS-only release APK (arm64) installs on the Galaxy A56; device
      pass as above (both pickers, all three currencies on Money +
      Home, language switch both ways, ru + light spot-check); settings
      restored to $ + ru + dark afterwards.
