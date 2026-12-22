# Mentat — Operations Runbook

## Backend + web + ASR

- **Start (detached):** `cd /var/www/mentat && setsid nohup pnpm dev > /tmp/mentat-dev.log 2>&1 &`
  (2026-12-15: the agent's plain background-shell `pnpm dev` dies on
  the shell command's timeout and takes the backend + ASR down with
  it — run it detached; logs in `/tmp/mentat-dev.log`).
  (Turborepo; starts **two** services in parallel:
  - `web` — Next.js dev server on port 3000, listens on `0.0.0.0`
  - `@mentat/asr` (`packages/asr/scripts/start.sh`) — the local GigaAM
    streaming ASR server on port 8100 (model loaded at startup, ~5 s on
    CPU). Ctrl+C at the root stops both.)
- **Web UI:** `http://10.93.0.89:3000` (LAN) or `http://localhost:3000`
- **ASR (stage 0016 pt.2, TEMPORARY): cloud GigaAM v3 via polza.ai,
  non-streaming.** Voice path: app mic → PCM16 16 kHz mono accumulated
  in memory → on stop assembled into a WAV (base64) →
  `POST /api/ai/transcribe` (the backend sends the file to
  `ASR_API_BASE_URL/audio/transcriptions`) → final text →
  `POST /api/ai/parse` (LLM) → actions. There are NO live partials
  anymore (the user bubble shows «Говорите…» + a blinking caret until the
  final text arrives).
- **ASR server (local, kept running but UNUSED by the app while the
  temporary cloud path is active):** `http://10.93.0.89:8100` (WS
  endpoint `/stream`, health `GET /health`). Source:
  `/var/www/gigaam/asr_server.py` (note: the GigaAM checkout was renamed
  from `/var/www/gigiaam` on 2026-12-14, stage 0010). The stage-0010
  streaming path (app mic → PCM16 over WS → GigaAM `v4_rnnt` streaming →
  final text) is restored by commenting the three `ASR_API_*` lines out
  of `apps/next/.env.local` + re-adding the WebSocket code (in git
  history).
- **Demo login:** `demo@mentat.local` / `demo1234`
- **DB:** `apps/next/data/mentat.db` (SQLite via `@libsql/client`)
- **Server env:** `apps/next/.env.local`
  - `AI_BASE_URL=https://ai.tfl.su/v1` — https-only; vLLM, chat model only, **no audio endpoint**.
    (2026-12-14: `https://ai2.tfl.su/v1` started returning 502 on every path — the
    upstream vLLM is down. The live host `ai.tfl.su` (same IP 94.232.64.226) accepts
    the same `AI_API_KEY`; verify with `curl -H "Authorization: Bearer $AI_API_KEY"
    https://ai.tfl.su/v1/models`.)
  - `AI_MODEL=qwen3.8-27b` (the only model served by the live host as of 2026-12-14;
    previously `qwen4-35b-a3b` on `ai2.tfl.su`)
  - `WHISPER_MODEL=` — empty; the old Whisper path (`POST /api/ai/transcribe`) is
    dead code now, superseded by local GigaAM (stage 0010)
  - `ASR_PUBLIC_URL=ws://10.93.0.89:8100` — returned to the app by
    `GET /api/ai/asr` (LAN address of the ASR server)
  - `ASR_INTERNAL_URL=http://127.0.0.1:8100` — used by the backend's health probe
    (same endpoint answers 503 `asr_unavailable` while the server is down)
  - Knobs consumed by `asr_server.py` itself (env of the Python process,
    defaults work on this box): `ASR_HOST=0.0.0.0`, `ASR_PORT=8100`,
    `ASR_MODEL=v4_rnnt`, `ASR_CONTEXT_MS=160` (160/320/640),
    `ASR_BACKEND_URL=http://127.0.0.1:3000` (token verification via `/api/me`),
    `ASR_MAX_SECONDS=600`
  - `WEB_BASE_URL=http://localhost:3000` — base URL baked into password-reset
    links (`/api/auth/forgot-password` returns the link as `devResetUrl` outside
    production so the loop is testable; in production it must point at the public
    web URL)
  - `GOOGLE_CLIENT_ID_WEB=944130515196-lq5c8b0d501m4kn4f9ahj4fal9837c9v.apps.googleusercontent.com`
    (stage 0022) — the WEB OAuth client of Google Cloud project `mentat-518017`.
    `POST /api/auth/google` verifies the mobile client's ID token against it.
    The app bakes the same value as `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (see the
    build command below) so the ID token's `aud` matches. (A separate ANDROID
    OAuth client — `944130515196-5m9hdo0db8kkd67nbntgulfu2lqt2vgh.apps.googleusercontent.com`,
    package `com.anonymous.mentatmobile` + signing-cert SHA-1
    `5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25` — is matched
    on-device by Play Services and never sent to the backend.)
    ⚠ The registered SHA-1 is that of `apps/expo/android/app/debug.keystore`
    (the Expo-template keystore the release build is signed with —
    `signingConfigs.debug`). NOT the machine's `~/.android/debug.keystore`
    (`84:85:DC:…`) — registering the wrong one makes Google token exchange
    fail silently after the account picker (stage 0022 incident).
    Check with: `keytool -list -v -keystore apps/expo/android/app/debug.keystore -storepass android | grep SHA1`
    and `apksigner verify --print-certs <apk>`.

## Production hosting (Vercel + Turso)

(2026-12-22: migration off the LAN box to permanent internet hosting.)

- **Host:** Vercel Hobby (free, non-commercial). Repo `github.com/ubzor/mentat`,
  Root Directory `apps/next` (pnpm workspaces install at the repo root),
  region `iad1` (Vercel default — the fra1 setting did not stick; fine,
  iad1 ↔ Turso `aws-eu-west-1` ≈ 70 ms). URL: `https://mentat-kl34.vercel.app`
