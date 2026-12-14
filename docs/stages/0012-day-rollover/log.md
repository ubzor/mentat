# Stage 0012 — Execution Log

> Live log. Append while working: what was done, key decisions, gotchas.
> Keep it factual and reproducible: commands, file paths, versions, results.

## 2026-12-15

- Root cause confirmed: "today" in Home (`(tabs)/index.tsx` local
  `today()`), Health (`(tabs)/health.tsx` → `rowsToData(health, meds)`
  in `useMemo([health, meds, user])`) and Food (`(tabs)/food.tsx` →
  `rowsToData(food)` in `useMemo([food, user])`) is evaluated from
  `new Date()` at render/memo time only. The memo deps are DB rows —
  no data event fires at midnight, so nothing recomputes the 7-day
  window and the stale "Сегодня = 14 декабря" persists. A fresh launch
  after midnight is correct (fresh `new Date()` at startup), which
  matches the report: the bug appears only when the app's JS stayed
  alive across midnight (no force-quit).
- Plan agreed with the user (2026-12-15, ~00:20 MSK): `useToday()`
  hook (midnight timer + `AppState → active` re-check) wired into
  Home/Health/Food; live-flip verification via a temporary test build
  with "next midnight" shifted ~15 s into the future.
- Implemented: `apps/expo/src/lib/use-today.ts` (new; `localIso` +
  `useToday()` returning the local-midnight `Date` of today — the
  window anchor). `health.tsx` + `food.tsx`: `const today =
  useToday()` in the `useMemo` deps, passed as `now` to
  `rowsToData`. `index.tsx` (Home): local `today()` helper replaced by
  `localIso(useToday())`. `medication-reminders.tsx` `rowsToData`:
  `lateEvening` now evaluated from `new Date()` (wall clock) instead of
  the `now` anchor — the stage-0012 anchor is midnight by definition
  (hours = 0 all day), which would pin `lateEvening` true forever; the
  default-arg path (standalone/sample) is unchanged.
- Stage gate PASSED: `npx tsc --noEmit` exit 0; `npx eslint` on all 5
  touched files — 0 errors / 0 warnings (verified eslint actually
  reports: a deliberately appended unused variable was flagged).
- **Baseline (bug reproduced live on device, old build kept alive
  across midnight):** device clock `Tue Dec 15 00:32 MSK 2026`;
  Health tab on the still-running app shows eyebrow
  `ПОНЕДЕЛЬНИК, 14 ДЕКАБРЯ` + title `Сегодня`, week strip ends at the
  14th — exactly the user's report (`mobile_list_elements_on_screen`,
  refs @e11/@e12).
- Server restart ~00:3x MSK killed the background gradle build and the
  `pnpm dev` stack (backend :3000 + ASR :8100 both down); restarted
  both (turbo `pnpm dev` at repo root; gradle build relaunched).
- **Production build verified on device** (APK 00:35 MSK, arm64-only,
  `adb install -r`, force-stop + fresh launch):
  - Home: "Сегодня" card shows kcal **0** (all demo food entries are
    from Dec 14 — correct for a fresh Dec 15).
  - Health: eyebrow `ВТОРНИК, 15 ДЕКАБРЯ` + title `Сегодня`; week
    strip = 9 (ср) … 15 (вт, selected) — the window slid from [8..14]
    to [9..15]; "Утро" 0/4 (empty new day); regimen rows present.
  - Health → 14th in the strip: `ПОНЕДЕЛЬНИК, 14 ДЕКАБРЯ` + title
    `понедельник` (no longer "Сегодня"), all Dec-14 data intact:
    weight 74,5 кг ▼0,5 (vs 75,0 on the 13th), BP 125/80, pulse 72,
    "За 2 часа до сна" with Аторвастатин 20:30.
  - Food: header `вторник, 15 декабря` + `Сегодня`, strip 9–15,
    "Съедено 0 ккал" / "Пока ничего не записано"; 14th → title
    `понедельник`, "14 позиций", 1 953 ккал — all entries on the
    correct day.
