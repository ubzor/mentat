# Stage 0003 — Execution Log

> Live log. Append while working: what was done, key decisions, gotchas.
> Keep it factual and reproducible: commands, file paths, versions, results.

## 2026-12-11

- Stage opened after stage 0002 (theming + auth patterns, done 2026-12-11).
- Task doc drafted during planning (`/home/ubz/.opencode/plan/…`), confirmed by
  the user, copied to the repo and registered in the `docs/README.md` index.
  Recon during planning:
  - mobile Settings = `src/app/(tabs)/settings.tsx` (5 `ui-kit` cards:
    language, theme, account, server, logout); all stores needed for wiring
    already exist (`useLocale` SecureStore ru/en, `useTheme` SecureStore
    system/light/dark, `useAuth`, `SERVER_URL` in `@/config`,
    `expo-constants ~58.0.16` present, app version 1.0.0).
  - mobile auth screens render stage-2 patterns with `headerShown: false`;
    pattern root is `flex-1` with `insets.top + 56` top padding — a
    top-right header row can be overlaid without touching pattern files.
  - web auth pages (`/login`, `/register`, `/forgot-password`,
    `/reset-password`) are plain `.auth-wrap`/`.auth-card` with no header;
    `ThemeToggle` + RU/EN button already exist in `components/shell.tsx`
    topbar (extractable).
  - no new native deps expected (reanimated 4.7.1, svg 15.16,
    lucide-react-native, expo-linear-gradient, safe-area-context,
    secure-store, zustand, expo-constants all installed) → JS-only APK
    rebuild expected, no prebuild.

### Mobile — Settings pattern

- gluestack MCP (2 requests total): `search_patterns(category:
  profile-settings)` → slug `settings` (free) → `get_pattern` (format code,
  nativewind, shadcn tokens, accent `#2563EB`, appName Mentat). First
  `get_pattern` call hit an `ECONNRESET` — plain retry succeeded. Saved to
  `src/components/patterns/settings.tsx`.
- Adaptations (stage-2 conventions): `NativeWind.useColorScheme()` (deprecated
  in nativewind 5.0.0-rc.2) → `useColorScheme` from `react-native` (same fix as
  the sign-in pattern); copy via `useLocale()`; `Data`/`Actions` contract added
  (the pattern shipped without one, unlike the auth set): `data = {name,
  email, serverUrl, version, locale, themeMode}`, `on = {setLocale,
  setThemeMode, signOut}` + `SAMPLE` for standalone preview.
