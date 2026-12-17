# Stage 0022 — execution log

## 2026-12-17

### Root cause confirmed (why the session "slid off" after every backend restart)

Server-side sessions live in `apps/next/data/mentat.db` and DO survive
restarts (72 session rows inspected, incl. 2026-12-17 12:41). The burn
happens client-side, `apps/expo/src/store/auth.ts` (pre-fix):

```ts
try { const { user } = await api.me(token); ... }
catch { await SecureStore.deleteItemAsync(TOKEN_KEY); ... }  // ANY failure
```

App launched while `http://10.93.0.89:3000` is down/restarting → network
error → token permanently deleted → credentials re-entry. 5xx from a
half-started dev server has the same effect.

### Schema (both lineages)

- `packages/db/src/schema.ts`: `users.password_hash` → nullable; new
  `users.google_sub text UNIQUE` (nullable).
- Server migration `packages/db/src/migrations/0008_silly_hemingway.sql`
  via `pnpm db:generate` (packages/db).
- **drizzle-kit bug (0.31.11) hit:** the generated SQLite table-rebuild
  migration's `INSERT INTO __new_users (...) SELECT ... FROM users`
  included the NEW column `google_sub` in the SELECT list — the old table
  has no such column → `SQLITE_ERROR: no such column: google_sub`.
  Left unfixed this would DROP the old `users` table and then fail the
  INSERT (all users lost). Verified empirically on a copy of the live DB,
  then hand-fixed both migration files (SELECT only the 6 pre-existing
  columns; `google_sub` is nullable → defaults to NULL):
  - `packages/db/src/migrations/0008_silly_hemingway.sql`
  - `apps/expo/drizzle/0007_wet_kabuki.sql` (client lineage, via
    `pnpm migrations` → `src/db/migrations.gen.ts` re-bundled, 8
    migrations).
- Live check: after the first request that initializes `db()` on the
  restarted dev server, migration 0008 applied — `users` rebuilt, both
  users intact, `password_hash` nullable, `google_sub` nullable,
  `__drizzle_migrations` last ts = 1797528208519 (0008).

### Backend

- `google-auth-library` added to apps/next (`pnpm --filter web add`).
- `POST /api/auth/google` (`app/api/auth/google/route.ts`): body
  `{ idToken }` → `OAuth2Client.verifyIdToken({ idToken, audience })` →
  find-or-create user (by `google_sub` → by email when
  `email_verified` — link, setting `google_sub` → create with
  `passwordHash = NULL`) → `issueSession` → `{ user, token }`.
  Errors: 400 invalid_body, 401 google_invalid_token, 503
  google_not_configured (env unset).
- **Audience subtlety (important):** the RN library on Android calls
  `requestIdToken(webClientId)` ONLY if `configure({ webClientId })`
  was given one (see `android/.../Utils.java` in the package) — without
  it `acct.getIdToken()` is null and the flow is dead. Per Google's
  documented pattern the audience is a **Web**-type OAuth client, so the
  backend verifies against `GOOGLE_CLIENT_ID_WEB` (NOT the Android
  client ID — that one is matched on-device by Play Services via
  package name + cert SHA-1 and is never sent to the backend).
  Google Cloud project `mentat-518017`:
  - Android client `944130515196-5m9hdo0db8kkd67nbntgulfu2lqt2vgh.apps.googleusercontent.com`
    (package com.anonymous.mentatmobile + debug SHA-1
    84:85:DC:0C:B8:38:AA:90:E2:60:D2:37:6A:9D:EB:B8:76:62:AE:14) — created by user.
  - Web client `944130515196-lq5c8b0d501m4kn4f9ahj4fal9837c9v.apps.googleusercontent.com`
    — created by user 2026-12-17; = `GOOGLE_CLIENT_ID_WEB` =
    `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` baked into the APK.
- Sliding expiry in `lib/auth.ts getUserByToken()`: valid session with
  < 15 days remaining gets `expires_at = now + 30d` (≤1 write per
  ~15 days per session).
- Login route: `!user.passwordHash` now rejects (OAuth-only accounts
  cannot password-login).
