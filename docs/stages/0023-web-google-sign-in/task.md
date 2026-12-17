# Stage 0023 — web Google sign-in

## Goal

Add "Continue with Google" to the **web** client (login + register pages),
giving the web the same identity model as the mobile app added in stage
0022: one email = one account regardless of login method (email+password
vs Google), same `POST /api/auth/google` endpoint, same
find-or-create-by-`google_sub`-then-email logic.

Stage 0022 explicitly left the web button out of scope
("только мобайл пока") — this stage closes that gap.

## Scope

IN:
- Web login + register pages get the official Google button
  (Google Identity Services, `accounts.google.com/gsi/client`).
- `POST /api/auth/google` also sets the session COOKIE (web clients
  authenticate by cookie, exactly like `/api/auth/login`); mobile clients
  keep using the `token` field and ignore the header.
- `NEXT_PUBLIC_GOOGLE_CLIENT_ID_WEB` env var (same value as
  `GOOGLE_CLIENT_ID_WEB` — a public identifier, already shipped inside
  the mobile APK).
- i18n (ru/en) for the divider + error messages; CSS for the divider and
  button slot.

OUT (deliberately):
- Apple / passkey on web (stay "coming soon" like mobile).
- HTTPS for the LAN deployment (the stack is cleartext HTTP; see
  "Known limitation" below).
- OAuth authorization-code redirect flow (GIS is the documented modern
  path and reuses the existing endpoint).

## Plan

1. Backend: cookie header on `/api/auth/google` (done, see log.md).
2. `apps/next/components/google-button.tsx` — GIS loader + button
   (lazy script load, cached promise; silent no-op when unconfigured or
   the script can't load — email/password must never break).
3. Login/register pages: divider "or continue with" + button;
   idToken → `POST /api/auth/google` → session cookie → `router.replace("/")`.
4. Env: `NEXT_PUBLIC_GOOGLE_CLIENT_ID_WEB` in `.env.local` / `.env.example`.
5. Google Console (USER task): add Authorized JavaScript origins to the
   Web OAuth client `944130515196-lq5c8b0d…`:
   - `http://localhost:3000`
   - `http://10.93.0.89:3000`
6. Verify in a browser (button renders → account picker → session cookie
   set → dashboard loads), plus the existing endpoint behavior
   (garbage token → 401).

## Acceptance

- [ ] Login page shows "или продолжите с" + Google button (ru locale),
      "or continue with" (en locale); register page likewise with the
      "Sign up with Google" caption.
- [ ] Clicking the button opens Google's account picker/consent (origin
      authorized).
- [ ] After choosing forubz@gmail.com the browser has the session cookie
      and the dashboard loads WITHOUT re-login; `GET /api/me` returns the
      forubz user (same account as mobile — the one created in stage 0022,
      `google_sub` already set → path 1, no email linking needed).
- [ ] A fresh Google account (or the demo email's Google variant, if
      existed) would create/link correctly — covered by the endpoint
      logic already proven on mobile; spot-check the linking branch if a
      second account is available.
- [ ] Garbage idToken → 401 `google_invalid_token` (regression check).
- [ ] `GOOGLE_CLIENT_ID_WEB` unset → button-less pages still work
      (email/password unaffected), endpoint returns 503.
- [ ] Stage gate: `tsc --noEmit` in apps/next.

## Known limitation (document, do not block)

The LAN deployment serves the web app over cleartext HTTP
(`http://10.93.0.89:3000`). Chrome's FedCM (used by GIS since the 2024
migration) requires a secure context; `http://localhost` qualifies, a
LAN IP does not. GIS is expected to fall back to its legacy iframe flow
on non-secure origins (and Firefox, without FedCM, uses that flow
anyway) — verify empirically during the browser test. If Chrome on the
LAN turns out to block the flow, the remedies are: serve the web app
over HTTPS (self-signed for the LAN) or use web Google login from
`http://localhost:3000` on the server machine. Mobile is unaffected.
