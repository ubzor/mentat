# Stage 0016 — Final Report

**Completed:** 2026-12-16 (vitals: incl. device E2E on the A56; round 2
stock block: device-verified visually, refill E2E pending)

## 1. What was done

**The AI phrase parser now understands vitals, so «запиши давление 113 на
71 и пульс 67» (voice or text) records them like the manual form does.**
Incident root cause: the stage-0010 parser schema only knew
`task`/`money`/`food`, so the LLM returned `{"actions":[]}` for the
user's voice phrase on 2026-12-15 and the app toasted «Не удалось найти
действия в фразе» — recognition had been perfect all along.

- **`packages/ai/src/index.ts`** — 4th `ParsedAction` member:
  `{ type: "health", kind: "bp"|"pulse"|"weight", title, systolic?,
  diastolic?, bpm?, weightKg?, slot?: "morning"|"bedtime" }`. `title` is
  a required DECORATIVE label (keeps the auto-apply toast and the
  preview cards uniform); the numeric fields are what gets saved. New
  rule bullet in `RULES_RU` + `RULES_EN`: «X на Y» = ONE bp action
  (systolic/diastolic), pulse → `bpm`, weight in kg with decimals, slot
  only when a time of day is explicitly stated («утром» → morning;
  «вечером/перед сном/на ночь» → bedtime).
- **`apps/expo/src/data/actions.ts`** — `applyActions` health branch:
  date + slot from `resolveVitalTarget()` (explicit slot from the
  phrase → today; otherwise wall-clock windows mirroring the Health
  tab's editing rules: 06:00–14:59 local → today's "morning",
  15:00–23:59 → today's "bedtime", 00:00–05:59 → YESTERDAY's
  "bedtime" — the "late evening" rule keeps the previous day's
  evening + bedtime editable until 06:00, so the AI default lands on a
  row the tab actually shows as editable) + validation with the SAME
  ranges as the manual vital form (BP sys 50–300 / dia 30–200, pulse
  20–300, weight 20–400 kg, weight rounded to 0.1). Out-of-range →
  i18n key in `errors`, nothing written. Valid → the existing
  `logVital` (local row + sync outbox). Return value `number` →
  `{ written, errors }`.
- **Error toasts** — `voice-engine.ts` (auto mode: error toast wins over
  «Добавлено»; confirm: errors toast, success stays silent as before)
  and `ai-input.tsx` (text confirm). Same messages the manual form
  shows («Проверьте пульс (20–300)» …).
- **Voice confirm screen** (`ai-chat.tsx`) — `health` in `TYPE_META`
  (HeartPulse icon) + detail line «113/71 мм рт. ст. · Перед сном».
- **Text-input preview** (`actions-preview.tsx`) — health title
  read-only, editable numeric fields (BP: two inputs; pulse/weight: one,
  decimal-pad for weight) + the slot label they will be written to.
- **i18n** — `chat_action_health` («здоровье» / "health").
- **Web AI input** (`apps/next/components/ai-input.tsx`) — the old final
  `else` (mis-routed anything non-task/non-money to `POST /api/food`)
  is now `else if (action.type === "food")`; `health` reports a visible
  failure (web has no Health tab / endpoint — future stage).

**Round 2 (same stage, user decisions): the "В наличии" block + med
supply refills by voice/text.**

- **Stock card rebuilt on the stage-0009 Refills design**
  (`medication-reminders.tsx`, `StockCard`): emerald-bordered elevated
  card (the stage-0009 palette values restored: `refillsBorder` /
  `refillsShadow` / status-pill backgrounds + the status-text amber
  `refillsAmber = dark ? "#FBBF24" : "#B45309"`), subtitle «{n}
  закончатся в течение 3 недель» (still counts only the 3-week ones),
  per-med rows: dose-glyph chip, name, supply bar, remaining count,
  status pill. User decisions applied: ALL tracked meds are listed
  (not only the 3-week ones — Локрен at ~77 days is shown with a
  FULL GREEN bar); bar = status indicator: RED empty at 0 left,
  AMBER proportional (days-left / 7) under a week, GREEN FULL above a
  week; the right-side date label of row 1 is ALWAYS shown —
  «Заказать до {date}» while the med needs action (out of stock /
  under a week), «Хватит до {date}» for the green ones (round 3) —
  so the status pill exists only for the red / amber rows; the
  per-row «Перезаказать» buttons are dropped.
