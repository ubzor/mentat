# Stage 0001 — Final Report

**Completed:** 2026-12-11
**Status:** done — the MVP Lite PoC works end to end: backend, web UI, and the Android app
installed on a real device and syncing.

## 1. What was delivered

### Monorepo — `/var/www/mentat` (pnpm workspaces + Turborepo)

- `apps/next` — Next.js 16 (App Router, TS, Turbopack): web UI + Hono API
- `apps/expo` — Expo SDK 58 / React Native 0.88.2 Android app (Expo Router)
- `packages/db` — Drizzle + SQLite shared schema, drizzle-zod / Zod schemas, UUIDv7
- `packages/ai` — Vercel AI SDK v7: `parsePhrase` (text → actions), `transcribe` (audio → text)
- `packages/tsconfig` — shared TS config

### Backend (`apps/next`, `/api`)

- **Auth:** register / login / logout, cookie session (`mentat_session`); demo account
  `demo@mentat.local` / `demo1234`.
- **CRUD:** `/api/tasks`, `/api/money`, `/api/food` — per user.
- **AI:** `/api/ai/parse` (text → typed actions with preview), `/api/ai/transcribe`
  (base64 audio → text; blocked on an ASR endpoint — see hand-offs).
- **Sync:** `PUT /api/sync` (upserts/deletes from the client outbox), `GET /api/sync/all`.
- SQLite via `@libsql/client`, DB file `apps/next/data/mentat.db`; the whole data/auth
  layer is async.

### Web UI (`apps/next`)

- Tasks / Money / Food sections, AI input (text + voice via the Web Speech API),
  ru/en i18n, auth screens.

### Android app (`apps/expo`)

- Tabs: **Home** (AI text + voice input, today's stats), **Tasks** (filters, checkbox,
  inline edit), **Money** (types, cents), **Food** (kcal + macros), **Settings**
  (language, server URL, logout).
- gluestack-ui v5 + NativeWind v5 (CSS-first `global.css`).
- **Local-first:** `expo-sqlite` (drizzle, sync driver) + custom migration runner
  (`scripts/gen-migrations.mjs` → `src/db/migrations.gen.ts`) + local outbox;
  sync on connectivity (netinfo) + 30 s interval; last-write-wins by `updatedAt`.
- i18n persisted in `expo-secure-store`.
- **APK:** `app-release.apk` (112 MB, JS embedded, `SERVER_URL=http://10.93.0.89:3000`
  baked in at build time) — built locally on the server, installed via adb on a
  **Samsung Galaxy A56 (Android 17)**.

## 2. Key decisions

| Decision | Reason |
|---|---|
| `@libsql/client` instead of `better-sqlite3` | prebuild segfaults in this environment; the TZ allows libsql |
| AI SDK v7: `generateText` + `Output.object` | `generateObject` deprecated in v7; result lives in `result.output` |
| Custom client migration runner | drizzle has no `expo-sqlite` migrator |
| lightningcss pinned to 1.30.1 | `react-native-css@4.0.0-rc.1` crashes on newer versions |
| Release APK for device testing | debug is a dev client (no JS bundle, needs Metro at runtime) |
| `--skip-server` in the JS bundle step | template `web.output: "server"` triggers a broken SSR export with NativeWind |
| Local maven mirror `~/m2-local` + Aliyun downloads | `repo.reactnative.dev` is throttled to ~1 KB/s from this server |
| Gradle runs on JDK 17 | the RN plugin's settings-plugin needs a 17 toolchain; foojay auto-download unreachable |

## 3. Verification

- `packages` / `apps/expo`: `tsc --noEmit` clean; `expo lint` 0 issues;
  `expo export --platform android` OK (6.6 MB Hermes bytecode); `expo-doctor` **20/20**.
- Backend: all `/api` endpoints verified via curl (auth, CRUD ×3, AI parse → 200 with
  3 correct actions for a sample phrase, sync endpoints 200).
- Android: `assembleDebug` successful (15 m 2 s, cold cache); `assembleRelease` successful
  (~18 m); release APK's embedded bundle contains the server URL (grepped in the APK).
- Device: `adb install -r` → Success; app process running; **from the phone** —
  `POST /api/auth/login` 200, `GET /api/sync/all` 200, `PUT /api/sync` 200
  (observed in the Next.js dev log).
- AI live end-to-end: phrase → 3 correctly typed actions (money 250 → 25000 cents
  purchase, food 320 kcal, task).

## 4. Gotchas worth remembering

- **RN gradle plugin → Java 17 toolchain:** its `settings-plugin` is an included build with
  a strict toolchain and an unreachable foojay downloader. Solution: run Gradle on a local
  JDK 17 (or expose local JDKs via `org.gradle.java.installations` / `~/.sdkman/candidates/java/`
  symlinks and disable auto-download).
- **react-android AARs** (288 MB debug / 171 MB release) are served from
  `repo.reactnative.dev` — throttled to ~1 KB/s here. Download from
  `maven.aliyun.com/repository/public`, verify SHA-256, keep in `~/m2-local`
  (wired first via init scripts).
- **Init scripts:** never touch `settings.pluginManagement` from an init.d script —
  it breaks plugin-repository inheritance for included builds. `allprojects` only.
- **pnpm strict node_modules:** `babel-preset-expo` must be a direct devDependency of the
  Expo app, or Metro can't resolve it.
- **Expo `export:embed` + `web.output: "server"`** (template default) exports SSR API routes
  and crashes with NativeWind — disable with `--skip-server` (`extraPackagerArgs`).
- **Android 9+ cleartext:** the debug variant gets `usesCleartextTraffic` from the template's
  `src/debug/AndroidManifest.xml`; release needs it in the main manifest.
- **`10.0.2.2`** is an emulator-only alias; real devices need the server's LAN IP, baked in
  at build time via `EXPO_PUBLIC_SERVER_URL`.
- **Disk:** `/home` is nearly full → `GRADLE_USER_HOME=/var/tmp/gradle-home`.

## 5. Hand-offs to future stages

- **Voice input:** the AI server (vLLM @ `ai2.tfl.su`) has **no** `/v1/audio/transcriptions`
  (404). A separate ASR endpoint is required; `WHISPER_MODEL` is empty in
  `apps/next/.env.local`. Until then the voice button returns `502 ai_error`.
  (Text AI input works.)
- **EAS cloud builds** as an alternative to local builds: `apps/expo/eas.json` profiles are
  ready (development / preview / production); needs a free expo.dev account + `eas login`.
- **git:** the repository is not initialized yet (owner is preparing it); a `.gitignore`
  for `node_modules/`, build artifacts, `.env*` is needed.
- **Node v22.12.0** vs Expo's recommended ≥ 22.13 — everything works, optional upgrade.
- **Release APK** is signed with the debug keystore — sideload only.
- **Dev server** currently runs as an agent background process (`pnpm dev`); after a server
  reboot it must be restarted, or made permanent (systemd / pm2).
- `apps/expo/android/` contains local-only edits (`build.gradle`: `--skip-server`, toolchain
  properties; main manifest: cleartext) — they will be lost on `prebuild --clean`;
  re-apply per `docs/OPS.md`.
