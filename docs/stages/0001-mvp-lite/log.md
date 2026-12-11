# Stage 0001 — Execution Log

## Phase 0 — Monorepo scaffold

- Root: `/var/www/mentat`; `pnpm workspaces` + Turborepo.
- Packages: `@mentat/db`, `@mentat/ai`, `@mentat/tsconfig`; apps: `web` (Next.js), `mentat-mobile` (Expo).
- TypeScript `^5.9.0` in packages; the Expo template ships `~6.0.3` — both typecheck fine, kept as-is.

## Phase 1 — `packages/db`

- Drizzle + SQLite: `sqliteTable` schemas (users, tasks, money, food), drizzle-zod + Zod schemas, UUIDv7 ids.
- Shared package contains **schema only** (no driver) per the TZ.

## Phase 2 — `packages/ai`

- Vercel AI SDK **v7**: `parsePhrase` uses `generateText` with `output: Output.object({ schema })`
  (`generateObject` is deprecated in v7); the parsed result is in `result.output`, **not** `result.text`.
- `transcribe()` (base64 audio → text) is `atob`-based — no Node `Buffer`, keeps the package
  Node-free for the RN client.
- Server config: custom `baseURL` + `apiKey` (env `AI_BASE_URL`, `AI_MODEL`).

## Phase 3 — `apps/next` backend

- Hono API under `/api`: auth (register/login/logout, cookie session `mentat_session`),
  CRUD `tasks` / `money` / `food`, `/api/ai/parse`, sync (`PUT /api/sync`, `GET /api/sync/all`).
- **DB driver: `@libsql/client`** — the `better-sqlite3` prebuild segfaults in this environment
  and a source build produced no artifact (the TZ allows libsql). The whole data/auth layer is
  async; `db()` returns a Promise.
- DB file: `apps/next/data/mentat.db`.
- Demo account seeded: `demo@mentat.local` / `demo1234`.

## Phase 4 — `apps/next` web UI

- All sections: Tasks, Money, Food, AI input (text + voice via the Web Speech API), ru/en i18n, auth screens.
- Verified via curl: all endpoints return expected statuses/payloads.

## Phase 5 — `apps/expo` (Android app)

- Expo Router tabs: **Home** (AI text + voice input, today's stats), **Tasks** (filters,
  checkbox, inline edit), **Money** (types, amounts in cents), **Food** (kcal + macros),
  **Settings** (RU/EN, server URL, logout).
- **gluestack-ui v5** via `gluestack-ui init --use-pnpm` (creator API, `GluestackUIProvider`)
  + **NativeWind v5** (`nativewind@5.0.0-rc.2`, `react-native-css@4.0.0-rc.1`, Tailwind v4,
  CSS-first `src/global.css`).
- i18n persisted in `expo-secure-store`.
- **Voice:** `expo-audio` `useAudioRecorder` (HIGH_QUALITY preset) →
  `expo-file-system/legacy` `readAsStringAsync(..., { encoding: Base64 })` → `POST /api/ai/parse`.
- **Local-first data:** `drizzle-orm/expo-sqlite` (fully sync driver). Drizzle has no
  expo-sqlite migrator → custom runner: `apps/expo/scripts/gen-migrations.mjs`
  (`drizzle-kit generate` against the `@mentat/db` schema) → SQL embedded in
  `src/db/migrations.gen.ts`, applied on app start; local `outbox` table.
- **Sync engine:** `@react-native-community/netinfo` + 30 s interval; push outbox →
  `PUT /api/sync`; pull → `GET /api/sync/all`; last-write-wins by `updatedAt`
  (per the TZ, conflicts are not resolved).
- `SERVER_URL` from `EXPO_PUBLIC_SERVER_URL` (default `http://10.0.2.2:3000` — emulator-only).
- **Verification:** `tsc --noEmit` clean · `expo lint` 0 issues · `expo export --platform android`
  (6.6 MB Hermes bytecode) · `expo-doctor` 20/20 (added `expo-asset` peer for expo-audio;
  aligned `react-native-svg` via `expo install --fix`).
