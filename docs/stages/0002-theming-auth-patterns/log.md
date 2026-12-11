# Stage 0002 — Execution Log

> Live log. Append while working: what was done, key decisions, gotchas.
> Keep it factual and reproducible: commands, file paths, versions, results.

## 2026-12-11

- Stage opened after stage 0001 (MVP Lite, done 2026-12-11).
- Recon: web `globals.css` is light-only (CSS vars on `:root`); mobile
  `global.css` already ships light + `@media (prefers-color-scheme: dark)`
  tokens (NativeWind maps the media query to `Appearance.getColorScheme()`),
  and `GluestackUIProvider` already accepts a `mode` prop calling
  `Appearance.setColorScheme(mode)` — it was just never fed a value.
- gluestack MCP: `search_patterns(category: authentication)` → `sign-in`,
  `sign-up`, `forgot-password` (all free; account tier Hobby). Fetched with
  `format: prompt`, `styling: nativewind`, `tokens: shadcn`, `accent: #2563EB`,
  `appName: Mentat`. Patterns are plain RN + NativeWind + Reanimated 4 +
  lucide icons; no UI kit required. Deps missing in `apps/expo`:
  `lucide-react-native`, `expo-linear-gradient` (reanimated 4.7.1, worklets
  0.13.0, svg 15.16, safe-area-context 5.6.1 already present;
  `react-native-worklets/plugin` already last in `babel.config.js`).
- Backend recon: no email infrastructure at all (no SMTP/provider anywhere);
  auth = scrypt + session tokens (`lib/auth.ts`, `lib/password.ts`);
  server auto-applies `packages/db/src/migrations` on startup (`lib/db.ts`),
  mobile re-embeds SQL via `scripts/gen-migrations.mjs` (`pnpm migrations`).
- Decisions (user-confirmed): web toggle is **two-state** (light/dark, first
  visit = system); reset link goes **to the server console** for now
  (`sendResetEmail` stub); **full loop** includes web `/reset-password` page +
  endpoint; sign-in pattern's Apple/Google/passkey buttons **kept** as
  "coming soon" placeholders.

### Theme (both clients)

- Mobile: `src/store/theme.ts` (zustand + SecureStore key `mentat_theme`),
  `_layout.tsx` gates rendering on `themeReady` and passes `mode` to
  `GluestackUIProvider` (it already called `Appearance.setColorScheme(mode)`),
  settings screen got a 3-option "Theme" card (system/light/dark).
- Web: dark palette in `globals.css` (`:root:not([data-theme])` under the dark
  media query + explicit `html[data-theme="light|dark"]` overrides +
  `color-scheme`); `components/theme-provider.tsx` (localStorage `mentat_theme`,
  `useLayoutEffect` re-apply for dev StrictMode per Next 16.5.1 docs); root
  layout has `suppressHydrationWarning` + a `<head>` inline no-FOUC script
  (documented approach, verified in `next/dist/docs/app/guides/preventing-flash-before-hydration.md`);
  `ThemeToggle` (sun/moon) in `components/shell.tsx` topbar.

### Auth patterns (gluestack MCP)

