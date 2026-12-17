# Stage 0018 — Execution Log

> Live log. Append while working: what was done, key decisions, gotchas.
> Keep it factual and reproducible: commands, file paths, versions, results.

## 2026-12-17

### User report + root cause

User report (ru): app left running overnight; the calendar strip slid to
today (Dec 17) but the Health-tab entries became read-only / "inactive as
if yesterday's" — the user could not mark anything in the forms.

Root cause (code analysis): in `HealthLogPattern`
(`apps/expo/src/components/patterns/medication-reminders.tsx:2463`) and
`NutritionLogPattern` (`apps/expo/src/components/patterns/nutrition-log.tsx:517`)
`selected` is an **index (0–6) into the sliding 7-day window**, not a
date. Stage 0012's `useToday()` flips the window at midnight
(`[d−6…d]` → `[d−5…d+1]`); every index i then shows (old date of i)+1.
A user viewing yesterday (index 5) wakes up on the OLD today — now a
read-only past day — while the strip already shows the new today.
Stage-0012 verification missed it because its live-flip test started from
the LAST chip ("today"), which always follows the new day.

Behaviour confirmed with the user (question tool): on rollover the page
must JUMP TO "Сегодня" (new today, ACTIVE forms); the previously-viewed
day stays one tap left in the strip. Scope: Health + Food + anchor
hardening.

### Fix (4 files, working tree)

- `medication-reminders.tsx`:
  - new `localMidnight(d)` helper after `hm()`;
  - anchor clamp in `rowsToData()`:
    `const fresh = localMidnight(new Date()); const anchor =
    fresh.getTime() > now.getTime() ? fresh : now; const days =
    buildHealthWeek(anchor);` — the window anchor can never be OLDER than
    the real local day (covers both flip paths lost after an Android
    overnight freeze);
  - flip-detection effect in `HealthLogPattern` (ref on
    `days[todayIndex].iso` → on change `setSelected(todayIndex)` +
    `setExpandedId(null)`). The last-day iso changes ONLY on the rollover,
    so same-day query refetches never move the selection.
- `nutrition-log.tsx`: the same helper + clamp (`buildWeek(anchor)`) +
  flip-detection effect on `data.days[data.todayIndex].iso`.
- `use-today.ts`: NO production change (seam only, see below).

Stage gate (first pass): `pnpm --filter mentat-mobile typecheck` exit 0;
`npx tsc --noEmit` (apps/next) exit 0; `pnpm --filter @mentat/db
typecheck` exit 0; `npx eslint` on the two pattern files exit 0
(`npx expo lint` blocked by an env Node-version complaint v22.12.0 <
22.13.0 — `npx eslint` directly, stage-0012 precedent).

### User request: record today's vitals

«запиши в показания сегодняшний вес - 89,2кг» followed by «дополнительно
к весу … запиши утренние показатели - давление 126/79 и пульс 64». Done
through the app UI on the device (normal flow → local DB + outbox →
server), NOT by writing the backend DB directly.

### The device anomaly (installed build, long-lived process)

Before the weight could be entered, the device (running the Dec-16 18:48
install) showed an impossible-looking state on the Health tab:
«ЧЕТВЕРГ, 17 ДЕКАБРЯ» eyebrow + «Сегодня» title + chip 17 selected, yet
ALL forms read-only (weight/BP/pulse rows "—" at opacity 0.6, no
TextInput/OK buttons, no med checkbox in the accessibility tree). The
state PERSISTED across fresh re-renders triggered by chip taps
(chip-16 tap → Dec 16 page with recorded data ✓ JS alive; chip-17 tap →
Dec 17 «Сегодня» page still read-only).

Timeline established (adb + git + bundle forensics):

- APK on device: versionName 1.0.0, lastUpdateTime 2026-12-16 18:48:12;
  process PID 7430 started 2026-12-16 20:17:58 MSK (survived midnight).
- Pulled the installed `base.apk`; `assets/index.android.bundle` (Hermes
  bytecode, 8 179 676 B) sha256 == the server's last-built
  `app-release.apk` (built 2026-12-16 18:47) → the device runs exactly
  that intermediate stage-0017 build (final stage-0017 commit came at
  23:57, after the install).
- `git diff 2fb8207^ 2fb8207 -- <the 3 date-logic files>`: only the
  stage-0017 chart-button change in `medication-reminders.tsx` (18
  lines); `use-today.ts` / `nutrition-log.tsx` untouched by the commit.
