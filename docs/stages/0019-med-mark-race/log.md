# Stage 0019 — Execution Log

> Live log. Append while working: what was done, key decisions, gotchas.
> Keep it factual and reproducible: commands, file paths, versions, results.

## 2026-12-17

### User report

«проверь - почему-то когда я первый раз отметил приём препаратов - оно не
отметилось, сверху появился нотификейшн "Отмена". второй раз когда я
нажал на чекбокс - опять появился тот же нотификейшн "Отмена" но
визуально статус сменился на "отмечено". И давай сразу сделаем чтобы у
отмеченных вместо чек-бокса выводилась изумрудная надпись "Отмечено"».

Incident moment: 2026-12-17 11:11:05–08 MSK (InputDispatcher: one gesture
per tap, no double-fire of the touch), on the stage-0018 final APK
(build 11:08 MSK, process started ~11:09).

### «Отмена» toast — does not exist in the dose path

Exhaustive search of every toast source in the app
(`grep -rn "toast.show|GToast|notify(" src/` + the toast-bus
`components/toast-bridge.tsx` rendering `t(req.key)`): the dose path can
only show «Отмечено» (`health_toast_dose_marked`), «Не удалось
отправить» (`health_toast_send_failed`) or the vitals «Сохранено». The
string «Отмена» exists only as the i18n value of the `cancel` key
(button text in forms) and in voice-engine comments — no code path ever
posts it as a toast. Conclusion: the user misread «Отмечено»
(first four letters «Отмеч…» vs «Отмен…») — consistent with their
experience of "it said something but nothing happened".

### Root cause (reconstructed byte-for-byte from the server DB)

`syncNow()` (`apps/expo/src/data/sync.ts`) snapshots the outbox
**synchronously at call time** — line `const ops =
d.select().from(outbox).all()` runs before any `await`. The old
`handleTaken` started the server confirmation from the FIRST iteration
of the group's synchronous `forEach` (the med-group checkbox marks every
med of the slot in one loop, `HealthSection.onMark =
() => slotMeds.forEach((m) => onTaken(m))`):

1. Iteration 1 (Локрен): local row + outbox op, then `syncNow()`
   snapshots the outbox → sees ONLY Локрен's ops (health upsert +
   stock-consume op).
2. Iterations 2–3 (Золофт, Флуоксетин): local rows + outbox ops written
   AFTER the snapshot.
3. Push sends only the first med → outbox clear removes only the first
   med's ops → pull (`GET /api/sync/all`) REPLACES the local tables with
   the server state, which lacks the other meds' rows → their local rows
   are DELETED → the page reverts to unmarked («не отметилось»).
4. `syncNow()` still returns `true` (push+pull succeeded) → the success
   toast «Отмечено» is shown anyway.
5. Second tap: Локрен's row survived the pull → `logDose` updates it in
   place (→ server row `updated_at` = tap-2 time); the other two had no
   local row → NEW rows with NEW ids; tap-1's leftover outbox ops (never
   pushed, never cleared — the clear only removes the snapshot's ids)
   ride tap-2's push. The server upserts by ROW ID (LWW by
   `updatedAt`) → new id = new row = **duplicate**.

Server data confirming every step (all timestamps UTC; device clock
accurate, MSK = UTC+3):

| tap | moment | effect |
|---|---|---|
| 1 | 08:11:06.005Z | Локрен row A created locally, pushed; server row A |
|   | 08:11:06.068Z | Золофт row B (id `01a2830e-0dd5`) created locally, NOT pushed |
|   | 08:11:06.122Z | Флуоксетин row C (id `01a2830e-0e0b`) created locally, NOT pushed |
|   | 08:11:06.2xxZ | pull replaces local tables → local B, C deleted |
| 2 | 08:11:08.544Z | Локрен updated in place (row A `updated_at`) |
|   | 08:11:08.610Z | NEW Золофт row B' (id `01a2830e-17c3`) locally |
|   | 08:11:08.655Z | NEW Флуоксетин row C' (id `01a2830e-17f0`) locally |
|   | 08:11:08.6xxZ | push [B, C, A-update] → server rows B, C created (client created_at preserved) |
| later | next 30 s cycle | push [B', C'] → server rows B', C' created → **5 rows total** |

**The same signature exists for 2026-12-16 morning** (09:39 MSK): row
`01a27d93-9855` (Локрен, created 06:39:14.514Z, updated 06:39:18.291Z) +
duplicates `01a27d93-a73a` ( Золофт, 06:39:18.329Z) and
`01a27d93-a75e-7470-a624-0176d331b604` (Флуоксетин, 06:39:18.365Z) —
the user had the same "tap again" experience the day before.

### Stock analysis (why no stock restore was needed except +1 day's dose)

`consumeStock` (called per med in the same forEach) writes an ABSOLUTE
`stockCount` value. Because tap-2's `consumeStock` ran against the local
meds rows as reset by tap-1's pull (which lacked tap-1's Б/В stock
decrements — they were never pushed), tap-2's absolute values
coincidentally equal "one day's dose consumed". Net effect after both
buggy days: server stock = baseline − exactly one dose per med per day
( Золофт 28.5 / Локрен 18.75 / Флуоксетин 23 as of this stage). The race
self-compensated in stock but not in the health rows.

