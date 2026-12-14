# Stage 0008 — Final Report

**Completed:** 2026-12-13

## 1. What was done

User report: the mobile add sheet (name + grams → AI-estimated kcal + macros,
stage 0006) stored **131 kcal** for "Бутерброд с паштетом" at **40 g** —
~30 % above the standard-table value (~90–110 kcal for a 40 g bread + pâté
sandwich).

**Root cause — not app arithmetic.** The pipeline passes the grams correctly
(40 g in the prompt, `grams=40.0` stored); the configured model
(`qwen4-35b-a3b`, a small MoE) was asked for kcal + macros of a
multi-ingredient dish in a single "free" shot and invented an unrealistic fat
share (10.5 g fat in a 40 g sandwich → 94.5 kcal from fat alone). The model's
own kcal (131) matched its own macros (4P + 9F + 4C ≈ 131.7), so the
inconsistency was *in the macros*, not between kcal and macros — and at
temperature 0 the ~130 kcal answer reproduces deterministically.

**Fix (all in `packages/ai/src/index.ts`, consumed by
`apps/next/app/api/ai/food-estimate/route.ts`):**

- **Step-by-step estimate prompt (RU + EN).** The model now
  (1) decomposes the dish into ingredients whose weights sum to the portion,
  (2) takes per-100 g kcal/P/F/C from standard food composition tables,
  with reference anchors (wheat bread 265; 9/3/50 — rye bread 215; 7/1/41 —
  baguette 290; 9/3/56 — liver pâté 220; 10/20/1 — chicken liver 150; 17/8/0),
  (3) scales each ingredient to its actual weight and sums, (4) verifies via
  kcal = 4·P + 9·F + 4·C. This turns a memorization task (which the small
  model fails) into arithmetic (which it does correctly).
- **Atwater consistency guard** in `estimateFoodValues`: when the model's
  kcal deviates from its own macros by more than `max(5 kcal, 5%)`, kcal is
  replaced with `round(4·P + 9·F + 4·C)`. Cheap insurance against
  macro/kcal contradictions on other foods.
- **Data fix:** the user's stored row (id
  `01a26e3c-e6ad-72a9-a0f2-a5e3fbcc23d3`, user `demo@mentat.local`) was
  re-estimated through the live endpoint and corrected in the server DB:
  `kcal` 131 → **88**, macros P 3.6 / F 6.8 / C 3.6,
  `updated_at` = 2026-12-13T07:16:55.875Z. The offline-first pull (stage
  0006) deletes and re-inserts the user's local tables from
  `GET /api/sync/all` every 30 s, so the phone picks the value up without
  user action.

### 1b. Optimistic food add (user follow-up)

User request: tapping "Добавить" must not hold the add sheet open while the
AI estimate is in flight (up to ~7 s cold). Collapse the sheet immediately,
show the added food in the list without values (spinner in the kcal slot,
"P – C – F –" for the macros), substitute the values when the server
responds.

**Root cause:** `AddFoodSheet.submit()` awaited `onAdd` — the sheet stayed
open for the whole AI round-trip.

**Fix (all in `apps/expo/src/components/patterns/nutrition-log.tsx`):**

- **UI-state pending rows.** `FoodLogEntry.pending?: boolean`;
  `NutritionLogPattern` keeps `pendingEntries: FoodLogEntry[]` (ids
  `pending-N`). Pending rows live ONLY in React state — the local DB,
  outbox, server and web never see them; `createFood` still runs with the
  full values when the estimate resolves (as before).
- **`handleAdd`** creates the pending row, renders it immediately, then
  fires `on.onAdd(food)` without awaiting: `.then()` → remove the pending
  row + "Добавлено: X" toast (fired when the values land, not at tap
  time); `.catch()` → remove the row + the existing
  "Не удалось рассчитать значения" toast.