- Wiring: profile card → user name/email (avatar: letter tile, the app has no
  avatars; the pattern's PRO badge dropped — no subscription feature);
  theme 3-way control → `useTheme` mode/setMode; language row → ru⇄en toggle
  (value shows endonym "Русский"/"English"); sign out → `clearAuth` +
  `router.replace("/")`; version footer → `Constants.expoConfig.version`.
- Stubs (row stays, `Alert(app_name, coming_soon)`): account rows
  (personal details / privacy / subscription), storage card ("Manage" button),
  all three preference switches (tap → alert, thumb does not move), support
  rows (help center / feedback / rate).
- Deviation from the task doc: the **server URL is a footer under the Support
  section** (`"Сервер: http://…"`), not a link row — it is information, not a
  "coming soon" feature, and a chevron row doing nothing would read as broken.
- Lint: 3 unused-var warnings from the raw pattern (`ON_ACCENT` after the
  badge removal, `usePalette()` locals in `RowShell`/`SwitchRow`) — removed;
  `expo lint` now 0 problems, `tsc --noEmit` clean.

### Mobile — auth header

- New `src/components/auth-header.tsx`: `AuthControls` (the pills themselves:
  RU/EN pill toggling `useLocale` + sun/moon pill, two-state light/dark via
  `useTheme().setMode` — "System" stays on the settings screen) and
  `AuthHeader` (the same row pinned top-right under the status bar).
  - sign-in and forgot-password: `<AuthHeader />` overlaid from the routes
    (wrapped in a `flex-1` View) — sign-in reserves `insets.top + 56` top
    padding, forgot-password has only a left back button, so the top-right
    corner is free on both.
  - **sign-up collision found during review:** its own top bar (back left,
    brand mark right) sits at `insets.top + 8` — an overlay would cover the
    brand mark. Fix: `SignUpScreen` gained an optional `header?: ReactNode`
    prop (rendered right of the brand mark in its top bar row — brand mark
    kept), and the register route passes `header={<AuthControls />}`.

### Web — auth header

- `ThemeToggle` extracted from `components/shell.tsx` into
  `components/theme-toggle.tsx` (shell now imports it; behaviour unchanged).
- New `components/auth-header.tsx` = `ThemeToggle` + RU/EN button (persists via
  `useLocale().setLocale`: localStorage + cookie).
- CSS: `.auth-shell` (max-width 380px, same as the card) + `.auth-topbar`
  (right-aligned row, 12px above the card) in `globals.css`; all four pages
  (`/login`, `/register`, `/forgot-password`, `/reset-password`) wrap their
  card in `.auth-shell` with `<AuthHeader />` above it.
- i18n: 21 new keys per locale in `apps/expo/src/i18n/translations.ts`
  (settings sections, stub rows, storage card, `settings_version`); web
  needed no new keys (reuses `theme` / `language`).

### Bug found during device verification (pre-existing, fixed as a blocker)

- **Symptom:** after installing the stage-3 APK the app sat on the splash
  forever (user-reported). logcat: `ReactNativeJS: Running "main"` and then
  nothing — no crash, no JS error; the screen is the black (dark) splash,
  i.e. the root layout never rendered (it returns `null` until
  `ready && themeReady`).
- **Root cause:** `loadAuth()` in `apps/expo/src/store/auth.ts` (unchanged
  since stage 0001) only called `markReady()` in the *no-token* branch.
  `setUser` sets `{user, token}` but not `ready`. So a cold start with a
  saved session (valid or stale — the `api.me` catch branch also never
  marked ready) left `ready === false` forever → splash never hidden.
  Network was fine (device → `10.93.0.89:3000` ping 13 ms), so the hang was
  not the network.
- **Repro:** cold start with a token in SecureStore → stuck; clearing app
  data (no token) → login screen renders normally. Confirmed both on device
  (PNG pixel sampler: stuck = ~98% `#000000`; after data clear = login
  screen with the accent/secondary blooms).
- **Fix:** `markReady()` added to both token branches of `loadAuth` (success
  and catch) so the splash is always released. One-line-class change, no
  behaviour change for the logged-out path.
- **Note for future stages:** `api.me` (and all `fetch` in
  `src/api/client.ts`) has **no timeout** — if the network black-holes
  (vs. refusing), `loadAuth` would still hang. Out of scope here; logged as
  a hand-off.

### Theme: explicit Light/Dark did not visually apply (pre-existing since stage 0002 — fixed)

- **Symptom (device, dark-mode A56):** on the new Settings screen, tapping a
  "Тема" option updated the store + the selected tab (accessibility tree showed
  the new mode `selected`), but the screen **did not re-theme** — pixel
  sampling stayed ~95% `#000000`. A **cold restart with the saved mode =
  "light" also opened dark**. The explicit override was not applied at all,
  live or on start.
- **Root cause (traced in `node_modules/react-native-css`):** the app styles
  from two scheme sources that only agreed in *system* mode:
  1. NativeWind v5's runtime is `react-native-css` (nativewind 5.0.0-rc.2
     re-exports it). CSS tokens switch on `@media (prefers-color-scheme:
     dark)`, evaluated against an internal `colorScheme` observable
     (`native/reactivity.js`), which is updated **only** by native
     `Appearance.addChangeListener` events. A programmatic
     `Appearance.setColorScheme()` emits no such event on Android, so the CSS
     tokens never re-resolved.
  2. The patterns' local `usePalette()` and the auth header read RN's
     `useColorScheme()`, which likewise keeps the stale value after a
     programmatic override. (`GluestackUIProvider` called
     `Appearance.setColorScheme(mode)` in a post-paint `useEffect` — no
     re-render follows.)
  Net: only **System** mode re-themed. Explicit Light/Dark updated state but
  not pixels.
- **Why it went unnoticed in stage 0002:** that stage's device verification
  ran in *system* mode, the one mode that works.
