# Stage 0016: AI health vitals (voice + text)

**Status:** done
**Started:** 2026-12-16

## 1. Goal

Let the AI phrase parser (the global voice input and the home text input)
record blood pressure / pulse / weight: a phrase like «запиши давление 113 на
71 и пульс 67» produces `health` actions that are written to
`health_entries` on confirm, exactly like the manual vital forms.

**Root cause (investigated 2026-12-16):** on 2026-12-15 ~23:12 MSK the user
asked to record BP + pulse by voice. GigaAM transcribed the phrase
perfectly (`[asr] session finished (7.9 s audio): 'Запиши показатели
давления 113 на 71 и пульс 67.'` in `/tmp/mentat-dev.log`), but
`POST /api/ai/parse` returned `{"actions":[]}` (reproduced live through the
running backend). The `ParsedAction` schema in `packages/ai` (built in stage
0010) knows only `task` / `money` / `food` — stage 0011 (Health on real
data) never extended the AI path for vitals. The app then toasted
«Не удалось найти действия в фразе» (`ai_empty`) and reset; the user had to
enter the values by hand (server rows bp 113/71 + pulse 67, slot bedtime,
`recorded_at` 2026-12-15T20:14:59Z / 2026-12-15T20:15:03Z).

## 2. Scope

- In:
  - new `health` action type in `packages/ai` (`kind` bp|pulse|weight,
    `systolic`/`diastolic`, `bpm`, `weightKg`, optional `slot`
    morning|bedtime, decorative `title` label) + rules in
    `RULES_RU` / `RULES_EN`;
  - `applyActions` (`apps/expo/src/data/actions.ts`): the health branch —
    validation with the SAME ranges as the manual vital form, writing via
    the existing `logVital` (local-first + sync outbox); return value
    changes from `number` to `{ written, errors }` (errors = i18n keys of
    rejected out-of-range vitals);
  - voice confirm screen (`ai-chat.tsx`): `health` in `TYPE_META`
    (icon) + detail line "113/71 мм рт. ст. · Перед сном";
  - text-input preview (`actions-preview.tsx`): editable numeric fields
    (the saved values) + the slot label they will be written to;
  - out-of-range values from speech/text → NOT written, the same
    validation toast the manual form shows («Проверьте пульс (20–300)»);
  - new i18n key `chat_action_health` (ru/en);
  - web AI input (`apps/next/components/ai-input.tsx`): type-correct
    handling — a `health` action is reported as a visible failure (the web
    has no Health tab / REST endpoint);
  - extended wall-clock windows (user decision, 2026-12-16): the
    morning zone extends to 15:00, the bedtime zone covers 15:00 →
    06:00 of the next day, so that pre-06:00 measurements land in
    YESTERDAY's bedtime row — exactly the window the Health tab keeps
    editable (LATE_EVENING_HOUR = 6);
  - device E2E on the Galaxy A56 (added after the initial server-level
    pass): today's vitals deleted from the server DB (the device's local
    replica self-heals via the full-table-replacement sync pull), APK
    rebuilt with the new JS, the user re-speaks the same values, the new
    rows are verified in the server DB + on the device.
- **Round 2 (user decisions, 2026-12-16, same stage):** the
  "В наличии" block reworked to the stage-0009 Refills design + med
  supply refills by voice/text:
  - stock card rebuilt on the Refills card design (emerald-bordered
    elevated card, subtitle, per-med rows with the dose-glyph chip, the
    supply bar, the remaining count and the status pill);
  - ALL tracked meds are listed (not only the ones running out within 3
    weeks — the subtitle still counts those);
  - supply bar = status indicator: RED when out of stock (empty bar),
    AMBER when less than a week of supply is left (proportional to
    days-left / 7), GREEN FULL when a week or more is left;
  - the per-row "Перезаказать" buttons are dropped;
  - "Заказать всё" is renamed "Пополнить" and switches the block into
    INLINE editing (round 3: NOT a modal — user decision): the rows'
    counts become editable fields in place of the supply bars and two
    buttons appear at the bottom of the block, "Отмена" /
    "Сохранить"; Save → one shared-supply write per changed med name +
    sync + one top toast;
  - the right-side date label of row 1 is always shown: "Заказать до
    {date}" while the med needs action (out of stock / under a week),
    "Хватит до {date}" for the green ones — so the green rows carry no
    status pill (the date would be printed twice);
  - a new `stock` action type in `packages/ai` (`medName` matched
    against the regimen app-side, `op` "add"|"set", `amount`,
    decorative `title`) + rules in `RULES_RU` / `RULES_EN`:
    «Пополни Золофт на 28 таблеток» → add, «Установи количество
    таблеток у Золофт равное 29» → set;
  - `applyActions` stock branch: name matching (exact
    case/space-insensitive, then containment either way — ASR-noise
    tolerant), "add" sums onto the current shared supply (same-name
    rows share one stock), "set" replaces it; unmatched name →
    `stock_med_not_found` toast;
  - `setMedStockByName()` in `data/local.ts` (writes to the name's
    tracking row, or the first row of that name when tracking starts);
  - voice confirm card + text-input preview show the stock action
    (Pill icon, "Пополнить на N" / "Установить запас: N" detail,
    editable medName + amount);
  - web AI input: `stock` → visible failure like `health`.