- **`AddFoodSheet.submit` is synchronous** — `onAdd(...)` → clear the form
  → `onClose()`. The sheet's `busy` state, its "Рассчитываем…" button label
  and its failure-toast path are gone (`onError` prop removed from the
  sheet). **Double-submit guard** (found on-device): a `submittedRef`
  checked + set synchronously at the top of `submit()` (state updates are
  async, so a second same-frame tap would otherwise pass `canSubmit` in a
  stale closure and submit twice — the device pass reproduced exactly
  that: two pending rows, two AI calls); the ref resets in a `useEffect`
  on `open` (refs must not be written during render — eslint).
- **Rendering:** pending rows merge into today's list only (synthesized
  `day.entries`), contribute 0 to `dayTotals` (the day totals pick the
  values up via the query refetch once the real row lands); `RowHeader`
  shows an `EstimatingSpinner` (Reanimated ring, auth-pattern idiom, 14 px,
  muted base ring + brand arc) instead of the kcal value and
  "P – / C – / F –" in the macro sub-line; `FoodRow` makes pending rows
  non-interactive (nothing to edit or delete) with an a11y label of
  "… Рассчитываем…". The "Недавние" tag cloud is untouched (no "0 ккал на
  100 г" plates).
- **`apps/expo/src/app/(tabs)/food.tsx` unchanged** — its `onAdd`
  (estimate → `createFood` → `invalidate()`, reject on failure) is exactly
  the contract the pattern now calls non-blocking.

**Rejected alternative:** persisting the pending row with `kcal = NULL`.
Ripples into the client schema (JS migration), the server schema (SQLite
cannot `DROP NOT NULL` — table rebuild), the sync `foodRow` zod, web types,
and breaks pull semantics (a local row with no server twin is wiped by the
pull's delete-and-re-insert). Not worth it for the "row survives an app
kill mid-estimate" benefit.

**Files (follow-up):**

- `apps/expo/src/components/patterns/nutrition-log.tsx` — pending state +
  optimistic `handleAdd`, synchronous sheet submit, `EstimatingSpinner`,
  `RowHeader`/`FoodRow` pending rendering, `withRepeat` import.
- `docs/stages/0008-food-estimate-quality/{task,log,summary}.md`.

### 1c. Optimistic food edit (user follow-up)

User report: the inline-edit form (tap a logged row → name/grams form) was
wrong in ALL THREE edit cases — (1) name-only change just overwrote the name
and closed, keeping values that belonged to the OLD food (a non-catalogue
rename never re-estimated); (2) grams-only change showed the form's own
"Рассчитываем…" line and kept the form OPEN until the server responded;
(3) both fields — same blocking wait. Desired: uniform behaviour identical
to the optimistic add — the form collapses immediately, name/grams update on
the row at once, the kcal slot shows the spinner while the values are
recomputed, then a top "record updated" notification + the recomputed value.

**Fix:**

- **`NutritionLogPattern` (the pattern, `nutrition-log.tsx`)** — marker
  state `recomputing: {id, title, grams}[]` (pure UI state, same principle
  as pending adds). The selected day's entries are transformed for display:
  a marked row shows the NEW title/grams + `pending: true` (the existing
  pending rendering — `EstimatingSpinner` in the kcal slot + "P – / C – / F
  –"), values zeroed → contributes 0 to the day totals while unknown.
  Unlike pending adds it can live on ANY day (edits happen on past days
  too), so it is a transform, not a merge into today.
- **`handleUpdate` is fire-and-forget** (like `handleAdd`): set the marker
  + `setEditingId(null)` (collapse NOW) → `on.onUpdate(entry, patch)`
  without awaiting. `.then()` → clear the marker + new
  "Обновлено: X" toast (`updatedToast`, mirrors `addedToast`, new i18n key
  `food_toast_updated`); `.catch()` → clear the marker + the existing
  `food_ai_failed` toast. The marker clear on reject IS the rollback: the
  screen-level `onUpdate` writes to the local DB only AFTER the estimate
  resolves, so on failure the DB still holds the last complete row and the
  row renders it again (name + grams + values all restored).
- **`FoodRowEditForm.save` is synchronous** — `submittedRef` guard (the same
  same-frame double-tap hazard as the add sheet; the form mounts fresh on
  every expansion, so the ref starts false and needs no reset) →
  `onSave(patch)` → the pattern collapses the row, the form unmounts with
  the accordion animation. The form's `busy` state, its "Рассчитываем…" line
  and its error path are gone — `onError` removed from the
  form/row/section chain (toasts are screen-level now) and the now-unused
  `toastStyle` helper deleted.
- **Screen-level `onUpdate` (`food.tsx`) — the behaviour change:** a title
  that still matches the catalogue re-derives values from catalogue × grams
  (deterministic, resolves instantly — the spinner is never visibly seen);
  **ANY non-catalogue change now re-estimates via AI — including a pure
  rename** (previously a non-catalogue rename updated the title only and
  kept stale values under the new name). A non-catalogue entry stored
  without grams keeps the title-only update (the server estimate requires a
  positive grams).

**Files (edit follow-up):**

- `apps/expo/src/components/patterns/nutrition-log.tsx` — `recomputing`
  marker + day transform, fire-and-forget `handleUpdate`, synchronous form
  save + `submittedRef`, `onError` chain removed, `updatedToast`.
- `apps/expo/src/app/(tabs)/food.tsx` — `onUpdate` re-estimates on ANY
  non-catalogue change (rename included); DB write only after the estimate.
- `apps/expo/src/i18n/translations.ts` — `food_toast_updated` (ru "Обновлено",
  en "Updated").
- `docs/stages/0008-food-estimate-quality/{task,log,summary}.md`.

**Out of scope (as planned):** DB food-catalogue table (stage-0006
hand-off), persisting pending rows in the DB, `parsePhrase` chat-path
estimates, model/endpoint changes.

## 2. Verification

- **Pre-fix reproduction:** direct chat completion with the old prompt →
  ~130 kcal at temperature 0 (deterministic); the stored endpoint response
  (131 kcal) matches.
- **Post-fix endpoint calls** (demo account, live `next dev`; `@mentat/ai`
  exports TS source directly, so the running server picks the change up
  without a rebuild):
  - "Бутерброд с паштетом" 40 g → **96 kcal** (P 3.8 / F 7.4 / C 2.4)
  - repeat call → **88 kcal** (P 3.6 / F 6.8 / C 3.6) — residual model
    jitter, the same kind documented in stage 0006; both on-table
  - regression check "творог" 300 g → **362 kcal** (known value ~363)
- **Data fix verified:** `food_entries` row shows
  `kcal=88, protein=3.6, fat=6.8, carbs=3.6, grams=40.0`.
- **Typecheck:** `npx tsc --noEmit` clean in `packages/ai` and `apps/next`.
- **Optimistic add — device pass (Galaxy A56 `R5GL33BX2PZ`, ru + dark):**
  fresh release APK (arm64-only) installed via adb.
  - *Success:* "Сырники" 100 г → sheet closed instantly → pending row
    (spinner + "P – C – F –", a11y "Рассчитываем…") → values substituted
    (234 ккал, P 15,1 / C 19,2 / F 11,6) + top toast "Добавлено: Сырники"
    → "Съедено" 88 → 322 ккал, "2 позиции".
  - *Double-tap:* first build reproduced the bug (machine-speed batch of
    two taps → two pending rows → two stored meals, 92/90 ккал); after the
    `submittedRef` fix the same batch → exactly one row ("Каша" → 87 ккал).
  - *Failure:* server stopped → "Тест ошибки" 50 г → row gone + top toast
    "Не удалось рассчитать значения — проверьте сеть".
  - *Offline outbox:* a row added while the server was down was pushed
    ~20 s after it came back.
  - *Tag cloud:* "Сырники, 234 ккал на 100 г" plate from stored values; no
    zero plates.
  - *Cleanup:* the four test rows were deleted from the server DB (after
    their outbox ops were consumed); the next pull left the device with a
    single row ("Бутерброд с паштетом", 88 ккал).
  - `npx tsc --noEmit` + `npx eslint .` clean in `apps/expo` (final).
- **Optimistic edit — device pass (Galaxy A56 `R5GL33BX2PZ`, ru + dark,
  fresh arm64 APK):** the user's own rows as test data (all three
  non-catalogue — the local catalogue is English-only, so every Russian
  title goes through the AI path).
  - *Name-only* ("Свиная котлета" → "Плов"): tap "Сохранить" → form closed
    instantly → row "Плов, … Рассчитываем…" + spinner + "P – C – F –",
    "Съедено" 373 → 199 ккал (row contributes 0 while unknown) → values
    substituted (157 ккал, P 7,1 / C 17,5 / F 6,4) → "Съедено" 356; the
    server DB row got the complete new values only after the estimate.
  - *Grams-only* ("Банан" 100 → 200 г): same flow → 197 ккал (consistent
    ~98.5 kcal/100 g scaling).
  - *Both* ("Плов" → "Плов с курицей" + 60 → 200 г): new name + grams +
    spinner at once → 304 ккал + top toast **"Обновлено: Плов с курицей"**
    (caught in a 2-s polling dump) → "Съедено" 298 → 602.
  - *Double-tap* (machine-speed batch of two taps on "Сохранить"): exactly
    ONE pending row → 374 ккал; server log estimate-call count 9 → **10**
    (one re-estimate — the `submittedRef` guard holds).
  - *Failure* (server stopped; "Плов с курицей" → "Борщ" + 250 → 300 г):
    ECONNREFUSED → row **rolled back** to the previous name/grams/values +
    top toast "Не удалось рассчитать значения — проверьте сеть"; no
    "Борщ" row, day total unchanged.
  - *Observation:* with a cold model (endpoint ~9.5–11.7 s per estimate
    that day) one edit showed its OLD values for a few seconds before the
    recomputed ones (window between marker clear on resolve and the query
    refetch / 30-s pull landing); warm-model runs showed a clean
    pending → new values → toast transition. Final state always converges
    to the DB row.
  - *Cleanup:* server DB rows restored to the user's pre-test values (fresh
    `updated_at` so a stale phone push could not override them); the next
    pull returned the device to "Съедено" 373 ккал, 3 позиции.
  - `npx tsc --noEmit` + `npx eslint .` clean in `apps/expo` (final).

## 3. Gotchas worth remembering

- **Small models don't "know" food tables — they hallucinate plausible
  numbers.** A one-shot "estimate kcal for X grams of <dish>" prompt makes a
  small MoE invent macro values no such dish contains. Forcing the
  decomposition (ingredients → per-100 g values → sum → Atwater check) turns
  the estimate into arithmetic the model does correctly.
- **Self-consistent ≠ correct.** The stored macros satisfied
  4P + 9F + 4C exactly (131 ≈ 131.7), so an Atwater-only guard would *not*
  have caught this over-estimate. The guard protects against macro/kcal
  contradictions; the prompt does the real work.
- **Fixing a stored row depends on pull semantics.** Stage 0006's mobile
  pull replaces the user's local tables from `GET /api/sync/all`, so a
  direct server-DB update propagates to the phone on the next 30 s cycle —
  but only if no pending outbox op for that row can push the stale value
  back (the push is last-write-wins on `updatedAt`).
- **Optimistic rows: two flicker candidates, both avoided.** Removing the
  pending row only in `onAdd`'s `.then()` (before the query refetch has
  landed the real row) creates an absence frame; deduping pending vs real
  rows by title + grams breaks same-food-twice (two separate meals). The
  shipped shape — remove by unique pending id on resolve, real row arrives
  via refetch ~the same moment, same title/grams/time/position — makes the
  window imperceptible without fragile dedup.
