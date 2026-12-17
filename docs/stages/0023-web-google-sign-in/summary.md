# Stage 0023 — final report

**Status:** done
**Completed:** 2026-12-17

## What was delivered

**Google sign-in on the web client** — closing the "mobile only" gap
left by stage 0022. The web login and register pages now show Google's
official button (Google Identity Services). The flow reuses the SAME
backend endpoint and identity model as mobile:

```
GIS button (browser) → idToken (JWT, aud = WEB client ID)
  → POST /api/auth/google (verifies vs Google)
  → find by google_sub → else link existing email account
    → else create (password_hash NULL)
  → session: cookie (web) + token field (mobile)
```

One email = one account across mobile app, web, and login method —
verified live: the user's web Google login resolved to the EXACT
account created by the mobile Google login in stage 0022 (path 1,
`google_sub` match; no duplicate, account row unchanged).

## What was changed

### `apps/next`

- `app/api/auth/google/route.ts` — response now also carries
  `Set-Cookie: <session>` (the `sessionCookieHeader` helper shared with
  `/api/auth/login`). Mobile ignores the header; web authenticates by
  cookie exactly like email/password login.
- `components/google-button.tsx` (NEW) — GIS integration: lazy one-time
  script load (cached promise, retryable after load failure),
  `initialize` + `renderButton` (outline theme, 332 px = card width,
  locale-aware caption, `continue_with` on login / `signup_with` on
  register), silent degradation when unconfigured/offline (the button
  simply doesn't appear — email/password never breaks), cleanup of
  GIS-injected markup on unmount.
- `app/login/page.tsx`, `app/register/page.tsx` — "or continue with"
  divider + button; idToken → `POST /api/auth/google` →
  `router.replace("/")`; errors mapped to translated messages
  (`google_signin_failed`, `google_signin_unavailable` for the 503
  "server not configured" case).
- `lib/translations.ts` — 3 new keys × (ru, en).
- `app/globals.css` — `.auth-divider` + `.google-btn-slot`
  (stable 44 px min-height while the button loads).
- `.env.local` / `.env.example` — `NEXT_PUBLIC_GOOGLE_CLIENT_ID_WEB`
  (same value as `GOOGLE_CLIENT_ID_WEB`; a public identifier already
  shipped inside the mobile APK — no new secret).

### Docs

- `docs/stages/0023-web-google-sign-in/` (task/log/summary) + index row
  in `docs/README.md`.

## Verification

- `tsc --noEmit` (apps/next) — pass.
- SSR: `/login` 200 with the new markup.
- Local Chrome on `http://localhost:3000/login`: GIS script loads,
  official button renders.
- Google Console (user): `http://localhost:3000` added to the Web
  client's Authorized JavaScript origins; the LAN IP
  (`http://10.93.0.89:3000`) was REJECTED by the console — Google
  accepts domain names / localhost only (see below).
- **End-to-end (user's browser):** button → Google account
  picker/consent → signed in at 22:12 MSK. Server confirms: fresh
  session row for `forubz@gmail.com`, user row unchanged
  (`google_sub` from the mobile login reused → path 1), web dashboard
  syncing (`GET /api/sync/all 200`).

## Known limitation (documented in task.md)

The web app is served over cleartext HTTP on a LAN IP, and Google
Console will not register an IP as a JavaScript origin (domain names /
localhost only). Consequences and options discussed with the user:

- Web Google login works from `http://localhost:3000` (the server
  machine) today.
- From other devices over the LAN, options are: (a) a public HTTPS
  URL via a cloudflared quick tunnel (`*.trycloudflare.com` origin —
  a real domain, HTTPS, FedCM-friendly; trade-off: traffic via
  Cloudflare's edge, URL changes on each restart), or (b) a password
  on the OAuth-only account so classic email/password web login works
  anywhere on the LAN (Google login stays available where the origin
  works). Mobile is unaffected (native Google sign-in already works).
- Additionally, Chrome's FedCM requires a secure context;
  `http://localhost` qualifies, other cleartext origins do not (GIS
  falls back to its legacy iframe flow there).
