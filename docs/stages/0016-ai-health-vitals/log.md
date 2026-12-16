# Stage 0016 — Execution Log

> Live log. Append while working: what was done, key decisions, gotchas.
> Keep it factual and reproducible: commands, file paths, versions, results.

## 2026-12-16

### Incident review (what happened on 2026-12-15 ~23:12 MSK)

- Evidence in `/tmp/mentat-dev.log` (the detached `pnpm dev` log):
  - `[asr] session finished (7.9 s audio): 'Запиши показатели давления 113 на 71 и пульс 67.'` — GigaAM transcribed the user's phrase correctly;
  - `POST /api/ai/parse 200 in 8.1s` — the LLM answered, but with an EMPTY actions array.
- Reproduced live through the running backend (demo login →
  `POST /api/ai/parse` with the exact phrase): `{"actions":[]}`.
- App behaviour for an empty array (`apps/expo/src/lib/voice-engine.ts`
  `onFinal`): `notify("ai_empty")` → toast «Не удалось найти действия в
  фразе» → status idle. Nothing written. That was the unexplained «что-то
  произошло» for the user.
- Manual fallback rows in the server DB (`apps/next/data/mentat.db`,
  `health_entries`): bp 113/71 + pulse 67, both slot `bedtime`,
  `recorded_at` 2026-12-15T20:14:59.850Z / 20:15:03.763Z — data was not
  lost, only the voice path failed.
- **Root cause:** `ParsedAction` in `packages/ai/src/index.ts` (stage
  0010) defines only `task` / `money` / `food`. Stage 0011 added the real
  Health data model (`health_entries`, `logVital`) but never extended the
  AI parser, so the LLM had no action type to express «записать
  пульс/давление» and honestly returned `[]`. Both the voice path and the
  home text input go through the same parser.

### Implementation

- `packages/ai/src/index.ts`:
  - 4th member of the `ParsedAction` discriminated union:
    `{ type: "health", kind: "bp"|"pulse"|"weight", title, systolic?,
    diastolic?, bpm?, weightKg?, slot?: "morning"|"bedtime" }`.
    `title` is REQUIRED but decorative (short label in the user's
    language) — it keeps the auto-apply toast
    (`actions.map(a => a.title)`) and the preview cards uniform across
    action types; the numeric fields are what gets saved.
  - `RULES_RU` + `RULES_EN`: the health bullet. Key points: «X на Y» =
    ONE bp action (systolic=X, diastolic=Y, not two actions); pulse →
    bpm; weight in kg with decimals («89,5» → 89.5); slot only when the
    phrase explicitly names a time of day — "morning" (утро/утром) or
    "bedtime" (вечер/вечером/перед сном/до сна/на ночь), otherwise the
    field is omitted and the app decides.
  - **Decision:** "evening" (За 2 часа до сна) is deliberately NOT a
    vital slot — `VITALS_BY_SLOT.evening = []` in
    `medication-reminders.tsx` means a row written there would be
    invisible in the Health tab. Speech «вечером» → slot `bedtime`.