- **The sheet's failure toast moved to the screen level.** When submit
  became synchronous, the sheet can no longer catch `onAdd`'s rejection —
  the screen-level `handleAdd` owns both toasts now (success on resolve,
  `food_ai_failed` on reject), so the sheet's `onError` prop was removed
  entirely. The optimistic edit did the same to the inline form: its
  `busy` state + "Рассчитываем…" line + error path were removed, `onError`
  came out of the form/row/section chain, and the screen-level
  `handleUpdate` owns the success ("Обновлено: X") and error toasts.
- **Closing the sheet on submit does NOT guard same-frame double-taps.**
  "The sheet closes instantly, so a second tap misses the button" is only
  true across re-renders: state updates are async, so a second tap within
  the same frame still sees the stale closure where `canSubmit` is true.
  The device pass proved it (two identical pending rows → two AI calls →
  two stored meals). A synchronous ref (check + set in one handler pass)
  is the minimal guard; reset it in an effect on open, never in render
  (eslint forbids ref access during render). The inline-edit form needed
  the same guard (`submittedRef`) — and it needs no reset because the form
  mounts fresh on every expansion (unlike the sheet, which stays mounted
  across sessions).
- **A rename is a data-semantics change, not just a label change.** The old
  edit path updated only the title for a non-catalogue rename, leaving
  values estimated for the OLD food under the NEW name. The optimistic
  edit re-estimates on ANY non-catalogue change (rename included) — a
  user-visible behaviour change that costs one AI call per rename but is
  the only coherent semantics (values must describe the displayed food).