- Out (explicitly NOT doing in this stage):
  - web Health tab + `/api/health` REST endpoint (future stage);
  - user-stated dates through the AI path («вчерашний пульс») — the
    phrase itself cannot pick a date; the only date logic is the
    `resolveVitalTarget` window above;
  - the "За 2 часа до сна" (evening) slot for vitals — that section has no
    vital rows (`VITALS_BY_SLOT.evening = []`), so "вечером" in speech
    maps to slot `bedtime`.

## 3. Plan

1. `packages/ai`: add the `health` member to the `ParsedAction`
   discriminated union + the health bullet in both rule sets.
2. `apps/expo`: `data/actions.ts` — health branch +
   `resolveVitalTarget()` (explicit slot from the phrase → today;
   otherwise wall-clock windows mirroring the Health tab's editing
   rules: 06:00–14:59 local → today's "morning", 15:00–23:59 →
   today's "bedtime", 00:00–05:59 → **yesterday's** "bedtime" — the
   "late evening" rule (LATE_EVENING_HOUR = 6) keeps the previous
   day's evening + bedtime editable until 06:00) + range validation +
   `{ written, errors }` return; surface the errors as toasts in
   `voice-engine.ts` (auto mode + confirm) and `ai-input.tsx` (text
   confirm).
3. `apps/expo` UI: `ai-chat.tsx` (TYPE_META + actionDetail),
   `actions-preview.tsx` (editable fields), `translations.ts`.
4. `apps/next/components/ai-input.tsx`: `else` → `else if
   (action.type === "food")`, health → `return false` (visible error, no
   fake success).
5. LLM verification through the live `POST /api/ai/parse`: the incident
   phrase, slot phrases, weight with a decimal, regression phrases
   (money/task), both locales (the user's account has server-side
   `locale=en`, so RULES_EN is the production prompt path for them).
6. Stage gate: typecheck (`@mentat/ai`, `mentat-mobile`, `tsc --noEmit` in
   `apps/next`) + `npx expo lint`.
7. Docs: this folder + the index row.

## 4. Acceptance criteria

- [x] «Запиши показатели давления 113 на 71 и пульс 67.» → actions
      `[bp 113/71, pulse 67]` (no slot — time not stated).
- [x] «утром …» → `slot: "morning"`; «вечером/перед сном» →
      `slot: "bedtime"`; unstated time → app default (wall clock).
- [x] Weight with a decimal («89,6») → `weightKg: 89.6`.
- [x] Out-of-range values (e.g. pulse 10) are not written; validation
      toast instead. (code-level: same ranges + same i18n keys as the
      manual form; exercised via the reject path in `applyActions`)
- [x] Existing action types (task / money / food) unaffected — regression
      phrases parse as before.
- [x] Typecheck of all three packages + `expo lint` clean.
- [x] Round 2: «Пополни Золофт на 28 таблеток» → `stock add 28`;
      «Установи количество таблеток у Золофт равное 29» → `stock set 29`
      (verified through the live parse endpoint on the production
      RULES_EN path).
- [x] Round 2: the stock card lists all tracked meds; the bar is red
      (empty) at 0, amber under a week, green full above a week; the
      "Пополнить" form edits every med's count at once.
- [ ] Round 2: device E2E — the user re-speaks a refill phrase on the
      A56 (or uses the form) → the count changes in the card + the
      server DB after sync.