- **Fix (applied this stage, small, no navigation remount):**
  - `src/store/theme.ts` — new `applyScheme(mode)` pushes the mode into both
    sources: `Appearance.setColorScheme()` (native widgets) **and** the
    public `colorScheme.set()` API exported by `react-native-css` (the
    observable the media queries read). Called from `setMode` (live switch)
    and from `loadTheme` **before** `ready` flips (cold start: the first
    gated render already resolves with the right scheme — this also fixes
    the "light saved, opens dark" case).
  - System mode is a special case — see the "dark → system" bug below: the
    observable must be seeded with the live system scheme, never `null`.
  - `src/store/theme.ts` — new `useAppScheme()` hook: returns the explicit
    mode when set, else RN `useColorScheme()` (called unconditionally — hook
    order stays stable). Replaces `useColorScheme()` at all five call sites:
    the four patterns' `usePalette()` and `auth-header.tsx`.
  - `colorScheme.set()` notifies the style observables, which re-render only
    the affected components — no tree remount, no navigator state loss.
  - `GluestackUIProvider` left untouched (its `Appearance.setColorScheme`
    call is now redundant but harmless).
- **Verified on device:** see "Device verification" below.

### Theme: bottom tab bar stuck on the light palette (pre-existing since stage 0001 — fixed)

- **Symptom (user-reported):** with the dual-source fix above applied, the rest
  of the app re-themed correctly in every mode, but the bottom tab bar (label
  tints + active highlight) always stayed light-themed — the app's "light
  buttons in a dark app".
- **Root cause:** SDK 58's expo-router no longer depends on
  `@react-navigation/*` — the package vendors a fork (`standard-navigation` +
  `@radix-ui/react-tabs` under `expo-router/build/react-navigation/`). Its tab
  bar reads `useTheme().colors` (`BottomTabBar` bg = `colors.card`, active
  tint = `colors.primary`, inactive = `colors.text` at 50/68% alpha). The app
  never provided a navigation theme, so the bar resolved against the fork's
  built-in light `DefaultTheme` regardless of the app scheme — a third,
  independent source next to the two `applyScheme` covers.
- **Disproven detour — "missing Babel rewrite in the Metro build":** an
  earlier read of the installed Hermes bundle concluded the NativeWind CSS
  classes were absent from the JS, i.e. the `react-native-css` Babel plugin
  had not rewritten the bundle and the tokens could never apply. Forensics
  disproved it:
  - the gradle-generated sourcemap contains 11 `react-native-css/src/components/*`
    wrapper references (rewritten output imports them);
  - a plain-JS export (`expo export --no-bytecode`) contains
    `StyleCollection.inject` — the compiled CSS *is* registered at runtime.
  The misleading evidence was raw string searches over Hermes bytecode; no
  pipeline fix was (or is) needed.
- **Fix:** new `src/nav-theme.ts` — `navLightTheme` / `navDarkTheme` spreading
  the fork's `DefaultTheme` / `DarkTheme` with the app tokens from
  `global.css` (light: primary `#2563EB`, card `#FFFFFF`, text `#0A0A0A`,
  border `#E5E5E5`, notification `#E7000B`; dark: primary `#5182EF`,
  background `#0A0A0A`, card `#171717`, text `#FAFAFA`, border `#2E2E2E`,
  notification `#FF6467`). The root `src/app/_layout.tsx` wraps the tree in
  the `ThemeProvider` exported by `expo-router` itself (SDK 58 public exports
  include `ThemeProvider`, `DefaultTheme`, `DarkTheme`, `useTheme`,
  `type Theme` — verified in `build/exports.d.ts` and the v58 docs, per the
  AGENTS.md rule), fed by `useAppScheme()`.
