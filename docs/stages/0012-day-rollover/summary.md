# Stage 0012 — Final Report

**Completed:** 2026-12-15

## 1. What was done

**Bug:** the app's "today" was evaluated from `new Date()` at
render/map time only. The memo deps of the Health/Food screens are
DB rows, and the Home card re-renders only on data changes — so an
app kept alive across midnight kept showing yesterday ("Сегодня =
14 декабря") forever. Reproduced live on the device (old build,
device clock Tue Dec 15 00:32 MSK, Health tab showed
`ПОНЕДЕЛЬНИК, 14 ДЕКАБРЯ / Сегодня`).

**Fix — new hook + 3 screens wired** (mobile-only; backend has no
"today" UI, AI actions already compute the date at application
time):

- `apps/expo/src/lib/use-today.ts` (new, ~80 lines, no new deps):
  - `localIso(d)` — local-time `YYYY-MM-DD` (same convention as the
    Food/Health patterns);
  - `useToday()` — returns the current local calendar day as a
    local-midnight (00:00) `Date`, flipping to the next day on two
    paths: (1) a `setTimeout` scheduled at the next local midnight
    (+1 s buffer); (2) an `AppState` change → `active` listener that
    re-checks every time the app comes to the foreground (backgrounded
    Android apps freeze JS timers — this path covers "slept with the
    app open, opened it in the morning"). Setting an identical value
    bails out of re-render.
- `apps/expo/src/app/(tabs)/health.tsx` — `const today = useToday()`
  is the 7-day window's anchor (`rowsToData(health, meds, today)`)
  and a memo dep → the window slides to the new day when the hook
  flips; "Сегодня"/eyebrow/selection follow automatically
  (selection stays at index 6 = last day).
- `apps/expo/src/app/(tabs)/food.tsx` — same wiring
  (`rowsToData(food, today)`).
- `apps/expo/src/app/(tabs)/index.tsx` (Home) — `useToday()` so the
  "Сегодня" card re-renders at midnight; the local `today()` helper
  replaced by the shared `localIso`.
- `apps/expo/src/components/patterns/medication-reminders.tsx` —
  `rowsToData`'s `lateEvening` flag now evaluated from `new Date()`
  (wall clock) instead of the `now` parameter: the stage-0012 anchor
  is midnight by definition (hours = 0 all day), which would have
  pinned "late evening" (previous day's evening + bedtime editable)
  true all day. Default-arg callers (sample mode) are unchanged.
- **Bonus fix found during verification** (`index.tsx`): the card's
  kcal filter used `eatenAt.slice(0, 10)` — the UTC date of the ISO
  string — so entries logged between local 00:00–03:00 (UTC+3) never
  counted on Home's "Сегодня" card while the Food tab (local-day
  grouping) did. Now `localIso(new Date(x.eatenAt)) === t0` — the
  stage-6 comment already stated the local day was the intent.

## 2. Verification

- Stage gate: `npx tsc --noEmit` exit 0; `npx eslint` on all touched
  files — 0 errors / 0 warnings (eslint's reporting verified with a
  deliberately broken file).
- **Production build on the Galaxy A56** (arm64-only release APK,
  `adb install -r`, fresh launch): Home card re-filtered by Dec 15;
  Health `ВТОРНИК, 15 ДЕКАБРЯ / Сегодня`, strip [9..15], the 14th
  keeps all its data (weight 74,5 ▼0,5, BP 125/80, pulse 72,
  Аторвастатин) with title `понедельник` (no longer "Сегодня");
  Food `вторник, 15 декабря / Сегодня`, [9..15], the 14th shows
  "14 позиций / 1 953 ккал".
- **Live flip (temporary test build):** seams = boot "from
  yesterday" + "midnight" after 15 s (`sync()` itself is production
  code). Launch showed the user's exact bug state
  (`ПОНЕДЕЛЬНИК, 14 ДЕКАБРЯ / Сегодня`, [8..14]); ~15 s later, with
  no user action, Health flipped to `ВТОРНИК, 15 ДЕКАБРЯ / Сегодня`
  and the strip slid to [9..15] (screenshot
  `/tmp/opencode/stage0012-flip-health.png`); the lazily-mounted Food
  tab flipped on its own timer too. Seams fully reverted, final
  build re-verified.
- **Real edge case:** the user logged "сливы" 70 g / 35 kcal at
  local 00:36:55 MSK (Dec 15) in the OLD app still showing Dec 14 —
  the entry's local day was outside the old [8..14] window, i.e.
  silently invisible. New build: on Dec 15 in Food ("Съедено
  35 ккал") AND now on Home's "Сегодня" card (35 kcal — proof of the
  UTC-filter fix).
- Background → foreground cycle on the final build: no crash, state
  intact (`AppState → active` path).

## 3. Gotchas worth remembering

- expo-router 58 (React Navigation) mounts bottom-tab screens
  **lazily on first visit** — each screen's `useToday()` starts when
  that screen first mounts. That's fine in production (a screen
  first opened after midnight initializes from the wall clock), but
  it surprised the test: the Food tab showed the stale test state
  until its own 15 s timer fired.
- `rowsToData(rows, …, now)`'s `now` became a WINDOW ANCHOR, not
  "the moment" — any wall-clock-dependent derivation (like
  `lateEvening`) must come from `new Date()` at map time, not from
  the anchor. Documented in the function's doc comment.
- Live-flip testing without a fake clock: instead of shifting
  "midnight" forward, the test build booted the hook from YESTERDAY
  and let the production `sync()` (wall clock) correct it after 15 s
  — so the observed flip was the real code path with a compressed
  wait.
- The agent's `pnpm dev` background shell died on the 600 s command
  timeout and took the backend + ASR down mid-verification;
  restarted detached (`setsid nohup … > /tmp/mentat-dev.log 2>&1 &`).
- The device clock and the server clock were both used as the
  ground truth for "today" — keep `adb shell date` in the
  verification checklist for date-sensitive stages.

## 4. Hand-offs

- The dev stack is NOT permanent: after a server reboot it must be
  restarted (`cd /var/www/mentat && pnpm dev`, or make it a
  systemd/pm2 unit — OPS.md already flags this).
- The real overnight crossing (app alive across the ACTUAL midnight
  tomorrow) is the one scenario not exercised on device; the
  test-shifted flip exercises the identical code path, and the
  foreground re-check adds the background-freeze safety net.
- Tasks and Money tabs are still static sample-data reconstructions
  (hardcoded Nov 16–22 week) — they will show "wrong" days until
  their real-data stages; out of scope here by design.
- `eatenAt` remains a UTC ISO string in storage (no schema change);
  all display/grouping now goes through local-day conversion
  (`localIso`). A future cleanup could store the local day explicitly
  for food entries, like `health_entries.date` already does.