- Live-flip test (in progress): temporary seams in `use-today.ts` —
  (1) useState initializer boots from YESTERDAY (`d.setDate(d.getDate() - 1)`),
  (2) `schedule()` fires `sync()` after 15 s instead of at the real
  next midnight. Test build = "app kept alive across midnight"
  compressed to ~20 s: launch shows Dec 14 as "Сегодня", then the
  hook flips to the real current day (Dec 15) without any restart.
  `sync()` itself is the production code (reads the wall clock).
- **Live-flip test PASSED** (test APK installed ~00:39 MSK):
  - Launch, Health tab: `ПОНЕДЕЛЬНИК, 14 ДЕКАБРЯ` + `Сегодня`, strip
    [8..14], the 14th selected with all its Dec-14 data shown as
    "today's" — the user's reported bug state, reproduced.
  - ~15 s later, NO user action: header became `ВТОРНИК, 15 ДЕКАБРЯ`
    + `Сегодня`, strip slid to [9..15] with the 15th selected,
    "Утро" 0/4 with empty inputs (fresh day) — screenshot
    `/tmp/opencode/stage0012-flip-health.png`.
  - Food tab (mounted lazily on first visit — expo-router 58 mounts
    tab screens on first tap, so its hook started from the test
    "yesterday" too): showed `понедельник, 14 декабря` + `Сегодня`
    [8..14], then flipped on its own 15 s timer to `вторник, 15
    декабря` + `Сегодня` [9..15].
- **Real edge case captured during the test:** the user logged
  "сливы" 70 g (35 kcal) at local 00:36:55 MSK on Dec 15 — after
  midnight, in the OLD app still showing Dec 14 as "Сегодня". The
  entry's local day is Dec 15, i.e. OUTSIDE the old app's [8..14]
  window — it was silently invisible there. New build: appears on
  Dec 15 in Food ("Съедено 35 ккал", "Остаток 2 065").
- **Home card kcal quirk found + fixed** (in scope of the stage's
  "today" semantics): `kcalToday` filtered by
  `eatenAt.slice(0, 10)` — the UTC date of the ISO string — so an
  entry logged at local 00:00–03:00 (UTC+3) never counted on Home's
  "Сегодня" card (showed 0 while Food showed 35 kcal for Dec 15).
  Now `localIso(new Date(x.eatenAt)) === t0`, same local-day grouping
  as the Food tab (the stage-6 comment in index.tsx already stated
  the local day was the intent). Re-verified on the final build.
- Test seams REVERTED in `use-today.ts` (grep "TEST" → nothing);
  final `tsc --noEmit` + `eslint` clean; final production build
  running.
- `pnpm dev` (agent background shell) died on the 600 s command
  timeout ~00:43 MSK — restarted DETACHED
  (`setsid nohup pnpm dev > /tmp/mentat-dev.log 2>&1 &`) so it
  outlives shell-command timeouts; backend :3000 (401) + ASR :8100
  (`{"status":"ok","model":"v4_rnnt"}`) healthy. Worth making
  permanent via systemd/pm2 in a later ops task (OPS.md already
  notes this).
- **Final production APK verified on device** (built 1m 52s,
  installed ~00:5x MSK, force-stop + fresh launch):
  - Health: `ВТОРНИК, 15 ДЕКАБРЯ` + `Сегодня`, strip [9..15].
  - Food: `вторник, 15 декабря` + `Сегодня`, [9..15], "Съедено
    35 ккал" (the 00:36 сливы) / "Остаток 2 065".
  - Home: "Сегодня" card kcal = **35** (was 0 with the old
    UTC-`slice(0,10)` filter — the local-day grouping fix works).
  - Background → foreground cycle (HOME key + relaunch): no crash,
    date + state intact (the `AppState → active` re-check path).
- Stage complete; device left on the final production build,
  demo user logged in. Screenshot of the live flip:
  `/tmp/opencode/stage0012-flip-health.png`.