- **DB:** Turso Free plan, database `mentat`, region `fra`.
  Client: `@libsql/client` with `TURSO_URL` (libsql://…) + `TURSO_AUTH_TOKEN`.
  Free tier: 5 GB storage / 10 M rows written per month — huge headroom.
- **Env vars set on Vercel (Production + Preview):**
  - `TURSO_URL`, `TURSO_AUTH_TOKEN`
  - `AI_BASE_URL=https://ai.tfl.su/v1`, `AI_API_KEY`, `AI_MODEL=qwen3.8-27b`
  - `ASR_API_BASE_URL=https://polza.ai/api/v1`, `ASR_API_KEY`, `ASR_MODEL=ai-sage/gigaam-v3`
  - `WEB_BASE_URL=https://mentat-kl34.vercel.app` (password-reset links)
  - `GOOGLE_CLIENT_ID_WEB`, `NEXT_PUBLIC_GOOGLE_CLIENT_ID_WEB`
  - NOT set: `DATABASE_FILE`, `DEMO_USER_*` (dev-only seed),
    `ASR_PUBLIC_URL`/`ASR_INTERNAL_URL` (dead local-streaming path).
- **Build command (Vercel project settings):**
  `next build && node scripts/migrate.mjs`
  Migrations run at BUILD time, not request time, because the serverless
  bundle does not ship `packages/db/src/migrations/*.sql` and concurrently
  starting function instances would race the migrator. Failing migration =
  red deploy. Local dev is unaffected (file DB migrates at startup).
- **Data migration (done once):** local `apps/next/data/mentat.db` was
  dumped with `sqlite3 … ".dump"` and its INSERTs replayed onto the fresh
  Turso DB via `node scripts/import-dump.mjs /tmp/mentat-dump.sql`
  (DDL and `__drizzle_migrations` rows skipped — schema + migration
  records come from `migrate.mjs`). The dump contains personal data:
  keep it out of the repo, delete after use.
- **App → backend URL:** the Android app reads `EXPO_PUBLIC_SERVER_URL`
  at APK build time (default `http://10.0.2.2:3000`). Production APKs are
  built with `EXPO_PUBLIC_SERVER_URL=https://mentat-kl34.vercel.app`.
  The web UI is same-origin, so no client config is needed there.
- **Keep-alive (Hobby cold-start mitigation, added 2026-12-22):** Vercel
  Hobby intermittently fails to instantiate a cold function instance — the
  request then queues ~212 s and dies WITHOUT any response (curl HTTP 000),
  while functions with a warm instance answer in <3 s. Each Next.js route
  handler is its OWN function, so warming one route warms nothing else.
  `scripts/vercel-keepalive.sh` pings all 15 API paths every 180 s from this
  box so no function ever scales to zero. Run detached (same pattern as the
  dev stack): `setsid nohup bash scripts/vercel-keepalive.sh >/tmp/mentat-keepalive.log 2>&1 &`
  Log: `/tmp/mentat-keepalive.log`. First-ever ping of a path takes 20–25 s
  (instantiation); afterwards everything is <3 s.
- **Known Vercel-Hobby limitations for this app:**
  - Function request-body limit **4.5 MB** — `POST /api/ai/transcribe`
    takes base64 WAV (~43 KB/s of audio) → recordings longer than ~2 min
    return 413. Fix later: record WebM/Opus on the app side.
  - Outbound email is still a console stub (`lib/email.ts`) — reset links
    are visible in Vercel function logs only. Real provider (Resend) later.
  - Function max duration 300 s — enough for the current LLM/ASR calls.
- **Web Google login (revised 2026-12-22):** NOT the GIS iframe button
  anymore — its popup is blocked by the user's browsers (Firefox AND
  Chrome: "[GSI_LOGGER]: Failed to open popup window"), origin
  registration included. Now the classic IMPLICIT flow: button click →
  full-page redirect to `accounts.google.com/o/oauth2/v2/auth`
  (`response_type=id_token`, `redirect_uri=<origin>/login`) → user picks
  the account on Google's page → redirect back to `/login#id_token=<JWT>`
  (the fragment never reaches the server over HTTP) → the login page
  strips it from the URL and POSTs it to `/api/auth/google` (same endpoint
  as mobile). Requires the origin in the WEB client's "Authorized
  JavaScript origins" in Google Console (`https://mentat-kl34.vercel.app`
  — added 2026-12-22). If Google answers `redirect_uri_mismatch`, also
  register the full URL `https://mentat-kl34.vercel.app/login` under
  "Authorized redirect URIs". Mobile (native Play Services sign-in,
  configured with the SAME web client id via `webClientId`) is
  unaffected. FRAGMENT FORMAT TRAP (hit in prod 2026-12-22 — web Google
  login silently did nothing after the account pick): Google returns the
  implicit-flow fragment as `#iss=https://accounts.google.com&id_token=<JWT>`
  — the `iss` parameter comes FIRST, so `hash.startsWith("#id_token=")`
  is FALSE and no branch of the login page's mount effect fires (no
  POST, no toast, the page just sits on /login with the fragment
  stripped). The login page therefore parses the WHOLE fragment with
  `new URLSearchParams(hash.slice(1))` and reads `id_token` / `error` by
  name. HYDRATION TRAP (fixed after the first implicit-flow deploy
  shipped a dead button): SSR has no `window.location`, so it renders
  `href="#"`; React's hydration compares but NEVER re-patches a mismatched
  `href`/`src` attribute (browsers normalize those URLs — the diff is
  recorded in `serverDifferences` and silently ignored, verified in
  react-dom 19.3.1 `hydrateSanitizedAttribute`; no console output). So
  `components/google-button.tsx` renders the slot WITHOUT the anchor in
  SSR and sets the real URL in `useEffect` after mount — the anchor is
  then created by the normal update path, which DOES set attributes. If
  you ever see "button click appends # and nothing else" again, that's
  this trap. NONCE REQUIRED (Google policy, hit in prod 2026-12-22):
  requests with `response_type=id_token` MUST include a `nonce` parameter
  — without it Google answers 400 invalid_request "Nonce required for
  response_type id_token". The button generates a random nonce when it
  renders (lib/google-oauth.ts), stores it in localStorage and sends it
  in the authorization URL; Google returns it in the ID token's `nonce`
  claim and the login page verifies it BEFORE POSTing the token (this
  also rejects a replayed/captured token).