### Fix (3 source files + i18n, working tree)

- `apps/expo/src/components/patterns/medication-reminders.tsx`,
  `handleTaken`: the server confirmation (sync + toast) is deferred to a
  macrotask (`setTimeout(…, 0)`) inside the batch-guard — it runs AFTER
  the whole synchronous forEach completed, so the outbox snapshot sees
  every op of the batch → one atomic push; the pull no longer wipes
  fresh local rows.
- `apps/expo/src/data/sync.ts`, `syncNow`: after the push (+ outbox
  clear of the snapshot's ids), if NEW outbox ops exist (fresh local
  writes landed during the cycle — the batch case, or the 30 s interval
  cycle overlapping ANY user action on ANY tab), the pull-replace is
  SKIPPED (`notify(); return true;`) — the rows stay local and visible;
  the next cycle pushes the fresh ops and pulls the full state. Closes
  the same failure class for every caller (vitals, food, meds, stock),
  not just the dose path.
- `medication-reminders.tsx`, MedGroup header + `i18n/translations.ts`:
  a marked group renders the emerald «Отмечено» label
  (`med_group_taken`: RU «Отмечено», EN «Marked»;
  `pal.emeraldBright`, 13.5 px / 700) in place of the checkbox (which
  previously disappeared, rendering `null`).

Stage gate: `pnpm --filter mentat-mobile typecheck` exit 0;
`npx eslint src/components/patterns/medication-reminders.tsx
src/data/sync.ts src/i18n/translations.ts` exit 0.

### Build + install

`cd apps/expo/android && JAVA_HOME=/home/ubz/tools/jdk-17
ANDROID_HOME=/home/ubz/Android/Sdk GRADLE_USER_HOME=/var/tmp/gradle-home
EXPO_PUBLIC_SERVER_URL=http://10.93.0.89:3000 ./gradlew
assembleRelease -PreactNativeArchitectures=arm64-v8a` → BUILD
SUCCESSFUL in 2m10s (APK 44 726 104 B, 11:28) → `adb install -r` →
force-stop + relaunch (process PID 32762, started 11:28:20 MSK).

### Data repair (server DB, user-authorized)

Executed via `@libsql/client` on `apps/next/data/mentat.db` AFTER the
new APK was launched (so the device's startup sync already ran):

- `DELETE FROM health_entries WHERE date='2026-12-17' AND kind='med'`
  → 5 rows (3 originals + 2 duplicates).
- `DELETE FROM health_entries WHERE id IN ('01a27d93-a73a-…',
  '01a27d93-a75e-7470-a624-0176d331b604')` → the 2026-12-16 tap-2
  duplicates. (First attempt typed the second id wrong —
  `…a625-9f3e…` instead of `…a624-0176…` — so only 1 row was deleted;
  verified the remaining rows and deleted the correct id. Nothing else
  was touched.)
- `UPDATE meds SET stock_count = stock_count + <qty>` for the 3 morning
  meds (Локрен +0.25 → 19.0, Золофт +0.5 → 29.0, Флуоксетин +2 → 25):
  pre-bump so the user's re-mark tap is the single Dec-17 stock
  consumption (net stock then returns to the pre-test values).

Device pull of the clean state confirmed via the accessibility tree:
«Утро» = 3/4, empty checkbox on the morning med group, stock card shows
25/15/29/19. Server stayed clean after the device's sync cycles
(outbox was empty — no resurrection of deleted rows).

### User verification (2026-12-17 11:34 MSK)

User tapped the morning group checkbox ONCE on the fixed build:

- UI: the group stayed marked on the FIRST tap — no revert, no second
  tap; «Утро» → 4/4; the header shows the emerald **«Отмечено»** label
  in place of the checkbox; the «За 2 часа до сна» group's checkbox
  untouched (still unmarked).
- Server DB immediately after: EXACTLY 3 med rows for 2026-12-17
  (Локрен `01a28323-31b6…`, Золофт `01a28323-31f7…`, Флуоксетин
  `01a28323-322f…`), all `created_at == updated_at ==
  2026-12-17T08:34:11.xZ` — one row per med, created once, never
  re-updated → no duplicate mechanism fired.
- Stock after the tap: Золофт 28.5 / Локрен 18.75 / Флуоксетин 23 —
  net-unchanged vs pre-test (the +1-day pre-bump was consumed by the
  tap) ✓.
- App logcat around the tap: 0 errors/exceptions in the app's process
  (only unrelated system noise: SLocation AR-distance, NullBinder
  network recommendations).

### Gate

`pnpm --filter mentat-mobile typecheck` exit 0; `npx eslint` on the 3
changed source files exit 0 (re-run after the final source state).
apps/next + @mentat/db typechecks: untouched this stage (no changes in
those packages). No commit/push (per AGENTS.md — only on the user's
explicit command).