- HEAD `slotEditable` (and stage-0011's, byte-identical):
  `if (d.iso === todayIso) return true; …` with
  `todayIso = localIso(new Date())` evaluated AT RENDER TIME. So a render
  at Dec 17 ~10:54 MSK of `days[6].iso = "2026-12-17"` MUST render
  editable forms. The observed (Dec 17 page + read-only after a fresh
  re-render) is logically unreachable in both HEAD and stage-0011 code
  with a correct clock.
- Clock forensics (`dumpsys time_detector`, full SystemClockTime debug
  log): the system clock was accurate ALL NIGHT — only two adjustments,
  both <1 s (04:34:45 MSK Dec 16 telephony/NITZ −779 ms; network NTP
  22:39:46 MSK Dec 16 −700 ms). No midnight jump. NITZ time suggestions
  received continuously through the night (23:13:59 Dec 16, 01:04:00 /
  01:58:53 / 02:18:16 / 02:53:58 Dec 17, 07:01:05, 07:34:26) — the phone
  was alive and time-correct; `persist.sys.timezone = Europe/Moscow`,
  `auto_time = 1`.
- Conclusion: the JS in the 18:47 intermediate build differs from HEAD
  in this area — most likely unrecorded working-tree WIP at build time
  (the stage-0017 evening ran several intermediate builds), or a JS
  runtime anomaly in the long-lived process. NOT reproducible in any
  build of known provenance; documented as-is.

Unblock + resolution: `adb shell am force-stop com.anonymous.mentatmobile`
+ relaunch → FRESH process immediately showed the Dec-17 «Сегодня» page
with ALL forms active (weight/BP/pulse EditTexts + OK buttons + med
checkboxes in the accessibility tree). The anomaly is a process-state
artifact of the long-lived install, resolved by a fresh launch.

### Vitals recorded (user request)

Device UI, Health tab «Утро», Dec 17:

- Вес: tap input → `mobile_type_keys "89,2"` → OK → row «89,2 кг ▼0,6»
  (delta vs Dec 16's 89,8), counter 0/4 → 1/4, toast «Сохранено».
- Давление: «126» in Сист., «79» in Диаст. → OK → row «126/79 мм рт. ст.»,
  counter 2/4, toast «Сохранено».
- Пульс: «64» → OK → row «64 уд/мин», counter 3/4 (4th item = the morning
  med group, not requested), toast «Сохранено».

Server-side verification (`apps/next/data/mentat.db`,
`SELECT … FROM health_entries WHERE date = '2026-12-17'`):
`weight/morning weight_kg=89.2` (created 07:59:33Z),
`bp/morning systolic=126 diastolic=79` (07:59:44Z),
`pulse/morning bpm=64` (07:59:49Z). («Сохранено» toast = server
acknowledged the outbox push.)

### Test APK A (fix + stage-0012-style seam)

Seam finished in `apps/expo/src/lib/use-today.ts` (marked "REVERT BEFORE
SHIPPING"): initializer boots from YESTERDAY
(`d.setDate(d.getDate() - 1)`); `schedule()` replaced the midnight
computation with `timer = setTimeout(sync, 15000);` (sync() itself is
production code). Typecheck exit 0 before the build.

Build: `cd apps/expo/android && JAVA_HOME=/home/ubz/tools/jdk-17
ANDROID_HOME=/home/ubz/Android/Sdk GRADLE_USER_HOME=/var/tmp/gradle-home
EXPO_PUBLIC_SERVER_URL=http://10.93.0.89:3000 ./gradlew assembleRelease
-PreactNativeArchitectures=arm64-v8a` → BUILD SUCCESSFUL in 2m37s →
`adb install -r`.

Device verification (Galaxy A56, device R5GL33BX2PZ, real account):

- Launch (~11:04 MSK): the hook booted from Dec 16 (seam), yet the Health
  tab IMMEDIATELY showed the window [Dec 11…Dec 17] + an editable Dec-17
  «Сегодня» (89,2 / 126/79 / 64 from the local DB) → **the anchor clamp
  self-heals on the very first render**: a fully stale hook state cannot
  pin the window to yesterday. (Consequence: with the clamp active the
  window never slides from stale→fresh mid-session, so the flip-reset's
  iso-change trigger is exercised in production exactly when the clamp
  slides the window — the same render pass; the snap is then guaranteed
  by the effect on the same data change.)
- The 15 s flip fired on all mounted hook instances (Home at launch,
  Health on tab mount, Food on tab mount): no crash, app logcat clean
  (0 error/exception/fatal lines), no UI jump (hook flip is a data
  no-op once clamped).
- Control (selection stability): tapped chip «15» (Dec 15, index 5) →
  page «ВТОРНИК, 15 ДЕКАБРЯ» with real recorded data (Вес 89,6 кг,
  meds 2/4 + 1/1), read-only as expected for a past day. The Health
  screen's OWN hook instance (booted Dec 16 on tab mount) flipped
  ~11:04:5x → data re-mapped (window unchanged, iso unchanged) →
  SELECTION STAYED ON CHIP 15 ✓ (same-day re-maps never move the
  selection).
- Food tab: clamped window [11…17], «четверг, 17 декабря / Сегодня»,
  0 ккал съедено (nothing eaten yet today) ✓.
- background→foreground (HOME key, 10 s, relaunch via `monkey`): no
  crash; Food still «Сегодня» = Dec 17; Health still on chip 15 ✓
  (the `AppState → active` path re-ran sync() + schedule() on every
  mounted instance — harmless).

Seam fully reverted: `git diff apps/expo/src/lib/use-today.ts` EMPTY
(file byte-identical to HEAD); `grep -rn "TEST|REVERT" apps/expo/src/`
→ only false positives («LATEST» in health-analytics.tsx, historical
stage-0013 comments).

Final stage gate (seam-free source): `pnpm --filter mentat-mobile
typecheck` exit 0; `npx eslint src/components/patterns/
medication-reminders.tsx src/components/patterns/nutrition-log.tsx
src/lib/use-today.ts` exit 0. (apps/next `tsc --noEmit` + @mentat/db
typecheck unchanged since the first-pass gate, both exit 0.)

### Final production APK (fix, no seam)

Same gradle command → BUILD SUCCESSFUL in 1m59s (APK 44 726 084 B,
11:08). force-stop + `adb install -r` + launch:

- Health tab fresh launch: «ЧЕТВЕРГ, 17 ДЕКАБРЯ / Сегодня», chip 17
  selected, saved rows render (89,2 кг / 126/79 мм рт. ст. / 64 уд/мин),
  med sections present ✓.
- background→foreground cycle: clean (0 errors in the app's logcat) ✓.