- `apps/expo/src/data/actions.ts`:
  - new `resolveVitalSlot(explicit?)` — explicit slot wins, else wall
    clock: `new Date().getHours() < 12 ? "morning" : "bedtime"` (matches
    the user's two-slot vital routine).
  - `applyActions` health branch: date = local today (v1 has no
    backdating), values validated with the SAME ranges as the manual
    vital form (`medication-reminders.tsx` submit(): BP sys 50–300 /
    dia 30–200; pulse 20–300; weight 20–400 kg; weight rounded to 0.1
    like the form's `+w.toFixed(1)`). Out of range / missing value →
    i18n key (`health_bp_invalid` / `health_pulse_invalid` /
    `health_weight_invalid`) pushed to `errors`, action skipped, no
    write. Valid → existing `logVital` (local insert/update + sync
    outbox — the same function the manual form uses).
  - Return value: `number` → `{ written, errors }`.
- `apps/expo/src/lib/voice-engine.ts`:
  - auto mode («Подтверждать действия» OFF): `errors` non-empty → error
    toast wins over the «Добавлено» toast (the toast bus shows one at a
    time);
  - `confirmVoiceActions`: errors → toast; a fully successful confirm
    stays silent (existing behaviour for task/money/food).
- `apps/expo/src/components/ai-input.tsx` (text confirm): same error
  toast on `result.errors[0]`.
- `apps/expo/src/components/ai-chat.tsx` (voice confirm screen):
  - `TYPE_META.health = { key: "chat_action_health", Icon: HeartPulse }`
    (without it a health action would have crashed the card —
    `TYPE_META[action.type]` was non-null by type only);
  - `actionDetail` health line: value + unit + the resolved slot label
    («113/71 мм рт. ст. · Перед сном»).
- `apps/expo/src/components/actions-preview.tsx`:
  - health title rendered READ-ONLY (decorative; editing it would not
    change the saved numbers);
  - editable numeric fields: BP = two inputs (placeholders
    `health_sys_label`/`health_dia_label`), pulse = one, weight = one
    (`decimal-pad`); the slot label shown next to them (what will be
    written).
- `apps/expo/src/i18n/translations.ts`: `chat_action_health` =
  «здоровье» / "health" (lowercase, same style as the other
  `chat_action_*` labels).
- `apps/next/components/ai-input.tsx` (web AI input): the old final
  `else` (which treated anything non-task/non-money as food) no longer
  typechecks against the wider union and would have mis-routed a health
  action to `POST /api/food` → now `else if (action.type === "food")`,
  and `health` falls through to `return false` → the web shows its
  normal error line instead of a fake success. The web has no Health tab
  and no `/api/health` endpoint, so this is a limitation, not a feature
  (future stage).

### LLM verification (live `POST /api/ai/parse`, demo account)

`@mentat/ai` is consumed from source (`main: ./src/index.ts`), so the
Next.js dev server picked up the new schema/rules without a restart.

Locale `en` (the demo account's server-side `locale` — i.e. the
PRODUCTION prompt path for this user; RULES_EN):

| phrase | result |
|---|---|
| «Запиши показатели давления 113 на 71 и пульс 67.» (the incident phrase) | `[bp 113/71 (title «Давление 113/71»), pulse 67]`, no slot ✅ |
| «Утром измерил давление 120 на 80 и пульс 65» | both `slot: "morning"` ✅ |
| «Вечером пульс 75» | pulse 75 `slot: "bedtime"` ✅ |
| «Взвесился утром, 89,6 кг» | weightKg 89.6 `slot: "morning"` ✅ |
| «Запиши давление 113 на 71» | single bp action ✅ |
| «Купил хлеб за 50 рублей» (regression) | money, amountCents 5000, category food ✅ |
| «Позвонить маме» (regression) | task ✅ |

Locale `ru` (user record temporarily PATCHed to `locale: "ru"` via
`PATCH /api/me`, then restored to `en`):

| phrase | result |
|---|---|
| «Запиши показатели давления 113 на 71 и пульс 67.» | `[bp 113/71, pulse 67]`, no slot ✅ |
| «Утром измерил давление 120 на 80» | bp 120/80 `slot: "morning"` ✅ |
| «вечером записал пульс 75» | pulse 75 `slot: "bedtime"` ✅ |
| «моя вес 89,6» | weightKg 89.6 ✅ |

Out-of-range phrase «Запиши пульс 10 и давление 40 на 20» → the LLM
faithfully emits `bpm: 10` + `systolic: 40, diastolic: 20` — i.e.
`applyActions` will reject both (`health_pulse_invalid` +
`health_bp_invalid` toasts, nothing written), and the values are visible
in the preview card before the user confirms.

Note: the model sometimes returns Russian decorative titles even under
RULES_EN for Russian input (e.g. «Давление 113/71») — cosmetic only, the
numeric fields are what is saved.

### Gotchas

- **The demo account's server-side `users.locale` is `en`** while the app
  UI is Russian (the app display locale lives in SecureStore, default
  "ru"; the Settings language picker does NOT sync `user.locale` to the
  server — `apps/expo/src/app/(tabs)/settings.tsx` calls only the local
  `setLocale`). So the LLM prompt for this user is RULES_EN even for
  Russian phrases. Both rule sets were verified; a follow-up could sync
  the Settings language choice to `PATCH /api/me` (not done here — out
  of scope).
- While testing I temporarily set the demo user's `locale` to `ru`
  (PATCH /api/me) to exercise RULES_RU, then restored it to its original
  `en` — the account is left as found.
- `Number("12,5")` is NaN (a user typing a comma into the editable BP
  fields in the preview): the value becomes NaN → `applyActions`
  rejects it as out-of-range → validation toast. Acceptable v1
  behaviour (the fields say «Сист. / Диаст.» and expect plain numbers).
- The web AI input's old final `else` branch is the classic
  discriminated-union trap: widening `ParsedAction` broke it at
  typecheck time (lucky), but at runtime it would have POSTed health
  actions to `/api/food`.

### Stage gate

- `pnpm --filter @mentat/ai typecheck` — clean
- `pnpm --filter mentat-mobile typecheck` — clean
- `npx tsc --noEmit` in `apps/next` — clean
- `npx expo lint` in `apps/expo` — clean (exit 0; only the pre-existing
  Node v22.12.0 version nag)

### Extended windows (user decision, ~11:00 MSK)

User: «продлим 'утреннюю' зону до 15:00, а вечернюю — до 6 утра
следующего дня, там как раз окно редактирования должно совпадать».
`resolveVitalSlot(slot?)` was replaced by `resolveVitalTarget(slot?)`
returning `{ date, slot }`:

- explicit slot in the phrase → today + that slot;
- 06:00–14:59 local → today's `morning`;
- 15:00–23:59 local → today's `bedtime`;
- 00:00–05:59 local → **yesterday's** `bedtime` — mirrors
  `slotEditable()` in medication-reminders.tsx (`lateEvening =
  hours < LATE_EVENING_HOUR (6)` keeps yesterday's evening + bedtime
  editable), i.e. the AI default always lands on a row the tab actually
  shows as editable.

The chat card detail line and the text-input preview label now show the
target date when it differs from today («Перед сном · 2026-12-15»).
Typecheck + lint re-run clean after the change.

### Device E2E (Galaxy A56, R5GL33BX2PZ, ~11:05–11:15 MSK)

- Today's vitals before deletion (2026-12-16, slot morning): weight
  **89.8 kg** (recorded_at 06:26:05Z), bp **117/78** (06:28:41Z), pulse
  **64** (06:28:44Z).
- Deletion executed directly on the server DB
  (`apps/next/data/mentat.db`, `node --experimental-sqlite`): 3 rows
  (`01a27d87-…`, `01a27d89-edcd-…`, `01a27d89-fab2-…`). The device's
  local replica self-healed via the next sync pull (full-table
  replace, `data/sync.ts`) — confirmed on device: the «Утро» section
  showed 1/4 with empty Вес/Давление/Пульс input forms (only the
  morning meds group still counted).
- APK rebuilt (`./gradlew assembleRelease
  -PreactNativeArchitectures=arm64-v8a`, arm64-only, 44.6 MB,
  `EXPO_PUBLIC_SERVER_URL=http://10.93.0.89:3000`) and installed with
  `adb install -r` (data preserved).
- The user spoke «Запиши показатели давления 117 на 78, пульс 64 и
  вес 89,8» (12.2 s audio):
  - ASR final: `'Запиши показатели давления 117 на 78, пульс 64, вес —
    89 и 8 кг.'` (the decimal comma of "89,8" came out as "и 8");
  - `POST /api/ai/parse 200 in 767ms` → three health actions (bp
    117/78, pulse 64, **weightKg 89.8** — the LLM correctly resolved
    «89 и 8 кг»);
  - user confirmed the AI chat card → 3 NEW rows in the server DB,
    all slot `morning` (11:13 MSK ∈ 06:00–15:00 window),
    `recorded_at` 2026-12-16T08:13:59.176Z/.204Z/.231Z;
  - Health tab on device: «Утро» **4/4** — «Вес 89,8 кг ▲0,2» (delta
    vs the previous 89.6), «Давление 117/78 мм рт. ст.», «Пульс 64
    уд/мин», plain final values (no input forms) — identical to a
    manual entry's appearance.
- Not device-exercised yet: out-of-range case, auto mode (setting
  OFF), pre-06:00 window, text-input preview fields.

### Stock block round 1: Refills design restored (~11:45 MSK)

User: «давай в рамках этого же этапа улучшим блок "в наличии" — сделаем
его как он изначально был отвёрстан» (pasted the stage-0009 Refills
card: title + "{n} run low within 3 weeks" + "Order all" + per-med
rows with "Fill by {date}", "a of b", status pill, "Reorder", pharmacy
line). The original `RefillsCard` was recovered from git
(`b1775cf:apps/expo/.../medication-reminders.tsx`) and its palette
values restored (`refillsBorder` / `refillsShadow` / `pinkBg` /
`amberBg` + the stage-0009 status-text amber `dark ? "#FBBF24" :
"#B45309"` as `refillsAmber`). Data mapping to the real model: one row
per med NAME (stock summed over tracked rows, daily dose over ALL
rows), "days left" = stock / daily dose, "Fill by {date}" = today +
ceil(days left); the sample-only fields (pack total "0 of 1",
pharmacy, last-filled date) have no data → omitted; "Reorder" /
"Order all" fired the app's "coming soon" alert. Typecheck + lint
clean; device-checked (APK build 2).

### Stock block round 2: user decisions (~12:00 MSK)

User decisions on the device rendering:
1. Локрен (~77 days of supply) MUST be listed too → the card now
   lists ALL tracked meds, not only the ones running out within 3
   weeks (the subtitle still counts those: "3 закончатся в течение
   3 недель");
2. bar colour = status: RED when out of stock (bar empty), AMBER when
   less than a week is left (`LOW_STOCK_DAYS = 7`, bar proportional to
   days-left / 7), GREEN FULL when a week or more is left («зелёная
   полоса целиком заполненная»); green rows carry a
   «Хватит до {date}» status pill (the "Заказать до {date}" estimate
   moves there, so the date is not printed twice);
3. the per-row «Перезаказать» buttons are dropped;
4. «Заказать всё» renamed «Пополнить» — it opens a form (RN `Modal`)
   where EVERY med's count is editable at once (regimen order;
   untracked meds start blank — entering a value starts tracking);
   Save writes one shared-supply update per changed name
   (`onStockSet` contract → tab → `setMedStockByName` → `updateMed`
   + outbox) + ONE server-confirmation toast («Запасы обновлены»).

### Voice/text med-stock refills (same round)

Two spoken scenarios (user's exact examples):
1. «Пополни Золофт на 28 таблеток» → `stock` action `op: "add"`,
   amount 28 — sums onto the med's current shared supply;
2. «Установи кол-во таблеток у Золофт равное 29» → `op: "set"`,
   amount 29 — replaces the supply.

Implementation: new `stock` member of `ParsedAction`
(`medName` + `op` + `amount` + decorative `title`) + rules in
`RULES_RU` / `RULES_EN`; `applyActions` stock branch reads
`listMeds()`, matches the spoken name (exact case/space-insensitive,
then containment either way — ASR-noise tolerant), reports
`stock_med_not_found` when unmatched; `setMedStockByName()` in
`data/local.ts` writes to the name's tracking row (or the first row of
that name when tracking starts). Confirm card: Pill icon +
«Пополнить на N» / «Установить запас: N» detail; text-input preview:
editable medName + amount; web AI input: `stock` → visible failure.

**LLM verification through the live `POST /api/ai/parse`** (the
account's server-side `locale=en` → RULES_EN production path, titles
came back in English, `medName` stayed as spoken):

| phrase | result |
| --- | --- |
| «Пополни Золофт на 28 таблеток» | `stock add 28` (medName «Золофт») |
| «Установи количество таблеток у Золофт равное 29» | `stock set 29` |
| «Добавь 50 таблеток к Миртазепину» | `stock add 50` |
| «Запиши показатели давления 113 на 71 и пульс 67» | `[bp, pulse]` (regression OK) |
| «Купил хлеб за 50 рублей» | `money 5000 cents / purchase / food` (regression OK) |

**Device verification of the reworked card** (APK build 3, final JS —
the JS bundle's mtime 12:27:23 postdates the last source edit
12:26:05): the card shows all four meds — Золофт «Пополнить завтра»
(amber), Флуоксетин «Хватит до 29 дек.», Миртазапин «Хватит до 1
янв.», Локрен «19,25 табл. · Хватит до 3 мар.» (green, full bar);
subtitle «3 закончатся в течение 3 недель»; button «Пополнить» opens
the «Запасы» form with all four counts prefilled (16 / 19,25 / 0,5 /
25) + «Сохранить».

**Stage gate (round 2):** `pnpm --filter @mentat/ai typecheck` clean,
`pnpm --filter mentat-mobile typecheck` clean (re-run after the
final `applyActions` error-key reorder), `tsc --noEmit` in `apps/next`
clean, `npx expo lint` clean.

**Not device-exercised yet (round 2):** the refill FORM save (a
write), a spoken refill phrase end-to-end, the out-of-stock RED state
(no med is at 0 right now), `stock_med_not_found` on an unknown name.

### Stock block round 3: user decisions (~12:45 MSK)

User decisions on the round-2 rendering:
1. green rows (a week or more of supply) must show "Хватит до {date}"
   on the RIGHT of row 1 — the same spot where the amber rows show
   "Заказать до {date}" → the right-side date label is now ALWAYS
   shown per row ("Заказать до …" for the action states, "Хватит до
   …" for the green ones); the green status pill is therefore GONE
   (otherwise the date would be printed twice) — the pill now exists
   only for the red ("Нет в наличии · заказать") and amber
   ("Пополнить завтра" / "Пополнить через N дней") rows;
2. the "Пополнить" modal is replaced with INLINE editing inside the
   block itself: tapping "Пополнить" turns each row's count into an
   editable field (in place of the supply bar, the pill row hidden
   while editing) and two buttons appear at the bottom of the block —
   "Отмена" (resets the draft, exits) and "Сохранить" (writes the
   changed counts via `onStockSave`, exits). `formOpen`/`Modal`
   state and the RN `Modal` import are gone; untracked meds are no
   longer editable here (they are not rows of the card — tracking
   still starts via the med edit form's stock field).

**Stage gate (round 3):** `pnpm --filter mentat-mobile typecheck`
clean, `npx expo lint` clean (the `@mentat/ai` / `apps/next` packages
are untouched by this round).

### ASR temporarily switched to cloud GigaAM v3 (polza.ai) (~13:30 MSK)

User: «давай пока перейдём на модель v3 без стриминга, это временно» —
`baseURL: https://polza.ai/api/v1`, `model: ai-sage/gigaam-v3`, a
polza.ai API key. So voice recognition leaves the local streaming
GigaAM v4 WebSocket server and goes through an OpenAI-compatible
cloud ASR endpoint (non-streaming: the whole phrase is sent at once).

- **`packages/ai/src/index.ts`** — `MentatAIConfig` gains `asrBaseURL` /
  `asrApiKey` / `asrModel` (read from `ASR_API_BASE_URL` /
  `ASR_API_KEY` / `ASR_MODEL`, empty string → `null`); `transcribe()`
  now sends the file to the dedicated endpoint when configured,
  otherwise falls back to the main endpoint's `WHISPER_MODEL` as
  before. (The Whisper file path `POST /api/ai/transcribe` that stage
  0010 had left as dead code becomes the LIVE voice path again.)
- **`apps/next/.env.local`** — `ASR_API_BASE_URL=https://polza.ai/api/v1`,
  `ASR_API_KEY=pza_…`, `ASR_MODEL=ai-sage/gigaam-v3`. Documented in
  `.env.example` (commented, as the switch is temporary). The local
  `ASR_PUBLIC_URL` / `ASR_INTERNAL_URL` are kept so the streaming path
  can be restored by commenting the three `ASR_API_*` lines out.
- **`apps/expo/src/lib/voice-engine.ts`** — rewritten from
  WebSocket-streaming to batch: `pushAudioBuffer` now ACCUMULATES the
  PCM16 chunks in memory (capped at ~2 min ≈ 3.84 MB raw to stay inside
  the backend's 10 MB body limit) instead of forwarding them over a
  socket; `stopVoice()` assembles the chunks into a canonical
  44-byte-header WAV, base64-encodes it (pure-JS encoder — no atob/btoa
  dependency) and POSTs it to `POST /api/ai/transcribe`; `onFinal` then
  runs the same LLM parse → preview / auto-apply. The `sessionGen`
  race guard (a WebSocket opening after stop) is gone with the socket.
  No live partials anymore: the user bubble shows «Говорите…» + a
  blinking caret while recording and the transcript appears at once
  during "processing".
- **`apps/expo/src/api/client.ts`** — `aiAsrUrl` (the WS-URL lookup)
  removed as dead code; `aiTranscribe` is the voice path now.
- **`apps/expo/src/components/ai-chat.tsx`** — the caret now blinks
  while "listening" even with an empty transcript (the only sign the
  mic is capturing, since partials are gone); doc comment updated.
- **`apps/expo/src/i18n/translations.ts`** — `voice_connecting` reworded
  ("Подключаюсь к распознаванию…" → "Запускаю запись…", EN analogue) —
  the "connecting" phase is now just microphone startup, no server
  handshake.
- **`apps/next/app/api/ai/asr/route.ts`** — doc comment notes the app no
  longer calls it (kept so the streaming path can be restored).

**Verification:**
- polza.ai endpoint contract probed with a 2 s silent WAV →
  `{"text":""}` HTTP 200 in 1.4 s.
- End-to-end through the dev backend (demo login →
  `POST /api/ai/transcribe` with the same silent WAV) → `{"text":""}`
  HTTP 200 in 2.8 s — confirms `.env.local` is loaded and polza is
  reachable from the backend.
- **Stage gate:** `pnpm --filter @mentat/ai typecheck` clean,
  `pnpm --filter @mentat/db typecheck` clean, `tsc --noEmit` in
  `apps/next` clean, `pnpm --filter mentat-mobile typecheck` clean,
  `npx expo lint` clean.
- Dev stack restarted detached to pick up the new env (the old one was
  killed; `pnpm dev` relaunched, both `web` and `@mentat/asr` up — the
  local GigaAM still loads on CPU in 5.3 s and answers `/health` 200,
  kept warm in case we switch back).

**Not device-exercised yet (this round):** a real spoken phrase
end-to-end (mic → WAV → polza → LLM parse → confirm card) — the silent
tests only prove the plumbing, not that v3 hears Russian speech
correctly.

### WAV-header bug found via the first real device attempt (~13:55 MSK)

The user's first voice attempt toasted «Не удалось обработать фразу»
(`ai_error`); the backend log showed
`POST /api/ai/transcribe 502 in 286ms` — polza.ai REJECTING the app's
WAV (the earlier end-to-end plumbing test had used a PYTHON-generated
WAV, which masked the bug). Root cause in `buildWav`: the header
fields were written to the wrong offsets — the RIFF size at bytes
0–3 instead of `"RIFF"` (so the file did not even start with the RIFF
id), the "fmt " chunk id missing entirely, and every fmt field shifted
4 bytes left, clobbering the "WAVE" tag. polza's parser rejected the
malformed container in 286 ms. Fix: canonical layout verified
byte-for-byte against Python's `wave` reference
(`"RIFF"` @0, size @4, `"WAVE"` @8, `"fmt "` @12, fmt size @16,
format/channels/rate/byte-rate/block-align/bits @20–35, `"data"` @36,
data size @40). Verification: Node-built WAV now opens in Python's
`wave` module AND polza accepts it (HTTP 200 in 1.9 s).

**Lesson:** for a binary container format, verify the OUTPUT against
an independent reference implementation (Python `wave`) before
shipping — the "silent WAV → 200" test only proved polza's contract,
not our encoder.