- **Secrets in this file / shell commands:** note that the agent's
  execution layer redacts known secrets (values from `.env.local`) inside
  shell command strings — `curl` commands with `demo1234` inline literally
  send `***` (observed 2026-12-22; caused a false "login broken" alarm).
  Assemble passwords from parts or read the token from a response file.

## Android app

- Package: `com.anonymous.mentatmobile` · source: `apps/expo/`
- Native project: `apps/expo/android/` — generated by `expo prebuild`; manual edits
  inside it (e.g. `build.gradle`, `AndroidManifest.xml`) are **local-only** and will
  be lost by `npx expo prebuild --platform android --clean`.
  ⚠️ On SDK 58 even prebuild **without** `--clean` wipes the generated code
  (and the `android/app/build/` cache). Current required local edit:
  `android:usesCleartextTraffic="true"` on `<application>` in
  `android/app/src/main/AndroidManifest.xml` (release APK talks to
  `http://<LAN IP>:3000` — without it the app cannot reach the server on
  Android 9+). Re-add it after every prebuild.
- **Build (release, self-contained JS):**
  ```bash
  cd /var/www/mentat/apps/expo/android
  export JAVA_HOME=/home/ubz/tools/jdk-17 \
         ANDROID_HOME=/home/ubz/Android/Sdk \
         GRADLE_USER_HOME=/var/tmp/gradle-home
  EXPO_PUBLIC_SERVER_URL=http://10.93.0.89:3000 \
    EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=944130515196-lq5c8b0d501m4kn4f9ahj4fal9837c9v.apps.googleusercontent.com \
    ./gradlew assembleRelease
  ```
  - **Faster device-only builds:** by default Gradle builds **4 ABIs**
    (`armeabi-v7a, arm64-v8a, x86, x86_64`). For sideload testing on the
    Galaxy A56 (arm64) pass `-PreactNativeArchitectures=arm64-v8a` — ~4x less
    native compilation and a much smaller APK. Use the full ABI set only if
    the APK may go to other architectures.
  - **Cache note:** any `expo prebuild` (even without `--clean`) wipes
    `android/app/build/`, and any dependency change invalidates the native
    CMake cache — expect a full native recompile (10–25 min on 8 cores), not
    the incremental 1–3 min.
