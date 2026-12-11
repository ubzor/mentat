# Stage 0003: gluestack Settings pattern (mobile) + language/theme header on auth screens

**Status:** done
**Started:** 2026-12-11
**Completed:** 2026-12-11

## 1. Goal

Two UI improvements, no backend changes:

1. The mobile **Settings** tab is rebuilt on the gluestack-MCP **Settings** pattern:
   real app data where the app has it (language, theme, account, server, sign-out),
   everything the app doesn't have yet kept as visible stubs.
2. **Language switch + theme switch in the header of every auth screen** —
   web (`/login`, `/register`, `/forgot-password`, `/reset-password`) and
   mobile (`(auth)/login`, `(auth)/register`, `(auth)/forgot-password`).

## 2. Scope

- In:
  - **Mobile Settings from the gluestack MCP pattern** (`apps/expo`):
    - Fetched in **build mode only** (not during planning, to keep MCP requests
      to a minimum): `search_patterns` once to confirm the slug, then
      `get_pattern` with the stage-2 parameters — `styling: nativewind`,
      `tokens: shadcn`, `accent: #2563EB`, `appName: Mentat`, format `code`.
      Known stage-2 quirk: the result arrives as a character array in
      `execute` — `r.join("")`, code lives in a ` ```tsx ` fence after 3
      header lines.
    - Pattern saved to `src/components/patterns/settings.tsx` (single file,
      same convention as the stage-2 auth patterns: plain RN + NativeWind +
      Reanimated 4 + `lucide-react-native`; no new native deps expected —
      reanimated 4.7.1, svg 15.16, lucide, safe-area-context,
      `expo-linear-gradient` are all already installed).
    - Route `src/app/(tabs)/settings.tsx` renders the pattern with the app's
      data and handlers wired in:
      - language → `useLocale()` (`locale`, `setLocale`, ru/en)
      - theme → `useTheme()` (`mode`, `setMode`, system/light/dark)
      - account → `useAuth().user.email`
      - server → `SERVER_URL` from `@/config`
      - version → `Constants.expoConfig.version` (`expo-constants`, present)
      - sign out → `clearAuth()` + `router.replace("/")`
    - Pattern parts the app has no feature for (notifications, privacy,
      help/FAQ, terms / privacy policy, etc.) are kept as **stubs**: rows stay
      rendered with their motion intact, tapping shows
      `Alert.alert(t("app_name"), t("coming_soon"))` — the same placeholder
      convention as the stage-2 OAuth buttons. Nothing is deleted from the
      pattern; stubbing is the only adaptation for unwired rows.
    - Pattern copy goes through `t(...)`; new i18n keys added where needed.
  - **Auth-screen header: language + theme, both clients**:
    - **Web** (`apps/next`):
      - extract the existing `ThemeToggle` (sun/moon, two-state, reads/writes
        `mentat_theme` in localStorage via `components/theme-provider.tsx`)
        out of `components/shell.tsx` into `components/theme-toggle.tsx`;
        the shell topbar uses the extracted component (no behaviour change).
      - new `components/auth-header.tsx`: a right-aligned row with the theme
        toggle + an RU/EN language button (same button style as the topbar
        actions, `useLocale().setLocale` persists localStorage + cookie) —
        rendered above the card on all four auth pages: `/login`,
        `/register`, `/forgot-password`, `/reset-password`.
      - new `.auth-topbar` rule in `globals.css` (transparent, full width of
        the `auth-wrap` column, follows the theme CSS variables).
    - **Mobile** (`apps/expo`):
      - new `src/components/auth-header.tsx`: compact absolute row, top-right
        inside the safe-area inset, with an RU/EN language button
        (`useLocale`) and a theme toggle button (sun ⇄ moon icon, two-state,
        like the web `ThemeToggle`: next = opposite of the resolved scheme,
        `useTheme().setMode(...)` persists to SecureStore — "System" stays
        available on the settings screen).
      - Mounted on the three `(auth)` routes **on top of the pattern screens**
        (pattern root is `flex-1` and already reserves `insets.top + 56` top
        padding — no changes to the pattern files themselves).
  - **i18n**: new keys in all four dictionaries (web ru/en in
    `lib/translations.ts`, expo ru/en in `src/i18n/translations.ts`) for the
    stubbed settings sections and any new header labels.
  - **Docs**: `log.md` entries during execution; `OPS.md` touched only if the
    pattern turns out to need a new native module (expected: no).
  - **Blocker bug fix (found during device verification, pre-existing since
    stage 0001):** `loadAuth()` in `apps/expo/src/store/auth.ts` never called
    `markReady()` in its token branches, so a cold start with a saved session
    sat on the splash forever (`ready` stayed false → root layout rendered
    `null`). `markReady()` added to both token branches. No other behaviour
    change; required to verify the (session-gated) Settings screen at all.
  - **Pre-existing theme bug fixed (found during device verification,
    pre-existing since stage 0002):** explicit Light/Dark never re-themed the
    UI — NativeWind v5's runtime (`react-native-css`) tracks the scheme in an
    observable fed only by native appearance-change events, which a
    programmatic `Appearance.setColorScheme()` does not emit, and RN's
    `useColorScheme()` keeps the stale value. `theme.ts` now applies the mode
    to both sources (`Appearance.setColorScheme` + the `react-native-css`
    `colorScheme.set()` API) on `setMode` and in `loadTheme` before `ready`;
    a new `useAppScheme()` hook replaces `useColorScheme()` in the four
    patterns' `usePalette()` and the auth header. No remount, no navigator
    state loss. Required for the theme switchers (auth header + settings card)
    to be verifiable at all.
  - **Pre-existing theme bug fixed (found during device verification,
    pre-existing since stage 0001):** the bottom tab bar stayed light-themed
    in every mode — SDK 58's expo-router vendors its own navigation fork that
    reads `useTheme().colors`, and no navigation theme was ever provided, so
    the bar resolved against the built-in light `DefaultTheme`. New
    `src/nav-theme.ts` (light/dark nav themes from the `global.css` tokens) +
    the `ThemeProvider` exported by `expo-router` itself wrapping the tree in
    the root `_layout.tsx`, fed by `useAppScheme()`. (An interim theory — a
    missing `react-native-css` Babel rewrite in the Metro build — was
    disproven by sourcemap / plain-JS-bundle forensics; see `log.md`.)
  - **Theme bug fixed (found during device verification):** "Dark → System"
    left a persistent mixed light/dark UI — `applyScheme` wrote `null` into
    the `react-native-css` scheme observable, and the
    `prefers-color-scheme` media query evaluates with strict equality, so
    `null` pinned the CSS layer to light tokens until the next OS appearance
    event. System mode now seeds the observable with the live system scheme
    (`Appearance.getColorScheme()` reads native live in "auto" mode).

- Out (explicitly NOT doing in this stage):
  - Any backend / API / DB changes.
  - Real features behind the stubbed Settings rows (notifications, privacy,
    help/FAQ, terms/privacy policy, …) — the rows are the future surface.
  - gluestack patterns for the **web** auth pages (web is plain CSS; the
    patterns are the spec for mobile only — decided in stage 2).
  - Changing the settings tab's tab-bar options / adding a native header
    (`(tabs)` stays `headerShown: false`; the pattern ships its own header).
  - A three-way theme selector in the auth headers (two-state toggle only;
    the System/Light/Dark picker stays on the settings screen).

## 3. Plan

1. Create the stage docs in the repo from `docs/stages/_template/`
   (`0003-settings-pattern-auth-header/{task,log,summary}.md`) and register
   the stage in the `docs/README.md` index with status `in progress`.
2. Mobile Settings pattern:
   - `search_patterns` (gluestack MCP) to confirm the settings slug →
     `get_pattern` (same params as step 2 of stage 2).
   - Save to `src/components/patterns/settings.tsx`; fix any shipped TS
     syntax issues (stage-2 gotcha: bracket/paren balance scan); adapt copy
     to `useLocale()`.
   - Wire `src/app/(tabs)/settings.tsx` (data + handlers from 2); stub
     unwired rows with the `coming_soon` alert.
3. Mobile auth header: `src/components/auth-header.tsx` (`AuthControls` +
   `AuthHeader`); sign-in and forgot-password get the absolute `AuthHeader`
   (their top-right corner is free), sign-up gets `header={<AuthControls />}`
   through a new optional `header?: ReactNode` prop of `SignUpScreen` (its
   own top bar has a brand mark in the corner).
4. Web auth header: extract `components/theme-toggle.tsx` (shell keeps using
   it); `components/auth-header.tsx` + `.auth-topbar` CSS; add to the four
   auth pages.
5. i18n keys in all four dictionaries.
6. Verification (see 4) + `summary.md` + index status → `done`.

## 4. Acceptance criteria

- [x] Mobile: the Settings tab renders the gluestack Settings pattern with
      its motion, in light and dark, ru and en.
- [x] Mobile Settings: language switch works and persists (SecureStore);
      theme card (System / Light / Dark) re-themes the whole app and
      persists; account card shows the signed-in email; server card shows
      `SERVER_URL`; sign out returns to the login screen.
- [x] Mobile Settings: stubbed rows (notifications / privacy / …) show the
      "Coming soon" alert and do not navigate or crash.
- [x] Web: all four auth pages show a header row with the RU/EN switch and
      the light/dark toggle; both persist (localStorage + cookie) and apply
      instantly without reload; the auth-card layout is unchanged.
- [x] Mobile: all three auth screens show the RU/EN + theme controls
      (sign-in / forgot-password: top-right corner; sign-up: in its top bar
      right of the brand mark); both persist (SecureStore); the whole app
      (including the other auth screens) re-themes; the pattern's brand
      blocks and back buttons are not covered.
- [x] `tsc --noEmit` clean in both apps; `expo lint` 0 problems;
      `next build` succeeds.
- [x] Device check on the Galaxy A56 (arm64-only release APK, JS-only
      rebuild — expected ~1–3 min, no prebuild needed unless the pattern
      adds a native dep): settings pattern renders, stubs alert, auth
      headers work — via mobile-mcp + user confirmation, light and dark.

## 5. Decisions (confirmed before build)

1. Mobile auth theme control: **two-state toggle** (light ⇄ dark, mirrors the
   web `ThemeToggle`; "System" remains reachable on the settings screen).
   Alternative considered: three-step cycle (System → Light → Dark) — rejected
   for header consistency across clients; the settings card already offers all
   three.
2. Web header scope: all four auth pages (login, register, forgot-password,
   reset-password), not just login/register.
3. Stub behaviour for unwired settings rows: visible rows + "coming soon"
   alert (not removed, not disabled-with-greyout) — matches the stage-2
   OAuth-placeholder convention and keeps the pattern's structure intact.