- `.env.local` + `.env.example` updated.
- Verified live: `POST /api/auth/google` with garbage token → 401
  `google_invalid_token` (real round trip to Google's token endpoint).

### Mobile

- `@react-native-google-signin/google-signin@17.0.0` installed
  (`npx expo install`). Expo auto-added the bare config-plugin entry to
  `app.json`; REMOVED again: the v17 plugin without options goes the
  Firebase path (requires `google-services.json`), and with options it
  only does the iOS URL scheme — neither needed for an Android-only app
  (v17 docs: "Without Firebase Authentication: You don't need to do any
  more modifications" for Android).
- `src/config.ts`: `GOOGLE_WEB_CLIENT_ID` from
  `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (build-time, like SERVER_URL).
- `src/lib/google-signin.ts`: `signInWithGoogle()` → idToken | null
  (cancelled). The library's JS does `NativeModule.getConstants()` at
  module top level, so it is imported DYNAMICALLY and only on Android —
  the web bundle never loads it.
- `src/api/client.ts`: `api.googleSignIn(idToken)`.
- `src/store/auth.ts` REWRITTEN (the stage's core fix):
  - `SafeUser` cached in SecureStore (`mentat_user`) next to the token;
  - startup: token + cached user → enter the app IMMEDIATELY
    (offline-first), background `/api/me` validation: 200 refresh /
    401 `signOutLocal()` / network error → stay in;
  - token without cached user: one synchronous `/api/me`, only a
    definitive 401 burns the token;
  - `signOutLocal()`: clear token+user, WIPE all 6 local record tables
    + outbox, reset state (Protected guard → login screen);
  - `clearAuth()` = best-effort server logout + `signOutLocal()`.
- `src/data/sync.ts`: sync `catch` now distinguishes `ApiError 401`
  (session dead → `signOutLocal()`) from network/5xx (keep session +
  outbox, retry next cycle).
- `sign-in.tsx` / `sign-up.tsx`: new optional `googleSignIn` action;
  the "Continue with Google" buttons wired to it (catalog preview falls
  back to "coming soon"). Apple + passkey stay "coming soon".
- `login.tsx` / `register.tsx`: `googleSignIn` handlers (cancel =
  no-op; failures → translated Alert, delayed 300 ms per the library's
  warning that Alert right after the Google flow transition is a no-op
  when the Activity is null).
- i18n: `google_signin_failed` + `google_no_play_services` (ru/en).

### Stage gate (so far)

- `pnpm --filter @mentat/db typecheck` — pass.
- `pnpm exec tsc --noEmit` (apps/next) — pass (after fixing
  `User | undefined` vs drizzle's `.get()` return type).
- `pnpm --filter mentat-mobile typecheck` — pass.
- `npx expo lint` — 0 errors, 2 warnings (import/no-duplicates in
  sync.ts — fixed by merging the `@/store/auth` imports).

### Build

- Release APK (arm64-only for the A56), detached per OPS.md:
  `EXPO_PUBLIC_SERVER_URL=http://10.93.0.89:3000
  EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID=944130515196-lq5c8b0d501m4kn4f9ahj4fal9837c9v.apps.googleusercontent.com
  ./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a`,
  started 2026-12-17 20:47 MSK, log `/tmp/mentat-apk-0022.log`.
  Full native rebuild expected (new native module).

### Side incidents during the stage

- The dev stack (`pnpm dev`) was found DEAD (`web#dev exited (137)` —
  SIGKILL; the user's "бэкенд недоступен" + failed phone login were this
  window). Restarted detached per OPS.md 2026-12-17 ~19:3x MSK; port
  3000 serving again; migration 0008 applied on first `db()` init.
- Data add requested by the user mid-stage (locked out of the app):
  food_entries row «слива» 120 g / 59 kcal / P1.1 F0.1 C13.9 under the
  demo user — values from the app's own `POST /api/ai/food-estimate`
  (same path as manual add), inserted server-side with UUIDv7 +
  ISO-UTC timestamps matching the app's row format. (Moved to
  forubz@gmail.com with the rest of the records in the migration.)

### Build result

`BUILD SUCCESSFUL in 8m 46s` (2026-12-17 20:55 MSK), APK
`android/app/build/outputs/apk/release/app-release.apk` (44.9 MB,
arm64-v8a). Installed with `adb install -r` (keystore unchanged →
SecureStore survived).

### Device verification (Galaxy A56, R5GL33BX2PZ)

All four acceptance tests PASS:

1. **Email/password login** — demo@mentat.local / demo1234 → 200 →
   main screen. (First attempt failed because the soft keyboard
   covered the "Войти" button; closing the IME first fixed the tap —
   a testing artifact, not an app bug.)
2. **Restart → auto-entry** — `am force-stop` + relaunch went straight
   to the main tab (no login screen): token + cached `SafeUser` from
   SecureStore restore the session.
3. **Backend down → app restart → offline entry → backend back →
   session alive** — killed the whole dev stack, relaunched the app:
   it entered the main screen offline (pre-fix this exact moment
   burned the token). Restarted the stack; the 30 s sync cycle then
   succeeded (`GET /api/sync/all 200`) and the user stayed signed in.
   Side incident: the restarted stack died once because a SURVIVING
   old ASR process (the `kill` of the process group missed it) still
   held port 8100 → `@mentat/asr#dev` exit 3 → turbo killed `web` too.
   `kill` of the old python PID fixed it; stack healthy since.