- Fetched `sign-in`, `sign-up`, `forgot-password` (format code, nativewind,
  shadcn tokens, accent `#2563EB`). MCP quirk: results arrive as character
  arrays in `execute` — `r.join("")`; code sits in a ` ```tsx ` fence after 3
  header lines. Saved to `src/components/patterns/{sign-in,sign-up,forgot-password}.tsx`.
- Adaptations: `NativeWind.useColorScheme` (deprecated in nativewind
  5.0.0-rc.2) → `useColorScheme` from `react-native` (respects the Appearance
  override the theme store drives); copy via `useLocale()`; OAuth/passkey →
  `Alert.alert(app_name, coming_soon)` (no gluestack UI kit in the app, so no
  toasts); sign-up SAMPLE emptied (routes pass `data={{name:"",email:"",password:""}}`),
  terms checkbox dropped (no ToS in the app), 4-rule meter kept as *hints* with
  `STRONG_ENOUGH = 1` (only the 6+ char rule gates, matching the server).
- New deps via `npx expo install`: `lucide-react-native ^1.90.0`,
  `expo-linear-gradient ~58.0.4` (native module → dev build required, not Expo Go).
- Routes: `(auth)/login.tsx`, `(auth)/register.tsx`, new `(auth)/forgot-password.tsx`
  wire `on.*` to `api.*`, translate `body.error` keys via `t(key)` fallback
  `t("server_unreachable")`, wait 700 ms after success for the button's "done"
  tick before `router.replace("/")`. `api/client.ts` gained `forgotPassword` +
  `resetPassword`.
- Lint: `expo lint` flagged 20 × `react-hooks/immutability` (the
  React-compiler rule doesn't know reanimated SharedValue mutation is a
  designed idiom) → rule disabled for `src/components/patterns/**` only in
  `eslint.config.js`; 6 unused-var warnings removed (kit `useSynced` never
  used, `LINK_MINUTES`, two `usePalette()` locals).

### Backend — forgot/reset loop

- `packages/db`: new `passwordResets` table (id, user_id, opaque hex token,
  expires_at, used_at, created_at) + types; `pnpm db:generate` →
  `migrations/0001_awesome_supreme_intelligence.sql`; web auto-applies it on
  startup (`lib/db.ts`); mobile `schema-client.ts` re-exports tables
  selectively, and resets are server-side credentials, so the mobile local
  schema intentionally does **not** get the table (`pnpm --filter
  mentat-mobile migrations` → "No schema changes", 1 migration).
- `lib/email.ts` — `sendResetEmail` console stub (no email infra exists).
- `POST /api/auth/forgot-password` — zod, always `202 {ok:true}`
  (anti-enumeration); supersedes the user's unused rows; token
  `randomBytes(32).hex`, TTL 15 min; link = `WEB_BASE_URL`
  (default `http://localhost:3000`) + `/reset-password?token=…`; outside
  production the link is echoed as `devResetUrl`.
- `POST /api/auth/reset-password` — one stable `400 reset_invalid` for
  unknown/used/expired; updates hash, marks `used_at`, and **deletes all the
  user's sessions**; `400 invalid_body` on short password.
- `.env.example` + `docs/OPS.md` updated (`WEB_BASE_URL`, stub limitation,
  linear-gradient dev-build note).

### Web pages

- `app/forgot-password/page.tsx` — email → "sent" state with masked address;
  shows `devResetUrl` as a link when present (absent in production).
- `app/reset-password/page.tsx` — `<Suspense>` + `useSearchParams`; missing
  token → disabled form with `reset_invalid`; success → "sign in now".
- `app/login/page.tsx` — "Forgot password?" link (new `.auth-forgot` CSS);
  new `.auth-sent-body` / `.auth-dev-link` styles; i18n `back_to_login` added
  (ru/en).

### Verification

- `tsc --noEmit`: 0 errors in both apps. `expo lint`: 0 problems.
- `next build`: ✓ (routes `/forgot-password`, `/reset-password`,
  `/api/auth/forgot-password`, `/api/auth/reset-password` in the output).
- Curl smoke test (fresh user, demo account untouched) — 10/10 PASS:
  register 201 → forgot 202 + devResetUrl → unknown email 202 w/o link →
  reset 200 → login new pw 200 → login old pw 401 → old session 401 (revoked)
  → token reuse 400 reset_invalid → short pw 400 invalid_body.
  Email stub confirmed in server log; smoke user deleted afterwards.
- SSR check: `/reset-password?token=abc` renders the form (h1 "Новый пароль"),
  `/reset-password` without token renders `reset_invalid` server-side.

### Gotchas

- Pattern `sign-up.tsx` line 319 shipped with `…) ] }` — the array `]` closed
  **before** the inner object `}` (should be `…) } ]`); TS1005 "',' expected"
  at the `]`. A first "fix" adding a `)` made it worse; a bracket/paren balance
  scan (`/tmp/opencode/balance.mjs`) revealed the missing `}`.
- The harness stops background shell commands at their timeout (exit 143):
  `pnpm dev` started as a background shell died after ~2 min. Restarted
  detached: `setsid nohup pnpm dev > /tmp/opencode/dev-server.log 2>&1 &`.
- **Device build:** on SDK 58, `npx expo prebuild --platform android`
  *without* `--clean` still wipes the generated code (logged "Clearing
  android"; removed the `android/app/build/` cache and the hand-added
  `android:usesCleartextTraffic="true"` from the manifest). Restored the
  cleartext flag (required for `http://10.93.0.89:3000`). Gradle toolchain
  config survives because it lives in `~/.gradle/gradle.properties` (global),
  not in the wiped `android/gradle.properties`. Rebuild with
  `-PreactNativeArchitectures=arm64-v8a` (device-only; ~4x less native
  compilation, APK 44 MB instead of 112 MB).
- **SSR export bug (blocked the release build):** Gradle's
  `createBundleReleaseJsAndAssets` runs `expo export:embed`, which — because
  `app.json` has `"web": { "output": "server" }` (expo-router template
  default, so `isApiRoutesEnabled()` = true) — also bundles the
  expo-router SSR manifest (`Exporting server`, platform web via
  `exportStandaloneServerAsync`). There, nativewind's `globalClassNamePolyfill`
  resolver (react-native-css 4.0.0-rc.1) hijacks `require("react-native")`
  into the react-native-css component proxy, which resolves to
  react-native-web on the web platform → circular require
  (proxy → react-native-web/Animated → proxy) →
  `TypeError: Cannot read properties of undefined (reading 'default')`.
  The Android bundle itself was fine; only the SSR step crashed. Fix:
  `"extra": { "router": { "apiRoutes": false } }` in `app.json` (documented
  switch — the app has no `+api` routes / RSC). Repro loop: run
  `node <@expo/cli>/build/src/index.js export:embed --platform android
  --entry-file node_modules/expo-router/entry.js …` directly, or watch the
  `Exporting server` line in the Gradle log.
- **Theme desync on device (user-reported, fixed):** on the real A56 the
  pattern screens rendered white input fields and a light HeaderBand while
  the text was white — the hardcoded `usePalette()` (driven by
  `useColorScheme()`) resolved *light* while NativeWind's CSS tokens
  (`text-foreground`, `bg-background`) resolved *dark*. Root cause: the
  theme store's default mode is `"system"`, and `GluestackUIProvider` passed
  it straight to `Appearance.setColorScheme("system")` — but RN 0.88's
  `ColorSchemeOverride` is `'light' | 'dark' | 'auto' | 'unspecified'` (no
  `"system"`), and `setColorScheme` stores any non-`auto` value verbatim as
  the *current* scheme. So `useColorScheme()` returned the string `"system"`
  (`"system" === "dark"` → false → light palette), while NativeWind's scheme
  observable only reacts to native `appearanceChanged` events (a
  programmatic `setColorScheme` emits no JS `change`) and kept the real
  system value (`"dark"`) → the two theme systems desynced. Fix in
  `src/components/ui/gluestack-ui-provider/index.tsx`: map `"system"` →
  `"auto"` (RN's documented "follow the system" override). Rebuilt the arm64
  release APK, reinstalled, verified on device (user-confirmed). The web
  provider was already correct — it branches on `mode !== "system"` and uses
  a `prefers-color-scheme` media query.
- **Device verification tooling:** `@mobilenext/mobile-mcp` added to
  `~/.config/opencode/opencode.json` → `mcp.servers["mobile-mcp"]`
  (telemetry off; requires an OpenCode restart to load). It drives the A56
  over adb: `mobile_list_elements_on_screen` returns the accessibility tree
  with refs/coords/labels (usable by this model, which has no image input),
  `mobile_batch_commands` chains tap/type/delay, and
  `mobile_save_screenshot` + the PNG pixel sampler in
  `/tmp/opencode/png-sample.js` can assert exact rendered colours. Device id
  = the adb serial (`R5GL33BX2PZ`); it must be passed to every call.
- **Final device verification (release APK on Galaxy A56 5G, Android 17):**
  `npx expo prebuild --platform android` → restored
  `android:usesCleartextTraffic="true"` →
  `./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a`
  (44 MB, arm64-only) → `adb install -r`. Verified on the physical device via
  mobile-mcp + user: sign-in / sign-up / forgot-password render the gluestack
  patterns with motion; the Theme card (System / Light / Dark) re-themes the
  whole app incl. the auth screens and survives restart; the theme-desync fix
  confirmed (fields + HeaderBand dark, text white, in system-dark mode).
  All stage 0002 acceptance criteria pass on device. Stage closed.
