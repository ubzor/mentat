# Stage 0027 — Execution Log

> Live log. Append while working: what was done, key decisions, gotchas.
> Keep it factual and reproducible: commands, file paths, versions, results.

## 2026-12-21

### Incident report (user, ~12:16 MSK)

«в 12 ночи дата в календарях сменилась но сегодняшние формы до сих пор
не активны» — after the Dec 20 → 21 midnight rollover, the Health tab's
«Сегодня» page shows the new date (Dec 21) but the entry forms are
read-only/inactive. The user opened the app at 12:10:05 MSK, marked
yesterday's (Dec 20) evening + bedtime med group (Миртазапин) at
12:10:24–27 MSK, backgrounded the app at 12:16:22 MSK.

### Device forensics

- Installed APK: `versionName 1.0.0`, `lastUpdateTime = 2026-12-18
  16:08:56 MSK` (the stage-0026-era build; installed BEFORE the
  stage-0026 commit at 22:01 — provenance matters, see bundle forensics).
- Process PID 9659 alive since ~2026-12-20 14:52 MSK — survived midnight
  inside the app process (standby buckets idle → restricted overnight).
- Usagestats: last foreground Dec 20 23:21:00 (2 s), first foreground
  today Dec 21 12:10:05.
- Live repro at 12:22 MSK: Health tab shows
  «ПОНЕДЕЛЬНИК, 21 ДЕКАБРЯ / Сегодня», strip [15…21] with chip 21
  selected, but NO EditText / OK buttons / med checkboxes = read-only
  render (`showForm = editable && !recorded`; dimmed rows at opacity
  0.6).
- JS liveness proof: tap chip «20» → page switches to Dec 20 with the
  real recorded data (4/4, 89 кг ▲0,4, 126/88, 65 уд/мин, «Отмечено» ×2)
  → JS thread alive and stateful.
- Decisive test at 12:26 MSK: tap chip «21» → a fresh user-triggered
  re-render of the «Сегодня» page at wall time Dec 21 12:26 MSK (clock
  verified correct) → the form is STILL read-only.
- Edit-mode toggle at 12:26 MSK (forces `setEditMode(true)` → full
  re-evaluation) → still read-only → rules out "stale render nobody
  re-rendered".
- Full re-dump at 12:33 MSK confirms: «ПОНЕДЕЛЬНИК, 21 ДЕКАБРЯ /
  Сегодня», chip 21 [selected], window [15..21], «Утро 0/4» with
  «—» values and no inputs, med groups without checkboxes.
- Food tab checked at ~12:27 MSK: «Сегодня» with the Add button PRESENT
  → Food editability (pure index logic `isToday = selected ===
  data.todayIndex`, nutrition-log.tsx L738) unaffected.

### Bundle forensics (APK == HEAD proof)

- Pulled the installed `base.apk` → `/tmp/opencode/apk/base.apk`
  (44,716,752 B). SHA-256:
  `090dee65020fdee0899a161ca7f82e7d9d459c05f75dfad399e73bc9598a912d` —
  byte-identical to this machine's
  `apps/expo/android/app/build/outputs/apk/release/app-release.apk`
  (built Dec 18 16:07).
- Extracted the Hermes bundle → `/tmp/opencode/apk/index.android.bundle`
  (8,266,708 B). SHA-256:
  `6822e42d525009f704bcb84273bc4eec0fad4248849f4ce63c161ba0a7329d19`.
- The Dec-18 build tree survived with the SOURCE MAP:
  `apps/expo/android/app/build/generated/sourcemaps/react/release/index.android.bundle.map`
  (21,798,263 B, includes `sourcesContent`).
- Extracted every app source file from the build-time source map and
  diffed against the working tree at HEAD (`6c32ec9`):
  - `src/lib/use-today.ts` — IDENTICAL
  - `src/components/patterns/medication-reminders.tsx` — IDENTICAL
  - `src/components/patterns/nutrition-log.tsx` — IDENTICAL
  - `src/app/(tabs)/health/index.tsx`, `src/app/(tabs)/food/index.tsx`,
    `src/app/(tabs)/index.tsx`, `src/data/local.ts`, `src/data/sync.ts`,
    `src/store/auth.ts` — IDENTICAL
  ⇒ **the installed JS is byte-identical to the HEAD source.** The
  "stale APK / WIP in the build" hypothesis (the stage-0018 explanation)
  is RULED OUT for this incident.
- No hardcoded date literals in the bundle (only the Tasks-tab sample
  data 2026-11-16…22); `grep -c "Date.prototype"` on the bundle = 0 →
  no JS-level Date patching anywhere in the final bundle — `Date` is
  purely engine-level (Hermes).

### Clock forensics

- `adb shell dumpsys time_detector`: only sub-second NTP corrections in
  the "Time change log"; last applied 2026-12-21 11:20:39 MSK
  (−791 ms). No midnight jump. System clock accurate all night.
