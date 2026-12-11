# Stage 0003 — Final Report

**Completed:** 2026-12-11

## 1. What was done

- **Mobile Settings rebuilt on the gluestack "settings" pattern** (fetched in
  build mode, single `get_pattern` call, stage-2 params: nativewind / shadcn
  tokens / accent `#2563EB` / appName Mentat). Saved to
  `src/components/patterns/settings.tsx`, wired in `src/app/(tabs)/settings.tsx`:
  profile card (name + email, letter avatar), theme 3-way card (System / Light
  / Dark → `useTheme`), language row (ru ⇄ en, endonym value), sign out
  (`clearAuth` + replace to `/`), version footer, and — as the agreed
  deviation from the task doc — the **server URL as a footer under the
  Support section** (info, not a dead link row).
- **Unwired pattern parts kept as visible stubs** (account rows, storage
  "Manage", all preference switches, support rows): rows render with full
  motion, tap → `Alert("Ментат", "Скоро будет")` — the stage-2 placeholder
  convention.
- **Language + theme switchers in auth-screen headers, both clients**:
  - mobile: new `src/components/auth-header.tsx` — RU/EN pill + two-state
    light/dark pill (sun ⇄ moon; "System" stays on the settings screen).
    Overlaid top-right on sign-in and forgot-password (their corner is free);
    sign-up got an optional `header?: ReactNode` prop so the controls sit in
    its own top bar right of the brand mark (no coverage).
  - web: `ThemeToggle` extracted to `components/theme-toggle.tsx` (shell
    topbar behaviour unchanged); new `components/auth-header.tsx` +
    `.auth-topbar` CSS rendered above the card on all four auth pages
    (`/login`, `/register`, `/forgot-password`, `/reset-password`).
- **i18n:** 21 new keys per locale in the expo dictionary; web reused existing
  keys.
- **Three pre-existing theme/app bugs found on device and fixed** (details in
  `log.md`):
  1. *Splash never released with a saved session* (since stage 0001):
     `loadAuth` now calls `markReady()` in both token branches.
  2. *Explicit Light/Dark never re-themed the UI* (since stage 0002): the
     app styles from two scheme sources that only moved on real OS events —
     `applyScheme()` now writes both `Appearance.setColorScheme()` and the
     `react-native-css` `colorScheme.set()` observable; new `useAppScheme()`
     hook (explicit mode, else RN `useColorScheme()`) replaced the stale
     `useColorScheme()` reads in the four patterns' `usePalette()` and the
     auth header.
  3. *Bottom tab bar stuck light in every mode* (since stage 0001): SDK 58's
     expo-router vendors its own navigation fork that reads
     `useTheme().colors`; no theme was ever provided, so the bar used the
     built-in light `DefaultTheme`. New `src/nav-theme.ts` (light/dark nav
     themes from the `global.css` tokens) + `expo-router`'s own
     `ThemeProvider` wrapping the tree in the root `_layout.tsx`.
  4. *"Dark → System" left a persistent mixed light/dark UI*: system mode
     wrote `null` into the CSS scheme observable, and the
     `prefers-color-scheme` media query compares with strict equality —
     `null` pinned the CSS layer to light tokens. System mode now seeds the
     observable with the live system scheme (`Appearance.getColorScheme()`
     reads native in "auto" mode).

## 2. Verification

- Static: `tsc --noEmit` clean in `apps/expo` and `apps/next`; `expo lint`
  0 problems; `next build` succeeds.
- Device (Galaxy A56, release APK arm64, mobile-mcp + adb + PNG pixel
  sampling; full record in `log.md` → "Device verification"):
  - login on device: breadcrumb chain `before-fetch → after-fetch →
    after-saveAuth → before/after-replace`, server `POST /api/auth/login 200`,
    navigation to Home;
  - theme matrix pixel-verified — Light: bg `#ffffff` / bar `#ffffff`;
    Dark and System (OS = dark): bg `#0a0a0a` / bar `#171717`; the reported
    **Dark → System repro now yields a uniform dark screen** (no mixed
    pixels in the dominant-color histogram);
  - tab bar follows the theme in all modes (the reported "always light"
    bug);
  - cold start with saved Light and saved Dark: correct scheme from the first
    frame, no flash;
  - language row re-renders the whole app live (ru ⇄ en);
  - stub rows open the `Ментат / Скоро будет` alert and dismiss cleanly.
- A user login "hang" during verification was diagnosed as a **network-layer
  fault** (device VPN `tun0` + a Wi-Fi network stuck `EXITING` after a
  `svc wifi` experiment → all app traffic routed over cellular and
  black-holed), not an app bug; after a reboot the same login completed in
  ~230 ms.

## 3. Gotchas worth remembering

- **SDK 58 expo-router dropped `@react-navigation`** — it vendors a fork
  (`standard-navigation` + `@radix-ui/react-tabs` under
  `expo-router/build/react-navigation/`). Anything that theming used to get
  for free from `@react-navigation` (a `ThemeProvider`) now has to be
  provided explicitly, and theming has **three** sources to keep in sync:
  RN `Appearance` (native widgets), the `react-native-css` scheme observable
  (CSS tokens), and the navigation theme (tab bar / navigators).
- The `react-native-css` `prefers-color-scheme` condition is **strict
  equality** on the observable — never write `null` into it; seed with a
  real `"light" | "dark"` value.
- Programmatic `Appearance.setColorScheme()` emits **no** JS change event on
  Android: `useColorScheme()` stays stale — always route through
  `useAppScheme()`.
- String-searching Hermes bytecode is unreliable for "is X in the bundle?"
  questions (the "missing Babel rewrite" false alarm). Check the gradle
  sourcemap or a `--no-bytecode` export instead.
- Samsung's accessibility tree on this device is polluted by edge-panel
  overlays — trust pixel sampling for theming checks.
- Release logcat: `console.log` lands on the `ReactNativeJS` tag; temporary
  breadcrumbs were stripped before the final build.

## 4. Hand-offs

- **`src/api/client.ts` `request()` has no fetch timeout** — a black-holed
  network (not a refused connection) leaves login "busy" forever (this is
  exactly what the user's "hang" looked like). Add an `AbortController`
  timeout surfacing the existing `server_unreachable` error in a follow-up
  stage.
- The stubbed Settings rows (account / storage / preferences / support) are
  the surface for future feature stages; the `Data` / `Actions` contract on
  `src/components/patterns/settings.tsx` is the wiring point.
- Web and mobile both persist theme + language now; a later cross-device
  sync stage can lift them into the account record (`/api/sync/all` already
  carries user data).
