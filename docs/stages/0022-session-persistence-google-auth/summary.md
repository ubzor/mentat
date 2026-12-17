# Stage 0022 — final report

**Status:** done
**Completed:** 2026-12-17

## What was delivered

1. **The session no longer "slides off" after a backend restart.**
   Root cause was client-side: `loadAuth()` deleted the stored token on
   ANY failure of `/api/me` at startup — including a network error
   while the server was down/restarting. New semantics: the `SafeUser`
   is cached in SecureStore next to the token, so at startup
   token + cached user → the app enters IMMEDIATELY (offline-first)
   and re-validates in the background: `200` refreshes the user,
   a definitive `401` signs out locally, a network error keeps the
   session (the 30 s sync cycle re-validates; any 401 from any
   authed endpoint now signs out locally). Logout/account-switch
   wipes ALL local user data (6 record tables + outbox) so a
   previous account's rows never linger in the device database.
2. **Google sign-in on the mobile app** ("Continue with Google" on the
   sign-in screen, "Google" on the register screen — previously
   "coming soon"). Native Google sign-in
   (`@react-native-google-signin/google-signin@17.0.0`, Android) →
   the app posts the ID token to new `POST /api/auth/google` →
   backend verifies it against Google (audience = the WEB OAuth
   client ID the app passes to `GoogleSignin.configure({ webClientId })`)
   → resolves the user: by `google_sub` → by email (LINKS an existing
   email+password account when `email_verified`) → else creates one
   (`password_hash NULL`) → normal `{ user, token }` session.
   Identity rule honored: same email = same account across login
   methods. Apple and passkeys stay "coming soon".
3. **Sliding session expiry** — a valid session with < 15 days
   remaining gets `expires_at` extended by the full 30-day TTL at
   `getUserByToken()` (≤ 1 write per ~15 days per session).
4. **One-off data migration** — all 105 records (104 pre-existing +
   the mid-stage «слива» add) moved from `demo@mentat.local` to
   `forubz@gmail.com` (row ids unchanged → device replicas keep
   matching); the demo account remains in the DB, now empty.
   `test1@example.com` (0 records) deleted, its session cascaded.

## What was changed

### `packages/db` (schema, both migration lineages)

- `src/schema.ts` — `users.password_hash` → nullable (OAuth-only
  accounts); new `users.google_sub text UNIQUE` (nullable).
- Server migration `src/migrations/0008_silly_hemingway.sql`;
  app migration `apps/expo/drizzle/0007_wet_kabuki.sql` +
  regenerated `apps/expo/src/db/migrations.gen.ts` (8 migrations).
- **drizzle-kit 0.31.11 bug (hit twice):** the generated SQLite
  table-rebuild migration put the NEW column `google_sub` into the
  `INSERT INTO __new_users (…) SELECT … FROM users` column list —
  the old table has no such column → `SQLITE_ERROR: no such column`,
  AFTER the `DROP TABLE users` step (all users would be lost).
  Verified empirically on a copy of the live DB, then hand-fixed BOTH
  .sql files (SELECT only the 6 pre-existing columns). 0008 applied
  cleanly to the live DB on the next backend start; both users intact.

### `apps/next` (backend)

- `app/api/auth/google/route.ts` (NEW) — `POST /api/auth/google`,
  body `{ idToken }`: `google-auth-library`
  `OAuth2Client.verifyIdToken({ idToken, audience: GOOGLE_CLIENT_ID_WEB })`
  → find-or-create user → `issueSession` → `{ user, token }`.
  Errors: `400 invalid_body`, `401 google_invalid_token`,
  `503 google_not_configured`.
- `app/api/auth/login/route.ts` — rejects login when
  `passwordHash` is NULL (OAuth-only accounts cannot password-login).
- `lib/auth.ts` — sliding expiry in `getUserByToken()`.
- `scripts/migrate-demo-to-forubz.mjs` (NEW, one-off) — resolves both
  accounts by email, timestamped backup, per-table `UPDATE … SET
  user_id = ? WHERE user_id = ?` over the 6 record tables with
  before/after counts.
- `google-auth-library` added; `.env.local` / `.env.example` carry
  `GOOGLE_CLIENT_ID_WEB` (the Web client of Google Cloud project
  `mentat-518017`:
  `944130515196-lq5c8b0d501m4kn4f9ahj4fal9837c9v.apps.googleusercontent.com`).

### `apps/expo` (mobile)

- `@react-native-google-signin/google-signin@17.0.0`
  (`npx expo install`). The bare config-plugin entry auto-added to
  `app.json` was REMOVED: without options the v17 plugin takes the
  Firebase path (requires `google-services.json`), with options it
  only handles the iOS URL scheme — neither needed for Android-only
  (v17 docs: no manifest changes required for Android without
  Firebase).
- `src/config.ts` (NEW) — `GOOGLE_WEB_CLIENT_ID` from
  `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID` (baked at build time, like
  `SERVER_URL`).
