# Stage 0002: Theming + auth screen patterns + forgot-password flow

**Status:** done
**Started:** 2026-12-11

## 1. Goal

Light/dark theme across both clients (default: follow the OS/browser), and
gluestack-MCP pattern screens for the mobile auth flow — sign-in, sign-up and a
new "Forgot password" screen — plus the missing backend so the forgot-password
flow actually works end to end.

## 2. Scope

- In:
  - **Web theme** (`apps/next`):
    - dark palette in `globals.css`: light on `:root`, dark under
      `@media (prefers-color-scheme: dark)` (system default, works without JS),
      explicit overrides via `html.light` / `html.dark` classes + `color-scheme`.
    - no-FOUC: inline script in the root layout reads `mentat_theme`
      (localStorage) and sets the class on `<html>` before first paint
      (`suppressHydrationWarning` on `<html>`).
    - `components/theme-provider.tsx` (client): resolved theme = stored choice
      ?? `matchMedia`; follows system changes while no choice is stored.
    - two-state toggle (light ⇄ dark) in the `shell.tsx` topbar next to RU/EN;
      first visit follows the browser. Login/register pages follow the theme
      globally, no changes there.
  - **Mobile theme** (`apps/expo`):
    - `src/store/theme.ts` (zustand, persisted in `expo-secure-store` — same
      convention as the locale): `system | light | dark`, default `system`.
    - Root `_layout.tsx`: load the theme alongside `loadAuth()`, pass `mode` to
      the existing `GluestackUIProvider` (it already calls
      `Appearance.setColorScheme(mode)`) → all token-based classes and
      `dark:` variants re-theme automatically.
    - Settings screen: new "Theme" card with three options (System / Light /
      Dark) in the style of the Language card.
  - **Mobile auth screens from gluestack MCP patterns**:
    - Patterns fetched via the gluestack MCP server (`get_pattern`,
      `styling: nativewind`, `tokens: shadcn`, `accent: #2563EB`,
      `appName: Mentat`; free tier): `sign-in`, `sign-up`, `forgot-password`.
    - Pattern code saved to `src/components/patterns/{sign-in,sign-up,forgot-password}.tsx`;
      routes in `src/app/(auth)/` render them and wire them to the app
      (`api.login` / `api.register` / `api.forgotPassword`, i18n copy via
      `useLocale`, navigation via `expo-router`).
    - `lucide-react-native` and `expo-linear-gradient` installed via
      `npx expo install` (required by the patterns).
    - Apple / Google / passkey buttons from the sign-in pattern are kept as
      placeholders (toast "Coming soon" — no OAuth backend).
    - Demo-login hint kept on the sign-in screen.
    - New route `src/app/(auth)/forgot-password.tsx` (two-step: email →
      "Check your inbox" with resend countdown).
  - **Forgot-password backend** (`apps/next` + `packages/db`):
    - `password_resets` table (id, userId, token unique, expiresAt, usedAt) +
      drizzle migration (`pnpm db:generate`) + mobile `migrations.gen.ts`
      re-gen (`pnpm --filter mentat-mobile migrations`).
    - `POST /api/auth/forgot-password`: `{email}` → always `202 {ok:true}`
      (user-enumeration safe). For an existing user: 32-byte token, 15 min TTL,
      reset link sent via `sendResetEmail` stub which **logs to the server
      console** (no email provider yet). In non-production the response also
      carries `devResetUrl` so the loop is testable.
    - `POST /api/auth/reset-password`: `{token, password}` → verify token +
      TTL, set new scrypt hash, mark the token used, invalidate the user's
      sessions.
    - `WEB_BASE_URL` env (default `http://localhost:3000`) for the reset link.
  - **Web forgot/reset pages** (`apps/next/app`):
    - `/forgot-password` (auth-card style: email → success state with resend +
      back-to-login; dev link shown outside production).
    - `/reset-password?token=…` (new password + confirm → success → login).
    - Login page links to `/forgot-password`.
  - **i18n** (ru + en, both apps): `theme`, `theme_system`, `theme_light`,
    `theme_dark`, `forgot_password`, `forgot_title`, `forgot_cta`,
    `forgot_sent`, `forgot_sent_body`, `forgot_resend`, `reset_title`,
    `reset_cta`, `reset_done`, `reset_invalid`, `coming_soon` (mobile).
  - **Ops docs**: `OPS.md` updated (new env var, native dep → dev build note).

- Out (explicitly NOT doing in this stage):
  - Real email delivery (SMTP / provider) — the reset link is logged; the
    `sendResetEmail` stub is the swap point.
  - OAuth backends (Apple / Google / passkey) — buttons are placeholders.
  - Opening the reset link from the mobile app (e.g. `expo-web-browser`) —
    the link works in a browser.
  - gluestack patterns for the web auth pages — the web app is plain CSS (no
    NativeWind / gluestack there); the patterns serve as the layout spec for
    the mobile screens only.

## 3. Plan

1. Document the stage (`task.md`, `log.md`, `summary.md` stub) + register in
   the `docs/README.md` index.
2. Mobile theme: `src/store/theme.ts`; root layout wiring; settings "Theme"
   card; i18n keys.
3. Web theme: `globals.css` dark palette + `color-scheme`; root layout
   no-FOUC script; `components/theme-provider.tsx`; topbar toggle; i18n keys.
4. `npx expo install lucide-react-native expo-linear-gradient`.
5. Fetch pattern code (MCP `get_pattern`, format `code`) and save to
   `src/components/patterns/`; adapt to i18n + `api` + `expo-router`.
6. Wire the routes: `(auth)/login.tsx`, `(auth)/register.tsx`, new
   `(auth)/forgot-password.tsx`; add `api.forgotPassword` / `api.resetPassword`
   to the expo client.
7. Backend: `password_resets` schema + migration; `lib/email.ts` stub;
   `forgot-password` + `reset-password` routes; `WEB_BASE_URL`.
8. Web: `/forgot-password` + `/reset-password` pages, login-page link.
9. i18n keys in all four dictionaries (web ru/en, expo ru/en).
10. `OPS.md` updates (env var, dev-build note).
11. Verification (see 4) + `summary.md` + index status → `done`.

## 4. Acceptance criteria

- [x] Web: first visit follows the browser's color-scheme preference; the
      topbar toggle switches light ⇄ dark, the choice persists (localStorage),
      no flash on reload; login/register follow the theme.
- [x] Mobile: settings offer System / Light / Dark; the choice persists
      (SecureStore) and survives app restart; the whole app (incl. auth
      screens) re-themes; default is system.
- [x] Mobile sign-in / sign-up render the gluestack patterns with their motion
      and work against the API (register → login → logout intact; demo hint
      present; OAuth buttons show the "coming soon" toast).
- [x] Mobile "Forgot password" screen: valid email → success step with masked
      address and resend countdown; the API is called.
- [x] Backend: `forgot-password` always answers `202`; reset link appears in
      the server log (and as `devResetUrl` outside production);
      `reset-password` accepts a fresh token, rejects an expired/used one and
      changes the password (old password no longer logs in, sessions gone).
- [x] Web: `/forgot-password` works; `/reset-password?token=…` changes the
      password; login page links to `/forgot-password`.
- [x] `tsc --noEmit` clean in both apps, `expo lint` 0 issues, `next build`
      succeeds; curl smoke of the full forgot → reset → login loop passes.