- **lightningcss pinned to 1.30.1** (root `pnpm-workspace.yaml` override + direct devDep in
  `apps/expo`) — `react-native-css@4.0.0-rc.1` crashes on newer lightningcss. pnpm quirk: the
  root override alone did not re-resolve the already-locked auto-installed peer; the direct
  devDep fixed the link.

## Phase 6 — Documentation

- Added an "Implementation notes (deviations from the TZ)" section to the original
  `plan-start.md` (§10): libsql driver, gluestack v5, migration approach, lightningcss pin,
  offline LWW, sync contract, Node version note. (Now superseded by this stage folder.)

## 2026-12-11 — Local Android build toolchain + APK on a real device

Goal: build the APK **on this server** (no sudo, no EAS cloud account).

### JDK / SDK setup

- No passwordless sudo → JDKs installed as tarballs:
  - Temurin **JDK 21** → `~/tools/jdk-21`
  - Temurin **JDK 17** → `~/tools/jdk-17` (needed later — see "build issue 1")
- The existing SDK (`/home/ubz/Android/Sdk`) was stale (platform-33, build-tools 30.0.3)
  and its `cmdline-tools` did not know API 37 → replaced `cmdline-tools/latest` with the
  current release from `dl.google.com` (build 13114758).
- `sdkmanager` (licenses were already accepted): installed `platforms;android-37.0`
  + `build-tools;37.0.0`. **NDK 27.1.12297006 intentionally skipped** — all RN/Expo modules
  ship prebuilt AARs, no native compilation needed.
- Env persisted in `~/.bashrc`: `ANDROID_HOME`, `JAVA_HOME`, `PATH`.

### `expo prebuild`

- `npx expo prebuild --platform android --no-install` → generated `apps/expo/android/`
  (package `com.anonymous.mentatmobile`; AGP 9.2.1, Gradle 9.4.1, compileSdk 37, RN 0.88.2).

### Build issue 1 — Java 17 toolchain

- The RN gradle plugin's `settings-plugin` (an **included build** from
  `@react-native/gradle-plugin`) compiles with a strict **Java 17 toolchain** and pulls in
  the foojay auto-download resolver, which times out (unreachable from this network).
- Setting `org.gradle.java.installations` in `android/gradle.properties` did **not** propagate
  to the included build (separate settings scope).
- **Fix:** run Gradle itself **on JDK 17** (the running JVM always satisfies the toolchain,
  no download). Additionally: both JDKs symlinked into `~/.sdkman/candidates/java/`
  (standard auto-detect location) and toolchain auto-download disabled
  (`org.gradle.java.installations.auto-download=false`) in the project and user
  `gradle.properties`.

### Build issue 2 — `react-android` AAR (288 MB)

- `react-android-0.88.2-debug.aar`: Maven Central 301-redirects to `repo.reactnative.dev`
  (Cloudflare front, R2 storage). From this server the connection is throttled to **~1 KB/s**
  (checked: per-connection cap, same speed over HTTP/1.1 & 2, IPv4 & IPv6, 4 parallel
  connections ~3.5 KB/s total). Full-download ETA ≈ 40 days.
- Found the artifact on the **Aliyun maven mirror**
  (`https://maven.aliyun.com/repository/public/...`) at ~6.5 MB/s: downloaded in ~45 s;
  **SHA-256 verified** against the official checksum (`289c6d0b...`).
- Placed into a local maven repo `~/m2-local` and wired **first** in the repository list via
  init scripts (`/var/tmp/gradle-home/init.d/local-repo.init.gradle` + `~/.gradle/init.d/`):
  `allprojects { repositories { maven { url = 'file:///home/ubz/m2-local' } } }`.
