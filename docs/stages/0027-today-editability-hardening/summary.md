# Stage 0027 — Final Report

**Completed:** 2026-12-21

## 1. What was done

**Incident.** After the Dec 20 → 21 midnight rollover the Health tab's
«Сегодня» page showed the new date but its entry forms stayed
read-only in the long-lived app process (PID 9659, alive since Dec 20
~14:52 MSK, slept through midnight in a restricted standby bucket).
The user's morning marks of Dec-20 evening/bedtime meds at Dec 21
12:10 MSK were only possible because the process's JS local-date
interpretation had drifted from the system clock.

**Forensics (full record in log.md).** The installed APK's JS was
proved byte-identical to the HEAD source (APK SHA-256 match with this
machine's build artifact + source-map `sourcesContent` diff of every
app file), the system clock was accurate all night (sub-second NTP
corrections only; the malformed NITZ `+12,00` offset suggestions were
all rejected by TimeDetector), and the JS epoch was correct
(`recorded_at` UTC instants exact) — while the engine's local-date
interpretation diverged. The observed UI state («Сегодня = Dec 21»
window + read-only Dec-21 page) is provably unreachable in HEAD logic
with any healthy monotonic engine clock → process-state JS-engine
artifact, the same failure class as the stage-0018 incident (there the
APK-level explanation was proven; here it is excluded, so this one is
engine-level). A fresh process (force-stop + relaunch at 12:36 MSK)
immediately showed the correct ACTIVE «Сегодня».

**Fix (2 files, client-only):**

- `apps/expo/src/components/patterns/medication-reminders.tsx` —
  `slotEditable` is now a UNION: a day is editable if it is the
  wall-clock today **OR** the window's last day (`windowTodayIso =
  days[todayIndex].iso`, already computed for the stage-0018
  flip-reset). The «Сегодня» label (`isToday = selected ===
  todayIndex`) and the window come from earlier-computed state while
  the old `slotEditable` read `new Date()` fresh at render time — the
  label and editability could disagree; after the fix the page the UI
  labels «Сегодня» is editable at minimum, so they cannot. On a
  healthy engine the two days coincide (stage-0018 anchor clamp), so
  normal operation is unchanged. The late-evening exception
  (yesterday's evening/bedtime editable before 06:00 local) stays
  wall-clock based.
- `apps/expo/src/lib/use-today.ts` — the one-shot midnight timer now
  re-arms after firing (`onMidnight = sync + schedule`). Previously
  only the `AppState → active` handler re-armed it, so a process
  crossing midnight in the foreground had no timer left for the
  following nights. (The hook's doc comment already claimed
  "re-armed after it fires" — the code now matches the doc.)

**Docs/ops.** Stage docs (this folder) with the full forensic record;
index row in `docs/README.md`; `docs/OPS.md` gained the provenance
convention (record git HEAD + APK SHA-256 + JS bundle SHA-256 in every
stage log at build/install time — the source-map diff made this
incident's attribution take minutes; standardize it).

## 2. Verification

- `pnpm --filter mentat-mobile typecheck` → exit 0.
- `npx eslint src/components/patterns/medication-reminders.tsx
  src/lib/use-today.ts` → exit 0 (`npx expo lint` remains a no-op on
  this machine's Node v22.12.0 — established precedent).
- Release APK (arm64-v8a, JS-only incremental, 2m 5s) built from
  `git HEAD 6c32ec9` + the two working-tree changes; APK SHA-256
  `d888a250…b7906b`, bundle SHA-256 `119a0f70…8c67`; the fresh
  source map's `sourcesContent` proves the built files are
  byte-identical to the working tree (union + `onMidnight` present).
- Installed on the Galaxy A56 (`lastUpdateTime = 2026-12-21
  12:43:08 MSK`), device-verified at ~12:47 MSK: «Сегодня» (Dec 21)
  page ACTIVE (vital inputs + OK + med checkboxes), Dec-20 page
  fully recorded and read-only (no inputs/checkboxes after 06:00
  local), window [15..21], titles/labels correct, logcat clean for
  the new process, no user data written during verification.

## 3. Gotchas worth remembering

- **Source maps are the attribution goldmine.** The Dec-18 build tree
  (incl. `index.android.bundle.map` with `sourcesContent`) survived
  in `android/app/build/generated/sourcemaps/react/release/` and made
  "installed JS == HEAD" a 10-minute proof. Any `expo prebuild` wipes
  `android/app/build/` — the provenance convention in OPS.md exists
  so the hashes survive even when the tree doesn't.
- **`dumpsys time_detector` "Telephony suggestion history" shows NITZ
  raw strings** — this incident's `+12,00` offset field anomaly was
  found there. Suggested epochs that don't match the current clock
  are rejected (they never enter the "Time change log"), so a bad
  modem suggestion cannot corrupt the system clock — but read the raw
  strings when a "clock" incident occurs.
- **`recorded_at` (epoch) vs `date` (UI day) pairs in the server DB
  are a timeline of the app's local-date behaviour.** Comparing the
  two across all rows localizes "when did the app's date
  interpretation first go wrong" without any device access.
- The failure state itself is NOT reproducible on demand (engine
  internals); the fix is verified by its normal-case no-op property +
  the fresh-process resolution of the live incident.

## 4. Hand-offs

- The Hermes-internal mechanism of the overnight local-date drift is
  unidentified (not reproducible from this repo). If the incident
  recurs, add a temporary startup log of
  `new Date().toISOString()` + `localIso(new Date())` +
  `Date.prototype.getTimezoneOffset.call(new Date())` to pin the
  engine state at boot, and/or check upstream Hermes/RN issues for
  timezone-handling bugs in long-lived Android processes.
- The user's two Dec-21-12:10 MSK marks (Миртазапин evening + bedtime,
  date=2026-12-20) are semantically correct (catching up yesterday's
  missed doses) — no data repair was performed or needed.
- No `git commit` / `git push` performed (repo rule: only on the
  user's explicit command) — all stage-0027 changes sit in the
  working tree.
