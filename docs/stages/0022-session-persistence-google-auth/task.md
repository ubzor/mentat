# Stage 0022: Persistent sessions + Google sign-in + data migration to forubz@gmail.com

**Status:** in progress
**Started:** 2026-12-17

## 1. Goal

Stop re-entering credentials after every backend restart / app restart, add
Google sign-in to the mobile app (the existing "Continue with Google" buttons),
and move the user's records off the demo account onto `forubz@gmail.com`
(demo account kept, empty).

## 2. Scope

- In:
  - **Root cause fix (app-side):** `loadAuth()` in `apps/expo/src/store/auth.ts`
    deletes the stored token on ANY failure of `/api/me` at startup — including
    "server is down / restarting" (network error). This is why the session
    "slid off" after every backend restart (the server-side sessions in
    `apps/next/data/mentat.db` survive restarts just fine). New semantics:
    - `SafeUser` is cached in SecureStore next to the token (`mentat_user`).
    - Startup with token + cached user → enter the app IMMEDIATELY
      (optimistic; the app is offline-first anyway), then background-validate
      `/api/me`: 200 → refresh cached user; 401 → session really dead →
      clear session + local data → login screen; network error → stay in the
      app, the 30 s sync cycle re-validates (any 200 from an authed endpoint
      proves the token; a 401 from any authed endpoint → sign-out).
    - `401` handling in the sync cycle (`src/data/sync.ts`): a 401 from
      `PUT /api/sync` or `GET /api/sync/all` now triggers local sign-out
      (previously swallowed by `catch { return false }`).
    - `clearAuth()` (logout / account switch) additionally WIPEs the local
      user tables + outbox, so rows of the previous account never linger
      in the device DB.
  - **Sliding session expiry (server):** `getUserByToken()` extends
    `sessions.expires_at` by the full 30-day TTL whenever less than half of
    it remains (≤ 1 write per ~15 days per session), so long offline periods
    no longer kill the session.
  - **Google OAuth (mobile-first):**
    - Schema: `users.password_hash` → nullable (NULL = OAuth-only account);
      new `users.google_sub` (unique) = Google's stable `sub` ID. Migrations
      in BOTH lineages (server `packages/db/src/migrations` via
      `pnpm db:generate`; client `apps/expo/drizzle` →
      `src/db/migrations.gen.ts` via `pnpm migrations`).
    - Backend `POST /api/auth/google` accepting `{ idToken }`: verify the ID
      token against Google (audience = Android OAuth client ID, via
      `google-auth-library`), then find-or-create: by `google_sub` → else by
      email (linking an existing email+password account, only when
      `email_verified`) → else create (`passwordHash = NULL`, name from the
      profile claim). Returns the usual `{ user, token }` session shape.
    - Mobile: `@react-native-google-signin/google-signin` (native module →
      full native rebuild of the release APK), "Continue with Google" wired
      in `sign-in.tsx` + `sign-up.tsx` (both were "coming soon").
    - Identity rule (user requirement): the SAME email address maps to the
      SAME account regardless of login method (email+password vs Google,
      later Apple) — enforced by the email-match-and-link step above.
  - **One-off data migration (server DB):** after the forubz account exists
    (created by the user's first Google sign-in):
    - backup `apps/next/data/mentat.db`;
    - `UPDATE user_id` demo → forubz in one transaction over the 6
      record tables (tasks, money_entries, food_entries, foods, meds,
      health_entries; 104 rows total: 4/2/52/17/5/24);
    - demo account stays, now with zero records;
    - delete the leftover `test1@example.com` (stage-0001 test, 0 records).
- Out (explicitly NOT doing in this stage):
  - Web "Continue with Google" button (user: mobile-only for now).
  - Apple sign-in / passkeys (buttons stay "coming soon").
  - Account linking UI (no merge/settings screen; linking is
      automatic by email on first Google login).
  - Refresh-token / OAuth2 server flow — the app already uses a single
      long-lived bearer token; this stage only makes it survive failures.

## 3. Plan

1. Stage docs + index row (this file).
2. Schema change in `packages/db/src/schema.ts` (nullable `passwordHash`,
   `googleSub` unique) → `pnpm db:generate` (server migration 0008) →
   `pnpm migrations` in apps/expo (client migration 0007 +
   `migrations.gen.ts` regen).
3. Backend: add `google-auth-library` to apps/next; `GOOGLE_CLIENT_ID_ANDROID`
   in `.env.local` (+ `.env.example`); `POST /api/auth/google`; sliding
   expiry in `lib/auth.ts` `getUserByToken()`.
4. Mobile: `npx expo install @react-native-google-signin/google-signin`;
   app.json plugin config; `src/lib/google-signin.ts` helper (Platform-guarded
   so web bundling is unaffected); `api.googleSignIn(idToken)` in
   `src/api/client.ts`; rewrite `src/store/auth.ts` (user cache, optimistic
   entry, 401-vs-network distinction, local wipe on sign-out); 401 handling
   in `src/data/sync.ts`; wire the two Google buttons.
5. Stage gate: typecheck (mentat-mobile, apps/next, @mentat/db) +
   `npx expo lint`.
6. Rebuild release APK (native module added → full native rebuild per
   OPS.md), `adb install -r`, device pass on the Galaxy A56:
   - normal email/password login still works;
   - app restart → auto-entered, no credentials;
   - KILL THE BACKEND → open app → entered (offline, local data visible) →
     restart backend → still signed in (pre-fix: token was burned here);
   - tap "Continue with Google" → Google account picker → forubz@gmail.com
     → account created server-side, session issued.
7. One-off data migration (demo → forubz) + delete test1@example.com;
   device: logout from demo (local wipe) → Google-login as forubz → all
   records visible after the sync pull.
8. `summary.md`, index row → done.

## 4. Acceptance criteria

- [ ] Restart the app with the backend DOWN at startup → the user is in the
      app (offline mode), data visible from the local DB; after the backend
      comes back the session stays valid — no credential re-entry.
- [ ] Restart the app with the backend UP → enters directly, no login screen.
- [ ] A genuinely dead session (token deleted server-side) still ends up on
      the login screen (401 path), not a zombie signed-in state.
- [ ] `POST /api/auth/google` with a valid Android ID token issues a working
      session; garbage token → 401.
- [ ] First Google login creates `forubz@gmail.com` (password_hash NULL,
      google_sub set); a second Google login reuses the same account; a
      Google login with the email of an existing email+password account
      links to that account (google_sub set on the existing row).
- [ ] All 104 demo-account records readable under forubz@gmail.com;
      demo@mentat.local has zero records; test1@example.com gone.
- [ ] After logout+switch account the device DB contains no rows of the
      previous account (tables + outbox wiped).
- [ ] Stage gate: typecheck ×3 + expo lint pass.