- **NITZ anomaly (new detail vs stage-0018)**: the telephony NITZ
  signals carried a malformed offset field `+12,00`, e.g.
  `mOriginalString=26/12/21,00:44:39+12,00` with
  `mZoneOffset=10800000` (+3 h). Android's decoded
  `mCurrentTimeMillis` equals the local wall-clock time interpreted as
  UTC (i.e. the suggested epoch is 3 h AHEAD of the true epoch).
  TimeDetector rejected every one of them (none appears in the "Time
  change log") → the system clock was never corrupted by the modem
  suggestions. (The base station broadcasting +12:00 for a Moscow
  network is an operator-side oddity, irrelevant to the app.)
- Device timezone now: `persist.sys.timezone = Europe/Moscow`;
  `settings get system time_zone` = null; `settings get secure
  time_zone` = null; status bar correct (logcat QSClock:
  `ZoneInfo[id="Europe/Moscow", mRawOffset=10800000]` at 12:28–12:33
  MSK); `adb shell date` = correct MSK.

### Server-DB forensics (JS local-date behaviour over time)

`apps/next/data/mentat.db`, `health_entries`:

- All rows Dec 15 → Dec 20 09:13 MSK: row `date` == the MSK calendar
  day of `recorded_at` (no divergence ever).
- FIRST divergent rows (the only ones):
  - `med/evening  date=2026-12-20  Миртазапин  recorded_at=2026-12-21T09:10:24.627Z` (= 12:10:24.627 MSK)
  - `med/bedtime  date=2026-12-20  Миртазапин  recorded_at=2026-12-21T09:10:27.356Z` (= 12:10:27.356 MSK)
- `recorded_at = nowIso() = new Date().toISOString()` — epoch-based,
  timezone-independent ⇒ **JS's epoch was correct at 12:10:27 MSK.**
- For the UI to allow marking Dec-20 evening/bedtime at that moment,
  HEAD's `slotEditable` requires JS local date = Dec 20 (branch 1) or
  JS local date = Dec 21 with hour < 6 (the late-evening branch with
  `lateEvening` frozen in the memo).

### Unreachable-state proof (HEAD logic × healthy engine clock)

Facts at Dec 21 12:10–12:35 MSK (system = Dec 21 12:xx MSK correct,
TZ Europe/Moscow):

1. Dec-21 page render read-only ⇒ `slotEditable` false for EVERY slot
   ⇒ `localIso(new Date()) ≠ "2026-12-21"` at render time (nothing was
   recorded on Dec 21, so `showForm = editable && !recorded` collapses
   to `editable`).
2. Window [15..21] ⇒ the anchor's LOCAL date fields (read under the
   engine's current offset inside `buildHealthWeek`) = Dec 21 at memo
   time; `rowsToData` anchor = `max(hookState, localMidnight(new Date()))`
   (stage-0018 clamp).
3. Exhaustive check over (offset at memo time, offset at render time,
   epoch shift) with real timezones: NO combination yields BOTH
   "anchor local date = Dec 21" AND "render-time local date ≠ Dec 21"
   at that instant — e.g. hook state set at midnight with +3 (epoch
   Dec 20 21:00Z) reads back as local Dec 20 under any offset ≤ −10 h
   at render time (window would be [14..20]); offsets that keep the
   window [15..21] at render time keep the render-time local date =
   Dec 21 (page editable).
⇒ The observed state is **unreachable in HEAD's code with any healthy
monotonic engine clock (epoch + consistent offset)**. The long-lived
engine (PID 9659) was in an internally inconsistent state: its
local-date interpretation had diverged from the system clock
(while its epoch remained correct).

### Decisive experiment

- 12:36:51 MSK: `adb -s R5GL33BX2PZ shell am force-stop
  com.anonymous.mentatmobile` → relaunched the app (fresh process,
  fresh Hermes engine).
- Result at ~12:38 MSK: Health tab «ПОНЕДЕЛЬНИК, 21 ДЕКАБРЯ / Сегодня»,
  chip 21 selected, «Утро 0/4» with ACTIVE forms — EditText+OK for
  Вес / Давление (Сист. + Диаст.) / Пульс, med-group checkboxes
  («Отметить приём этого времени как принятый») on the morning and
  bedtime groups. **Bug gone in the fresh engine.**
⇒ Confirmed: **process-state artifact** — the same failure class as the
stage-0018 documented incident ("a JS-runtime anomaly in the long-lived
process"), but this time the APK-level explanation is excluded
(APK == HEAD byte-for-byte) — it is a JS-engine-level anomaly whose
internal mechanism is not reproducible from this repo.

### Data integrity

The user's two morning marks (Миртазапин evening + bedtime,
date=2026-12-20) are at Dec 21 12:10 MSK = catching up YESTERDAY's
missed evening/bedtime doses (Dec 21's own evening/bedtime had not
happened yet). `date=2026-12-20` matches the user's intent →
**no data repair needed** (confirmed with the user in the plan
discussion).

### Fix implementation

1. `apps/expo/src/components/patterns/medication-reminders.tsx`
   `HealthLogPattern.slotEditable` (L2527-2555):
   ```ts
   if (d.iso === todayIso || d.iso === windowTodayIso) return true;
   ```
   `windowTodayIso = days[todayIndex].iso` is already computed for the
   stage-0018 flip-reset effect (L2509) — zero new state. Rationale:
   on a healthy engine the two days coincide (the stage-0018 anchor
   clamp keeps the window's last day from lagging the real local day),
   so normal operation is byte-for-byte unchanged; in the drift state
   the page the UI labels «Сегодня» is editable no matter what the
   render-time wall clock says. The late-evening exception
   (`lateEvening && d.iso === yesterdayIso && evening/bedtime`) stays
   wall-clock based (it is intrinsically a wall-clock rule).
   Note the divergence this fixes: the «Сегодня» LABEL
   (`isToday = selected === todayIndex`, L2790) and the window come
   from earlier-computed state, while the old `slotEditable` read
   `new Date()` fresh at render time — the label and editability could
   disagree; after the fix they cannot (editability follows the labeled
   day at minimum).
2. `apps/expo/src/lib/use-today.ts`: the midnight timer is one-shot —
   after it fired, nothing re-armed it (only the `AppState → active`
   handler called `schedule()`). A process crossing midnight in the
   FOREGROUND (timer fires, app never backgrounded) would have no timer
   left for the following nights. Fix: `onMidnight = () => { sync();
   schedule(); }` scheduled instead of bare `sync`. (The hook's doc
   comment already claimed "re-armed after it fires" — the code now
   matches the doc.)

### Stage gate

- `pnpm --filter mentat-mobile typecheck` → exit 0.
- `npx eslint src/components/patterns/medication-reminders.tsx src/lib/use-today.ts`
  → exit 0 (`npx expo lint` remains a no-op on this machine's Node
  v22.12.0 — established precedent, stage-0012/0018/0024…).

### Build + device pass

- **Provenance (stage-0027 convention, first use):**
  - git HEAD at build time: `6c32ec9` (+ the two uncommitted stage-0027
    source files in the working tree).
  - New APK: `android/app/build/outputs/apk/release/app-release.apk`,
    44,715,724 B, built 2026-12-21 12:42 MSK
    (`./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a`,
    both EXPO_PUBLIC_* env vars per OPS.md), BUILD SUCCESSFUL in 2m 5s
    (JS-only incremental).
  - APK SHA-256:
    `d888a25025211ee3e3b39a7fcb48a3b1a74cf1280ff89a48cd5adad18eb7906b`
    (vs the incident APK
    `090dee65020fdee0899a161ca7f82e7d9d459c05f75dfad399e73bc9598a912d`).
  - New JS bundle
    (`android/app/build/generated/assets/react/release/index.android.bundle`)
    SHA-256:
    `119a0f709c5a7cc7185d5bd6d7c1c69cc0704a7959d0133e8e7318a943c78c67`
    (vs the incident bundle
    `6822e42d525009f704bcb84273bc4eec0fad4248849f4ce63c161ba0a7329d19`).
  - Bundle ↔ source cross-check via the fresh source map's
    `sourcesContent`: the built `medication-reminders.tsx` and
    `use-today.ts` are byte-identical to the working tree (with the
    fix); the union (`d.iso === todayIso || d.iso === windowTodayIso`)
    and `onMidnight` are present in the built source.
- `adb install -r` on the Galaxy A56 (R5GL33BX2PZ) → Success,
  `lastUpdateTime = 2026-12-21 12:43:08 MSK`.
- App relaunched (fresh process PID 13438), entered the dashboard
  directly (session survived the reinstall — stage-0022 behavior).
- **Device verification (~12:47 MSK):**
  - Health tab «ПОНЕДЕЛЬНИК, 21 ДЕКАБРЯ / Сегодня», chip 21 selected,
    window [15..21]: «Утро 0/4» with ACTIVE forms — EditText + OK for
    Вес / Давление (Сист. + Диаст.) / Пульс, med-group checkboxes
    («Отметить приём этого времени как принятый») on the morning and
    bedtime groups. (Same healthy-clock state the fresh engine showed
    at 12:38 — expected; with a healthy clock the union is a
    no-op, by design.)
  - Tap chip «20» → «ВОСКРЕСЕНЬЕ, 20 ДЕКАБРЯ» (subtitle = weekday, NOT
    «Сегодня»), chip 20 selected: «Утро 4/4» with all recorded values
    and NO inputs, morning med group «Отмечено» (Локрен/ Золофт/
    Флуоксетин), «За 2 часа до сна 1/1» med group «Отмечено»
    (Миртазапин), NO checkboxes → the Dec-20 page is read-only at
    12:47 MSK (after the 06:00 local deadline) — normal past-day
    behavior unchanged.
  - Food tab untouched by the change (index-based editability); not
    re-verified (diff scope provably limited to the two changed files).
  - logcat clean for the new process (only `ReactNativeJS(13438):
    Running "main"`; the single AndroidRuntime stack in the buffer is
    a stale 2026-12-17 crash of ru.yandex.disk, unrelated).
- No writes to the user's data during verification (no vital saved, no
  dose marked — inspection only).
