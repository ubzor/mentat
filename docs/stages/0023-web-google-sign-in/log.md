# Stage 0023 — execution log

## 2026-12-17

### Backend

- `app/api/auth/google/route.ts` (from stage 0022) now also sets the
  session COOKIE (`sessionCookieHeader(token, expiresAt)` — same helper
  as `/api/auth/login`), so web clients authenticate by cookie like
  every other web login. Mobile clients ignore the header and keep
  using the `token` field. Response shape unchanged (`{ user, token }`).
  Docstring updated (mobile 0022 / web 0023).
- `.env.local` + `.env.example`: `NEXT_PUBLIC_GOOGLE_CLIENT_ID_WEB`
  (= `GOOGLE_CLIENT_ID_WEB`; public identifier, already shipped inside
  the mobile APK, so no new secret surface).

### Frontend (apps/next)

- `components/google-button.tsx` (NEW) — Google Identity Services:
  - lazy-loads `https://accounts.google.com/gsi/client` once per page
    load (cached promise; `onerror` resets the cache so a later mount
    retries);
  - `google.accounts.id.initialize({ client_id, callback })` —
    re-initialization is supported and the callback is replaced;
    the latest callback is read from a ref so locale changes don't
    re-run the async effect needlessly… (text/locale ARE in deps — a
    locale switch re-renders the button caption, GIS supports it);
  - `renderButton(container, { theme: "outline", size: "large",
    width: 332 (= auth-card inner width), text, locale })` — Google
    renders its own official button (account picker + consent,
    locale-aware captions);
  - fails SILENTLY (no button, no crash) when the env var is unset or
    the script can't load (offline) — email/password must never break;
  - unmount cleanup clears the GIS-injected markup so remounts don't
    stack buttons.
- `app/login/page.tsx` — divider "или продолжите с" +
  `<GoogleSignInButton onCredential locale />` below the form;
  `googleSignIn(idToken)` posts to `/api/auth/google` → `router.replace("/")`.
  Errors map to `google_signin_failed` (or `google_signin_unavailable`
  when the server says 503 google_not_configured).
- `app/register/page.tsx` — same with `text="signup_with"`
  ("Sign up with Google" caption).
- `lib/translations.ts` — `or_continue`, `google_signin_failed`,
  `google_signin_unavailable` (ru + en).
- `app/globals.css` — `.auth-divider` (flex + `::before/::after` hair
  lines, muted 12 px caption) and `.google-btn-slot` (centered,
  `min-height: 44px` so the layout doesn't jump while the button loads).

### Verification

- `tsc --noEmit` (apps/next) — pass.
- SSR check: `GET /login` 200, markup contains `auth-divider` +
  `google-btn-slot`.
- Browser (local Chrome on the server, `http://localhost:3000/login`):
  - GIS script loads (`window.google.accounts.id` present), button
    renders into the slot (~5 KB of GIS markup).
  - FIRST test showed `[GSI_LOGGER]: The given origin is not allowed
    for the given client ID.` — expected: the origin was not (yet) in
    the Web client's Authorized JavaScript origins.
  - User added `http://localhost:3000` in Google Console
    (mentat-518017 → Web application client `944130515196-lq5c8b0d…`).
  - Google Console REJECTED the LAN IP origin
    (`http://10.93.0.89:3000`) — it only accepts domain names /
    localhost ("should be a domain name"). Documented limitation, see
    task.md "Known limitation".
  - After propagation (a few minutes) the user clicked the button in
    their browser → Google picker/consent → **logged in** (2026-12-17
    22:12 MSK).
- Server-side confirmation of the user's web login:
  - new `sessions` row for user `01a28536-0722-7c9f-a0c5-a3d826fdf630`
    (forubz@gmail.com) created 2026-12-17 19:12:15 UTC;
  - the user row is UNCHANGED (`google_sub` already set from the
    stage-0022 mobile login, `password_hash` still NULL) → the request
    went through PATH 1 (find by `google_sub`) — same account as
    mobile, no duplicate, no email-linking branch needed;
  - repeated `GET /api/sync/all 200` right after — the web dashboard
    is live under the session cookie.

### State at stage close

- Web Google sign-in works from any origin registered in the console
  (currently `http://localhost:3000`).
- LAN deployment (`http://10.93.0.89:3000`) CANNOT be registered as a
  JavaScript origin (Google policy: domain names only) → web Google
  login over the LAN IP is not possible without a domain (see
  task.md "Known limitation"; options discussed with the user:
  cloudflared quick tunnel with a *.trycloudflare.com HTTPS origin,
  or a password on the OAuth-only account for classic web login).
- Demo account remains the only password-loginable account on the web
  (empty since the stage-0022 migration).