- `src/lib/google-signin.ts` (NEW) — `signInWithGoogle(): Promise<string|null>`:
  Android-only + dynamic import (the library's JS calls
  `NativeModule.getConstants()` at module top level → the web bundle
  never loads it); `configure({ webClientId })` (without it Android
  returns a NULL idToken — library `Utils.java`);
  `hasPlayServices({ showPlayServicesUpdateDialog: true })`;
  `signIn()`; `null` on `type === "cancelled"`; throws short
  machine-readable codes otherwise.
- `src/api/client.ts` — `api.googleSignIn(idToken)`.
- `src/store/auth.ts` (REWRITTEN — the core fix) —
  - `USER_KEY = "mentat_user"`: `SafeUser` JSON cached beside the
    token in SecureStore;
  - `loadAuth()`: token + cached user → optimistic entry
    (`setUser` + `markReady` immediately) + fire-and-forget
    `validateSession()` (`200` → refresh; `401` → `signOutLocal()`;
    network error → stay in the app); token without cached user →
    one synchronous `/api/me`, only a definitive 401 burns the token;
  - `signOutLocal()`: delete both SecureStore keys + WIPE the 6 local
    record tables + outbox via `getDb()` + reset state (the
    Stack.Protected guard then lands the user on the login screen);
  - `saveAuth()` writes both keys; `clearAuth()` = best-effort
    server logout + `signOutLocal()`.
- `src/data/sync.ts` — sync `catch` distinguishes
  `ApiError.status === 401` (session dead → `signOutLocal()`) from
  network/5xx failures (keep session + outbox, retry next cycle).
- `src/components/patterns/sign-in.tsx` / `sign-up.tsx` — new
  optional `googleSignIn` action; the Google buttons wired to it
  (catalog preview falls back to "coming soon").
- `src/app/(auth)/login.tsx` / `register.tsx` — `googleSignIn`
  handlers: cancel = silent no-op; success → `api.googleSignIn` →
  `saveAuth` → `router.replace("/")`; failure → translated Alert,
  delayed 300 ms (library docs: Alert right after the Google flow
  transition can be a no-op when the Activity is null).
- `src/i18n/translations.ts` — `google_signin_failed`,
  `google_no_play_services` (ru + en).

### Docs

- `docs/stages/0022-session-persistence-google-auth/`
  (`task.md` / `log.md` / `summary.md`) + index row in
  `docs/README.md`.
- `docs/OPS.md` — `GOOGLE_CLIENT_ID_WEB` documented; APK build
  command carries `EXPO_PUBLIC_GOOGLE_WEB_CLIENT_ID`; the registered
  Android-client fingerprint documented as `5E:8F:16:…`
  (`android/app/debug.keystore`) with a warning about the
  `~/.android/debug.keystore` trap.

## Verification

Stage gate (all pass): `pnpm --filter @mentat/db typecheck`,
`pnpm exec tsc --noEmit` in `apps/next`, `pnpm --filter mentat-mobile
typecheck`, `npx expo lint` (0 errors).

Release APK (arm64-only, new native module → full native rebuild):
`BUILD SUCCESSFUL in 8m 46s`, installed on the Galaxy A56 with
`adb install -r`.

Device tests (all PASS — details in `log.md`):

1. email/password login works (demo credentials);
2. force-stop + relaunch → straight into the app (no credentials);
3. backend killed → app relaunch → enters offline with local data →
   backend restarted → still signed in, sync `200` (the exact
   pre-fix failure mode, now fixed);
4. logout from demo → `POST /api/auth/logout 200` (session revoked)
   + local wipe (no demo rows visible after the forubz login);
5. "Continue with Google" → native picker → forubz@gmail.com →
   `POST /api/auth/google 200` → account created server-side
   (`password_hash NULL`, `google_sub` set, name from Google) →
   session works;
6. after the migration, the next 30 s sync pull brings all records:
   main screen shows 4 active tasks and 1349 kcal for the day (the
   pre-migration totals).

## Incidents worth remembering

- **Two debug keystores.** The release build signs with
  `apps/expo/android/app/debug.keystore` (SHA-1 `5E:8F:16:…`);
  `~/.android/debug.keystore` on this machine is a DIFFERENT cert
  (`84:85:DC:…`) — the one initially registered in Google Console,
  which made Google token exchange fail silently after the account
  picker. Fix = register the project keystore's SHA-1 (console side,
  no rebuild). See OPS.md.
- **`@libsql/client` + explicit transactions.** `BEGIN IMMEDIATE` /
  `COMMIT` via `execute()` are not honored by the file driver (each
  statement runs on its own) — the migration script's COMMIT threw
  AFTER all UPDATEs had already taken effect. One-off script, final
  state verified directly; do not reuse that pattern expecting a
  rollback guarantee.
- **Phone Wi-Fi quirk.** The A56 briefly routed home-LAN traffic via
  mobile data (kernel main table missing the Wi-Fi default route
  despite the framework showing Wi-Fi validated/primary). Resolved by
  toggling mobile data off/on; nothing repo-side.
- **Killing the dev stack:** `kill -- -<session-leader-pid>` misses
  processes that re-parent (the old ASR python survived and held
  port 8100, failing the next stack start). Kill leftovers by
  listening port when restarting.