- **Verified on device:** the bar now follows the mode (see "Device
  verification").

### Theme: "Dark → System" left a mixed light/dark screen (found on device — fixed)

- **Symptom (user-reported):** with mode = Dark, tapping "Системная" produced
  a half-themed UI that persisted: the tab bar and palette went dark, but the
  CSS-token backgrounds (screen bg, cards) stayed light — "some backgrounds
  light, some dark", stuck until a restart.
- **Root cause:** in system mode `applyScheme` set the `react-native-css`
  observable to `null`. The `prefers-color-scheme` condition evaluates with
  **strict equality** (`value === get(colorScheme)` —
  `dist/commonjs/native/conditions/media-query.js`), so `null` matches neither
  `dark` nor `light`: the media query silently pinned the CSS layer to the
  light tokens until the next genuine OS appearance event — which on this
  device never came (system dark is set once and held,
  `mNightModeLocked=true`). The navigation theme (fed by `useAppScheme()`)
  resolved dark → the "something in the middle".
- **Fix:** system mode no longer writes `null` — it seeds the observable with
  the current system scheme. RN 0.88's `Appearance.getColorScheme()` reads the
  value live from native in "auto" mode (`Libraries/Utilities/Appearance.js`),
  so the seed is correct at that moment, and native appearance-change events
  keep it updated afterwards (if native is not ready yet and it returns
  `null`, the previous value is kept).
- **Verified on device:** the exact repro (Dark → System) now yields a
  uniform dark screen; the full matrix passes (see "Device verification").

### Login "hang" — a network-layer fault, not an app bug

- **Symptom (user-reported):** pressing "Войти" spun forever; the server never
  saw the request.
- **Diagnosis (device, adb):** logcat breadcrumbs showed `MNT-LOGIN
  before-fetch` and then nothing; the app's socket sat in `SYN_SENT` to
  `10.93.0.89:3000` **from the cellular source IP** (`10.180.61.213`, rmnet0)
  even though `wlan0` held a link route for the host's subnet
  (`10.93.0.64/27`). Plain `ping 10.93.0.89` from the device: 100% loss, while
  `ping -I wlan0` = 3/3 OK; host → device ping OK. `dumpsys connectivity`
  showed the Wi-Fi network (HomeSweetHome 2.4 GHz, RSSI −75) stuck in the
  `EXITING` state after a `svc wifi disable`/`enable` experiment, and the
  *active default network* was cellular — so all app traffic was routed over
  the data plan and black-holed. The user's VPN (the `tun0` interface) had
  the same effect while it was on.
- **Resolution:** no app change — a device reboot brought Wi-Fi back
  validated and as the default network (ping 4/4, ~20 ms), and the login
  worked normally (`before-fetch → after-fetch 226 ms → after-saveAuth →
  before/after-replace`; server log `POST /api/auth/login 200 in 76 ms`).
- **Robustness gap (hand-off, NOT fixed in this stage):** `request()` in
  `src/api/client.ts` has no fetch timeout — a black-holed network (as
  opposed to a refused connection) keeps the button "busy" forever. A
  follow-up stage should add an `AbortController` timeout that surfaces the
  existing `server_unreachable` error.

### Device verification (Galaxy A56, `R5GL33BX2PZ`, release APK, arm64)

Method: mobile-mcp for UI navigation + `adb` for logcat/screencap; theming
judged by pixel sampling (PNG → RGB) because the device's accessibility tree
is polluted by Samsung edge-panel overlays. Pixel markers: dark bg `#0a0a0a`,
dark card `#141416` / `#171717`, light bg `#ffffff` / `#f9fafb`, accent
`#2563eb`; tab-bar strip y ≈ 2161–2340.

- **Login (fresh install of the stage APK):** credentials typed via
  mobile-mcp, button tap; logcat breadcrumbs ran the full chain
  `before-fetch → after-fetch → MNT-SAVE setItemAsync start/done →
  after-saveAuth → before/after-replace`; server log `POST /api/auth/login 200
  in 76 ms`; the app navigated to Home.
- **Tab bar follows the theme** (the user-reported bug): light mode → bar
  `#ffffff`; dark mode → bar `#171717` (the dark `card` token); active and
  inactive tints from the same theme.
- **Theme matrix (Settings → Тема card, pixel-verified, dominant-histogram
  check for stray pixels):**

  | mode | screen bg | tab bar |
  |---|---|---|
  | Светлая (Light) | `#ffffff` | `#ffffff` |
  | Тёмная (Dark) | `#0a0a0a` | `#171717` |
  | Системная (OS = dark) | `#0a0a0a` | `#171717` |
  | **Dark → System (the reported repro)** | `#0a0a0a` | `#171717` |

- **Cold start with a saved mode:** force-stop + relaunch with Light saved →
  light from the first captured frame (no dark flash, no dark tab bar); the
  same check with Dark saved → uniform dark. The root layout gates content on
  the theme `ready` flag, so the first render already carries the resolved
  scheme.
- **Language row:** ru ⇄ en toggle re-renders the whole app live (observed
  mid-test: the Settings screen re-rendered Russian ↔ English instantly,
  including the theme card labels).
- **Stubs:** an unwired row (Личные данные) opens the native alert
  `Ментат` / `Скоро будет` (title + message + OK confirmed in the tree),
  dismisses cleanly, no navigation.
- **Final state left for the user:** logged in as `demo@mentat.local`,
  language Russian, theme Dark (the OS is dark too), final
  breadcrumb-free APK installed.