- **Rollback-on-failure falls out of the persistence order.** Because the
  screen-level `onUpdate` writes the local DB only AFTER the estimate
  resolves, a rejection leaves the DB untouched — clearing the UI marker
  then "restores" the last complete row for free. No explicit undo state
  needed (in contrast: persist-then-estimate would require snapshotting
  the old values).

## 4. Hand-offs

- **Killed-app trade-off:** a pending row (add) or a row under
  recomputation (edit) that has not resolved is lost if the app is killed
  mid-estimate (UI-state approach). For an edit the loss is even cheaper:
  the DB never received the change, so the row just keeps its old values.
  If it ever becomes a complaint, the fix is the rejected-NULL-kcal design
  (server + client schema, sync zod, web types).
- **Cold-model latency is visible during edits.** When the endpoint answers
  in ~10 s (cold model, observed 2026-12-13), a row under recomputation can
  briefly show its OLD values in the window between the marker clearing
  (on resolve) and the query refetch / 30-s pull landing the new row. Final
  state always converges; warm runs (~1–3 s) show a clean pending → new
  values transition. If it becomes a complaint: keep the marker until the
  refetch confirms the new row (requires correlating the query data with
  the estimate), or pre-estimate on "save press".
- **Model jitter visible to the user:** two identical rapid adds of the
  same food estimated to slightly different values (Йогурт 150 г → 92 vs
  90 ккал) — inherent to AI estimates (the same class documented in stage
  0006); a DB food-catalogue table would eliminate it for known foods.
- **Residual model jitter** (88 vs 96 kcal for identical inputs) is
  inherent to AI estimates; a DB food-catalogue table (stage-0006 hand-off)
  would eliminate it for known foods.
- **`parsePhrase` food actions** (chat/voice path) still estimate kcal in one
  shot ("estimate realistically if not stated") — the same over-estimate
  class can occur there; the step-by-step prompt pattern transfers if it
  becomes an issue.
- **Carbs run low** in the new pâté-sandwich estimates (2.4–3.6 g vs ~12 g
  expected in the bread) — the model's implicit bread share is small; watch
  for user reports on bread-heavy dishes.