- **«Пополнить» inline editing** (round 3 — NOT a modal, user
  decision) — the header pill (renamed from «Заказать всё») switches
  the block into edit mode: each row's count becomes an editable
  field in place of the supply bar (the pill row hidden while
  editing), and two buttons appear at the bottom of the block —
  «Отмена» / «Сохранить». Save → `onStockSet(name, count)` per
  changed med → tab → `setMedStockByName()` → `updateMed` + outbox →
  ONE server-confirmation toast («Запасы обновлены»). (Untracked
  meds are not card rows, so they are edited via the med form's
  stock field as before.)
- **New `stock` `ParsedAction` member** (`packages/ai`): `{ medName,
  op: "add"|"set", amount, title }` + rules in `RULES_RU` / `RULES_EN`:
  «Пополни Золофт на 28 таблеток» → `add` (top up BY), «Установи
  количество таблеток у Золофт равное 29» → `set` (set TO); the LLM is
  told explicitly that this is neither a health measurement nor an
  expense.
- **`applyActions` stock branch** (`data/actions.ts`) — reads
  `listMeds()`, matches the spoken name (exact case/space-insensitive,
  then containment either way — ASR clips/adds syllables), «add» sums
  onto the med's current shared supply (same-name rows share ONE
  stock), «set» replaces it; unmatched name → `stock_med_not_found`
  toast, invalid amount → `stock_invalid`. `setMedStockByName()`
  (`data/local.ts`) writes to the name's tracking row, or the first
  row of that name when tracking starts.
- **UI plumbing** — confirm card: Pill icon + «Пополнить на N» /
  «Установить запас: N» detail; text-input preview: editable medName +
  amount (the op is read-only «на»/«равно»); web AI input: `stock` →
  visible failure like `health` (the final `else`).

## 2. Verification

- **LLM through the live `POST /api/ai/parse`** (dev server loads
  `@mentat/ai` from source — no restart needed):
  - the exact incident phrase «Запиши показатели давления 113 на 71 и
    пульс 67.» → `[bp systolic=113 diastolic=71, pulse bpm=67]`, no
    slot — under BOTH locales (the account's server-side
    `locale=en` is the production path; RULES_RU exercised by a
    temporary `PATCH /api/me`, then restored);
  - slot inference: «утром …» → morning, «вечером пульс 75» → bedtime;
  - weight decimal: «89,6» → `weightKg: 89.6`;
  - regressions: «Купил хлеб за 50 рублей» → money 5000 cents/food,
    «Позвонить маме» → task.
- **Stage gate:** `pnpm --filter @mentat/ai typecheck` clean,
  `pnpm --filter mentat-mobile typecheck` clean, `tsc --noEmit` in
  `apps/next` clean, `npx expo lint` clean (exit 0).
- **Device E2E on the Galaxy A56** (2026-12-16 ~11:10–11:15 MSK, after
  the extended windows were added): today's three vitals rows deleted
  from the server DB (the device's local replica self-healed via the
  full-table-replacement sync pull — the Health tab showed empty
  weight/BP/pulse inputs again), release APK rebuilt with the new JS
  (arm64-only, ~45 s) and installed (`adb install -r`). The user then
  spoke «Запиши показатели давления 117 на 78, пульс 64 и вес 89,8»
  through the global mic button:
  - ASR: `[asr] session finished (12.2 s audio): 'Запиши показатели
    давления 117 на 78, пульс 64, вес — 89 и 8 кг.'` — the decimal
    comma of "89,8" was heard as "89 и 8";
  - `POST /api/ai/parse 200 in 767ms` → three health actions; the LLM
    correctly interpreted «89 и 8 кг» as `weightKg: 89.8`;
  - the user confirmed the card → local write + outbox → sync push →
    three NEW rows in the server DB (bp 117/78, pulse 64, weight 89.8,
    all slot `morning` — 11:13 MSK is inside the new 06:00–15:00
    morning window — `recorded_at` 2026-12-16T08:13:59Z);
  - Health tab re-rendered as **4/4** in «Утро»: «Вес 89,8 кг ▲0,2»
    (delta vs. the previous 89.6 measurement), «Давление 117/78 мм
    рт. ст.», «Пульс 64 уд/мин» — plain final values, exactly like a
    manual entry.