- **Gotcha:** an initial version of the init script also added the repo to
  `settings.pluginManagement` via a `settingsEvaluated` hook — that **broke plugin-repository
  inheritance for included builds** (`expo-module-gradle-plugin` then searched only the empty
  local repo and failed to find `kotlin.jvm`). The hook was removed; only `allprojects` is safe.
- Also raised HTTP timeouts in `gradle.properties` (connection 300 s, socket 1800 s) for
  other slow artifacts.
- **Result:** `BUILD SUCCESSFUL in 15m 2s` → `app-debug.apk` (267 MB, all 4 ABIs).

### Release variant (self-contained APK for a real device)

- The debug APK turned out to be a **dev client**: `assets/` contains only `app.config` —
  no JS bundle. It expects Metro at runtime. Decision: build **release** for device testing.
- Release needed `react-android-0.88.2-release.aar` (171 MB) → same Aliyun mirror, SHA-256 OK.
- **Bundle issue A:** `Error: Cannot find module 'babel-preset-expo'` — pnpm strict
  `node_modules`: the preset is a dependency of `expo`, not hoisted to the app root, so
  Metro (resolving from the project root) could not see it.
  **Fix:** `pnpm add -D babel-preset-expo@58.0.29 --filter mentat-mobile`.
- **Bundle issue B:** after fix A, the android bundle built fine (2535 modules) but the
  **"Exporting server"** step crashed: `react-native-css` → `react-native-web` under Node
  (`Cannot read properties of undefined (reading 'default')`). Root cause: the template
  `app.json` has `web.output: "server"`, so the CLI treats the project as having SSR API
  routes and `export:embed` exports them; the mobile app has no server routes at all.
  **Fix:** `react { extraPackagerArgs = ["--skip-server"] }` in `android/app/build.gradle`
  (the RN gradle plugin appends `extraPackagerArgs` to the CLI command line).
- **Server URL:** exported `EXPO_PUBLIC_SERVER_URL=http://10.93.0.89:3000` (the server's LAN
  IP; the phone sits in the same `10.93.0.0/27` subnet) at build time. Verified the string
  is present both in the generated bundle and in the packaged `assets/index.android.bundle`.
- **Cleartext traffic:** Android 9+ blocks `http://` by default. The debug variant already
  carried `android:usesCleartextTraffic="true"` from the RN template's
  `src/debug/AndroidManifest.xml` (that's why the first debug APK was already fine — verified
  with `aapt2 dump xmltree`); added the attribute to the **main** manifest as well, where it
  matters for release builds.
- `assembleRelease` → **`app-release.apk` (112 MB)**, signed with the template debug
  keystore (sideload only).

### adb / device

- `adb devices` was empty at first: no new USB device enumerated at all (the only
  "Jieli USB Composite Device" turned out to be a USB stick — mass storage + audio
  interfaces). After reconnecting: **Samsung Galaxy A56 (SM-A566B), Android 17**,
  serial `R5GL33BX2PZ`.
- `adb install -r app-release.apk` → **Success**; app launched (`pidof` shows the process).
- Phone on WiFi `10.93.0.77` (SSID ASUSIVAR, same `/27` as the server `10.93.0.89`).

### End-to-end verification (from the Next.js dev log, requests originating from the phone)

- `POST /api/auth/login` → **200**
- `GET /api/sync/all` → **200** (repeatedly — the app's sync engine)
- `PUT /api/sync` → **200** (outbox push)
- AI parse (earlier, via web): `POST /api/ai/parse` → **200** with 3 correct actions from one
  phrase (money 250 → 25000 cents purchase, food 320 kcal, task).

### Dev-server housekeeping

- `pnpm dev` (turbo) runs as a background process; Next.js listens on `0.0.0.0:3000`.
- Added `allowedDevOrigins: ["10.93.0.89", "10.0.2.2", "localhost", "127.0.0.1"]` to
  `apps/next/next.config.ts` — fixes the "Blocked cross-origin request to Next.js dev
  resource /_next/hmr" warning when the web app is opened by LAN IP.