4. **Google sign-in** — after the fingerprint fix (below): native
   account picker "Choose an account to continue to Mentat" →
   forubz@gmail.com selected → `POST /api/auth/google 200` (281 ms,
   real round trip to Google) → session issued → app entered.
   Server state: new user row `forubz@gmail.com`
   (id `01a28536-0722-7c9f-a0c5-a3d826fdf630`), `name` = «Александр
   Иванов» from Google, `password_hash IS NULL` ✓,
   `google_sub = '103286372028083029200'` ✓, fresh session row.
   Logout from the demo account (exercised before the Google test)
   returned `POST /api/auth/logout 200` (session revoked server-side)
   and the login screen came back with ZERO demo rows visible after
   the forubz login — the local wipe on sign-out works.

### Incident: Google token exchange failed — wrong SHA-1 registered

First Google attempt (21:10 MSK): picker opened, account selected,
then the app showed «Не удалось войти через Google…» and NO request
reached `/api/auth/google` — the native flow rejected before the POST.

Root cause: `apksigner verify --print-certs` on the built APK showed
it is signed by `android/app/debug.keystore` (the Expo-template
keystore, CN=Android Debug, SHA-1
**5E:8F:16:06:2E:A3:CD:2C:4A:0D:54:78:76:BA:A6:F3:8C:AB:F6:25**),
while the Android OAuth client in Google Console had registered the
SHA-1 of the MACHINE's `~/.android/debug.keystore`
(**84:85:DC:0C:B8:38:AA:90:E2:60:D2:37:6A:9D:EB:B8:76:62:AE:14** —
generated 2026-11-08, what `keytool -list ~/.android/debug.keystore`
shows by default). `android/app/build.gradle` signs release builds
with `signingConfigs.debug` → the project-local `debug.keystore`.
Play Services validates the app's signing cert against the registered
fingerprints at token-minting time (the picker opens either way) →
mismatch → no idToken.

Fix (no rebuild needed): user added `5E:8F:16:…` to the Android
client's certificate fingerprints in Google Console
(2026-12-17 ~21:12 MSK). Retry succeeded immediately.

### Incident: phone routed home-LAN traffic via mobile data

Mid-testing the phone could not reach `10.93.0.89:3000`
(app fetch hung; `/proc/net/tcp6` showed the app's socket in
SYN_SENT **bound to the cellular IP** 10.130.22.166). Forensics:
- host had NO active firewall (empty nftables stub, no conntrack);
- ARP correct both ways; host→phone ping worked, phone→host dead;
- `dumpsys connectivity` said Wi-Fi "HomeSweetHome" was
  CONNECTED/VALIDATED/primary WITH default route
  `0.0.0.0/0 -> 10.93.0.65 wlan0`, but the kernel's main table had
  NO default route at all — netd had not (re)applied it, so app
  traffic fell back to the cellular policy-route (table 1021).
- Disabling mobile data (`adb shell svc data disable`) left Wi-Fi as
  the only network and the connection started working; re-enabled
  mobile data after testing (`svc data enable`). User confirmed:
  «вай фай капризничал». Device-side quirk, nothing to fix in the
  repo. (Note: with mobile data on, this phone may silently prefer
  cellular for new connections if Wi-Fi's default route is missing.)

### One-off data migration (2026-12-17 21:14 MSK)

`node apps/next/scripts/migrate-demo-to-forubz.mjs`
(defaults demo@mentat.local → forubz@gmail.com):

- timestamped backup taken first:
  `apps/next/data/mentat.db.bak-0022-2026-12-17T18-14-47`
- moved rows (ids unchanged, so the device replica keeps matching):
  tasks 4, money_entries 2, food_entries 53 (incl. «слива»),
  foods 17, meds 5, health_entries 24 — **105 total**, source now 0
  in all six tables.
- Script quirk: the explicit `BEGIN IMMEDIATE`/`COMMIT` pair is not
  honored by `@libsql/client`'s file driver (each `execute` is its
  own statement) → `COMMIT` threw "no transaction is active", the
  catch's `ROLLBACK` threw the same and crashed the script AFTER all
  six UPDATEs had already taken effect. Verified final state
  directly: 100 % of rows under forubz, 0 under demo. The script is
  one-off and the transaction is therefore decorative; do NOT rely
  on its BEGIN/COMMIT for a real rollback guarantee.
- Then deleted `test1@example.com`
  (id `01a26203-3717-723d-9e57-7d8d0177fc47`, 0 records; its 1
  session cascaded per `sessions.user_id ON DELETE CASCADE`):
  users 3 → 2, sessions 72 → 71. Remaining users: demo@mentat.local
  (empty), forubz@gmail.com (105 records).
- Device confirmation: after the next 30 s sync pull the main screen
  under forubz showed **4 активные задачи** and **1349 ккал** for the
  day (the pre-migration demo totals) — all records arrived.