- **APK:** `android/app/build/outputs/apk/release/app-release.apk`
  (JS embedded, signed with the debug keystore — sideload only; ~44 MB when
  built arm64-only, ~112 MB for all 4 ABIs)
- **`app.json` note:** `extra.router.apiRoutes = false` is required for the
  release build to succeed — with the template default
  (`web.output: "server"`) the Gradle JS task also bundles the expo-router
  SSR manifest, which crashes on a circular require between the nativewind
  (react-native-css) resolver and react-native-web. See stage 0002 log.
- **Install:** `adb install -r <path-to-apk>` (adb in `~/Android/Sdk/platform-tools`)
- **Provenance (stage-0027 convention):** record in every stage's `log.md`
  at build/install time: the git HEAD (plus any uncommitted working-tree
  changes being built), the APK SHA-256 (`sha256sum app-release.apk`) and
  the JS bundle SHA-256
  (`android/app/build/generated/assets/react/release/index.android.bundle`
  — byte-identical to the copy inside the APK). The Dec-21 incident
  investigation used exactly this (source-map `sourcesContent` diff proved
  the installed JS == HEAD byte-for-byte); do not skip it.
- **`EXPO_PUBLIC_SERVER_URL`** is baked into the JS bundle **at build time**:
  - real device → `http://<server LAN IP>:3000`
  - emulator → `http://10.0.2.2:3000` (the default; emulator-only address)
  - production (2026-12-22) → `https://mentat-kl34.vercel.app`
  - ⚠️ **Gradle UP-TO-DATE trap:** changed `EXPO_PUBLIC_*` env vars are NOT
    task inputs, so a plain `./gradlew assembleRelease` after changing them
    silently reuses the OLD JS bundle (`packageRelease UP-TO-DATE`, the APK
    keeps the previous URL — observed during the Vercel migration: the build
    "succeeded" in ~3 min with yesterday's APK). Fix: delete the bundle output
    first — `rm app/build/generated/assets/react/release/index.android.bundle`
    — then rebuild. Verify by extracting `assets/index.android.bundle` from
    the APK (`unzip -p app-release.apk assets/index.android.bundle |
    grep -c <new-url>`) — expect ≥1 hit for the new URL, 0 for the old one.
- **Debug vs release builds:** `assembleDebug` produces a *dev client* — it does
  **not** contain the JS bundle and needs Metro running at runtime. For device
  testing always use the release APK.
- Rebuilds after the first one are incremental (~1–3 min for JS-only changes).

## Android build toolchain (this server, no sudo)

| Component | Location / value |
|---|---|
| JDK 17 (used as `JAVA_HOME` for Gradle — RN gradle plugin needs a 17 toolchain) | `/home/ubz/tools/jdk-17` |
| JDK 21 | `/home/ubz/tools/jdk-21` |
| Android SDK | `/home/ubz/Android/Sdk` (platform-37.0, build-tools 37.0.0, platform-tools, cmdline-tools; **no NDK** — modules ship prebuilt AARs) |
| Gradle cache | `/var/tmp/gradle-home` (`GRADLE_USER_HOME`; `/home` is nearly full) |
| Local maven mirror | `/home/ubz/m2-local` — big React Native artifacts (react-android AARs) are mirrored here |
| Maven wiring | `/var/tmp/gradle-home/init.d/local-repo.init.gradle` and `~/.gradle/init.d/local-repo.init.gradle` put `file:///home/ubz/m2-local` **first** in project repositories |
| Toolchain auto-download | **disabled** (foojay unreachable from this network): `org.gradle.java.installations` set in `~/.gradle/gradle.properties` (global — the reliable place; `expo prebuild` wipes and regenerates `android/gradle.properties`, so per-project copies do not survive); JDKs also symlinked into `~/.sdkman/candidates/java/` |

If Gradle fails on a missing big artifact: download it from
`https://maven.aliyun.com/repository/public/<group-path>/<artifact>` (~6 MB/s from
this server), verify the SHA-256 against the published checksum, and store it in
`~/m2-local` under the maven path. (Direct downloads from `repo.reactnative.dev`
are throttled to ~1 KB/s here.)

## Known limitations

- **Voice input (stage 0010):** local GigaAM streaming ASR works (see "Backend
  + web + ASR"). Remaining rough edges:
  - The app's session token travels in the WS URL query string
    (`/stream?token=…`), so it lands in the ASR server's access log (uvicorn).
    Acceptable for a single-user LAN MVP; RN's WebSocket does support custom
    handshake headers, so a follow-up can move it to `Authorization`.
  - One concurrent stream at a time (a second caller gets `{"error":"busy"}`
    → app shows `ai_busy`).
  - If the hardware does not deliver 16 kHz (Android may pick 48 kHz), the
    server resamples via `torchaudio` (declared by the app in the
    `{"type":"start","sampleRate":…}` message).
- **Password-reset email is a stub:** there is no email provider (no SMTP/Resend/SES),
  so `POST /api/auth/forgot-password` prints the reset link to the server console
  (`[email] (stub …)` in `pnpm dev` output) and returns it as `devResetUrl` outside
  production. The DB/token/sessions flow is fully implemented; only delivery is stubbed
  (`apps/next/lib/email.ts`).
- **Auth patterns use `expo-linear-gradient`** (native module, added in stage 2 for
  the gluestack sign-in/sign-up/forgot-password screens): it is **not** in Expo Go —
  run the app as a development build (`eas build --profile development` / `npx expo
  run:android`), not via Expo Go.
- Release APK signed with the debug keystore — sideload only, not Play Store.
- Node v22.12.0 (Expo wants ≥ 22.13; everything works).
- The dev server currently runs as an agent background process; after a server
  reboot it must be restarted (or made permanent via systemd/pm2).
- **Device testing:** `@mobilenext/mobile-mcp` is wired into OpenCode
  (`~/.config/opencode/opencode.json` → `mcp.servers["mobile-mcp"]`, telemetry
  off) to drive the connected A56 (adb serial `R5GL33BX2PZ`). Use
  `mobile_list_elements_on_screen` (accessibility tree, text-readable),
  `mobile_batch_commands` (tap/type/delay), and `mobile_save_screenshot`.
  The agent model has no image input, so assert exact colours with the PNG
  pixel sampler (`/tmp/opencode/png-sample.js`). Keep the screen awake while
  sampling: `adb shell svc power stayon true` (and
  `settings put system screen_brightness 255`).
