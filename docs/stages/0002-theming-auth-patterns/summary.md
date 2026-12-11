# Stage 0002 — Final Report

**Completed:** 2026-12-11
**Status:** done — theming on both clients, gluestack-MCP auth patterns on mobile,
and the full forgot-password loop, verified in software and on a physical device.

## 1. What was delivered

### Theming (both clients)

- **Web** (`apps/next`): dark palette in `globals.css` (light on `:root`, dark under
  `@media (prefers-color-scheme: dark)`; explicit `html.light` / `html.dark`
  overrides + `color-scheme`); no-FOUC inline script in the root layout
  (`mentat_theme` from localStorage); `components/theme-provider.tsx` (resolved
  theme = stored choice ?? system, follows system changes while unset);
  two-state light/dark toggle in the `shell.tsx` topbar next to RU/EN.
- **Mobile** (`apps/expo`): `src/store/theme.ts` (zustand + `expo-secure-store`,
  `system | light | dark`, default `system`); root `_layout.tsx` gates on
  `themeReady` and feeds `mode` to `GluestackUIProvider`; Settings "Theme" card
  (System / Light / Dark) in the style of the Language card.

### Mobile auth screens (gluestack MCP patterns)

- Fetched via the gluestack MCP server (`get_pattern`, `styling: nativewind`,
  `tokens: shadcn`, `accent: #2563EB`, `appName: Mentat`): `sign-in`, `sign-up`,
  `forgot-password`. Saved as self-contained pattern files in
  `src/components/patterns/`; routes in `src/app/(auth)/` wire them to the app
  (`api.login` / `api.register` / `api.forgotPassword`, i18n via `useLocale`,
  navigation via expo-router).
- New deps via `npx expo install`: `lucide-react-native`, `expo-linear-gradient`.
- Apple / Google / passkey buttons kept as "coming soon" placeholders (no OAuth
  backend); demo-login hint kept on sign-in.
- New `(auth)/forgot-password` route: two-step (email → "Check your inbox" with
  masked address + 30 s resend countdown).

### Forgot-password backend + web pages

- `password_resets` table (token, TTL 15 min, `usedAt`) + drizzle migration
  `0001_awesome_supreme_intelligence.sql` (+ mobile `migrations.gen.ts` re-gen).
- `POST /api/auth/forgot-password`: always `202 {ok:true}` (enumeration-safe);
  reset link delivered by the `lib/email.ts` **stub — logged to the server
  console**; `devResetUrl` included outside production.
- `POST /api/auth/reset-password`: validates token + TTL, sets the new scrypt
  hash, marks the token used, **revokes all the user's sessions**.
- Web: `/forgot-password` and `/reset-password?token=…` pages; login links to
  forgot-password.

### i18n + docs

- ru/en keys in all four dictionaries (web + mobile): theme card, forgot/reset
  screens, `coming_soon`.
- `OPS.md`: `WEB_BASE_URL`, native-dep → dev-build note, release-build commands
  (arm64-only speedup), the `app.json` `apiRoutes` requirement, mobile-mcp
  device-testing workflow.

## 2. Verification

- `tsc --noEmit` clean in both apps; `expo lint` 0 issues; `next build` succeeds
  (all new routes in the output).
- Curl smoke test of the full loop: forgot → 202 + console link → reset with a
  fresh token → old password rejected, new one works, sessions gone; expired
  token → `400 reset_invalid`. 10/10 PASS.
- **Physical device (Galaxy A56 5G, Android 17):** release APK
  (`./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a`, 44 MB)
  installed via adb. Confirmed on device: all three pattern screens with motion,
  theme card re-themes the whole app and survives restart, forgot-password
  two-step + resend countdown. Device verification driven via
  `@mobilenext/mobile-mcp` (accessibility tree + screenshot pixel sampling).

## 3. Gotchas worth remembering

- **RN 0.88 `Appearance.setColorScheme` has no `"system"`** — the override
  vocabulary is `'light' | 'dark' | 'auto' | 'unspecified'`. Passing `"system"`
  stored the string as the *current* scheme: `useColorScheme()` returned
  `"system"` (→ light palette) while NativeWind kept the real system value
  (→ dark tokens) — white fields under white text. Map `"system"` → `"auto"`
  (fixed in `GluestackUIProvider`).
- **`web.output: "server"` breaks the Android release build** with
  nativewind/react-native-css 4.0.0-rc.1: Gradle's JS task also bundles the
  expo-router SSR manifest, where the `globalClassNamePolyfill` resolver
  hijacks `require("react-native")` into a proxy that circular-requires
  react-native-web → `Cannot read properties of undefined (reading 'default')`.
  Fix: `"extra": { "router": { "apiRoutes": false } }` in `app.json`
  (no `+api` routes / RSC in this app).
- **`expo prebuild` (SDK 58) wipes `android/` even without `--clean`** — the
  hand-added `android:usesCleartextTraffic="true"` must be re-added after every
  prebuild (required for the plain-HTTP dev server).
- Pattern screens mix two theme sources: hardcoded `usePalette()`
  (`useColorScheme()`) for bespoke colors + NativeWind tokens via className.
  They only stay in sync while the provider passes a valid scheme override —
  see the `setColorScheme` gotcha above.
- Long gradle builds: redirect output to a file, never pipe to `tail`
  (swallows output until completion); harness background shells die at timeout,
  so the dev server runs under `setsid nohup`.

## 4. Hand-offs

- **Email delivery** — `lib/email.ts` (`sendResetEmail`) is the swap point for a
  real provider (SMTP / Resend / SES); everything upstream/downstream works.
- **OAuth** — sign-in/sign-up Apple / Google / passkey buttons are placeholders
  ("coming soon"); need backends before wiring.
- **Reset link from the app** — opens in a browser today; consider
  `expo-web-browser` for an in-app flow.
- **Web auth pages** — plain CSS, not gluestack patterns; the mobile patterns
  double as the visual spec if we ever unify.
- **Release signing** — APK is signed with the debug keystore (sideload only);
  a real keystore is needed for distribution.