- **Round 2 (stock) through the live `POST /api/ai/parse`** (the
  account's `locale=en` → RULES_EN production path — titles came back
  in English, `medName` stayed as spoken in Russian):
  «Пополни Золофт на 28 таблеток» → `[stock add 28]`; «Установи
  количество таблеток у Золофт равное 29» → `[stock set 29]`;
  «Добавь 50 таблеток к Миртазепину» → `[stock add 50]`; regressions
  OK (incident health phrase → `[bp, pulse]`, «Купил хлеб за 50
  рублей» → money 5000 cents / purchase / food).
- **Round 2 device pass (Galaxy A56, APK build 3):** the card lists
  all four tracked meds — Золофт «Пополнить завтра» (amber),
  Флуоксетин «Хватит до 29 дек.» / Миртазапин «Хватит до 1 янв.» /
  Локрен «19,25 табл. · Хватит до 3 мар.» (green, full bar); subtitle
  «3 закончатся в течение 3 недель»; «Пополнить» switches the block
  into inline editing (fields prefilled 16 / 19,25 / 0,5 / 25) with
  «Отмена» / «Сохранить» at the block's bottom.
  Not device-exercised yet: a FORM save (a write), a spoken refill
  phrase end-to-end, the RED out-of-stock state (no med at 0), and
  `stock_med_not_found` for an unknown name.

## 3. Gotchas worth remembering

- **Server-side `users.locale` ≠ app display locale.** The app's
  language (SecureStore `mentat_locale`, default "ru") is never synced
  to `user.locale` by the Settings picker, and `parsePhrase(text,
  user.locale)` picks the prompt language from the server record — the
  demo user has been on RULES_EN all along. Both rule sets now
  coexist and both were verified.
- **Widening a discriminated union breaks every exhaustive `else`.**
  The web AI input's `else { POST /api/food }` branch would have
  mis-routed health actions at runtime; typecheck caught it.
- **A new action type must be handled at EVERY render site of
  `ParsedAction`** — `ai-chat.tsx`'s `TYPE_META[action.type]` would
  have crashed on a health row (undefined `.Icon`).
- **Slot "evening" is a data trap:** `VITALS_BY_SLOT.evening = []`, so a
  vital written there exists in the DB but is invisible in the Health
  tab — the rules map «вечером» to `bedtime` instead.
- **GigaAM hears a spoken decimal comma as "и":** "…вес 89,8" was
  transcribed as "…вес — 89 и 8 кг". The LLM coped (89.8 kg — 898 is
  implausible), but it is a known rough edge for future weight phrases;
  the confirm card always shows the parsed number, so the user can
  still catch it.
- **A med's supply is shared across its same-name rows** (Миртазапин
  ½ evening + ½ bedtime is ONE bottle tracked on ONE row — the
  stage-0013 "shared supply" semantics). Both refill writers (the
  "Пополнить" form and the voice `stock` action) therefore resolve the
  name's TRACKING row before writing (`setMedStockByName`), and the
  card aggregates stock by name the same way.
- **Spoken med names need fuzzy matching:** ASR clips/adds syllables,
  so `applyActions` matches case/space-insensitively (exact first,
  then containment in EITHER direction) against the regimen; an
  unmatched name surfaces as `stock_med_not_found` instead of
  silently creating a new med.

## 4. Hand-offs

- **Round 2 device E2E pending:** the user's spoken refill phrase
  end-to-end (voice → card → confirm → the count changes in the card +
  server DB after sync), the "Пополнить" form save (a write), the RED
  out-of-stock state (no med at 0 right now) and
  `stock_med_not_found` on an unknown name.

- **Device E2E done** (2026-12-16, see Verification) — the happy path
  (voice → card → confirm → Health tab + server DB) works on the A56.
  Not yet device-exercised (verified by code + LLM-level tests only):
  the out-of-range case («пульс 10» → validation toast, nothing
  saved), the auto mode («Подтверждать действия» OFF → auto-apply
  toast), the pre-06:00 window (yesterday's bedtime target) and the
  home text-input preview fields.
- **Web health support** (future stage): a Health tab + `/api/health`
  REST endpoint, then a web branch in `saveAction` for `health` (and
  `stock` — same gap).
- **Settings language picker → `PATCH /api/me`** so the LLM prompt
  language follows the chosen UI language (currently the demo account
  silently uses RULES_EN).
- The dead Whisper path (`POST /api/ai/transcribe`, `WHISPER_MODEL`,
  `transcribe()`) is still unremoved (stage 0010 hand-off, still open).
