# Stage 0008 — Execution Log

> Live log. Append while working: what was done, key decisions, gotchas.

## 2026-12-13

- **User report:** added "Бутерброд с паштетом" at **40 g** through the
  mobile add sheet (name + grams → AI estimate) → the app stored **131 kcal**.
  User expects ~90–110 kcal (40 g of bread + pâté total).
- **Traced the add path** (no app-side arithmetic anywhere):
  - Add sheet (name + grams only) → `apps/expo/src/app/(tabs)/food.tsx`
    `onAdd` → `api.aiFoodEstimate(title, grams, token)` →
    `POST /api/ai/food-estimate`
    (`apps/next/app/api/ai/food-estimate/route.ts`) →
    `estimateFoodValues(title, grams, user.locale)`
    (`packages/ai/src/index.ts`) → model (OpenAI-compatible,
    `qwen4-35b-a3b` @ `https://ai2.tfl.su/v1`) → `{kcal, protein, fat, carbs}`
    stored as-is.
  - Server DB row confirms the value is the model's answer, not a
    computation: `food_entries` id `01a26e3c-e6ad-72a9-a0f2-a5e3fbcc23d3` →
    `title="Бутерброд с паштетом", kcal=131, protein=2.6, fat=10.5,
    carbs=6.7, grams=40.0`; `created_at == updated_at == eaten_at` (single
    write, no edit).
  - The macros are *internally consistent*: 4·2.6 + 9·10.5 + 4·6.7 = 131.7
    ≈ 131 — so the model's kcal matches its own macros; the error is in the
    macros themselves (10.5 g fat in a 40 g sandwich = 26 % fat by weight).
- **Reproduced directly against the model** (raw
  `/v1/chat/completions`, same prompt text, temperature 0): returns ~130 kcal
  (assumes ~20 g bread + ~20 g pâté, fat ~11 g) — the over-estimate is
  deterministic, not jitter.
- **A/B tested a step-by-step prompt** (decompose dish into ingredients whose
  weights sum to the portion → take per-100 g values from standard tables
  with explicit anchors → scale + sum → verify via
  kcal = 4P + 9F + 4C): model returns **99.3 kcal** (P 3.75 / F 3.75 /
  C 12.65) and shows correct arithmetic — on-table value.
- **Fix shipped** in `packages/ai/src/index.ts`:
  - New `ESTIMATE_RU` / `ESTIMATE_EN` — the 4-step decomposition prompt with
    per-100 g anchor values (wheat bread 265; 9/3/50, rye bread 215; 7/1/41,
    baguette 290; 9/3/56, liver pâté 220; 10/20/1, chicken liver 150;
    17/8/0).
  - `atwaterKcal(p, f, c)` + a guard in `estimateFoodValues`: when the
    model's kcal deviates from its own macros by more than
    `max(5 kcal, 5%)`, kcal is replaced with `round(4P + 9F + 4C)`.
- **Endpoint verification** (demo account, live `next dev`, `@mentat/ai`
  resolves to TS source so no rebuild needed):
  - "Бутерброд с паштетом" 40 g → **96 kcal** (P 3.8 / F 7.4 / C 2.4),
    Atwater 91.4 (guard did not fire, deviation < 5 kcal).
  - Repeat call → **88 kcal** (P 3.6 / F 6.8 / C 3.4), Atwater 89.2 —
    residual model jitter (same kind documented in stage 0006), both on-table.
  - Regression check: "творог" 300 g → **362 kcal** (known ~363) — unchanged.
- **Data fix:** re-estimated the user's row through the live endpoint
  (88 kcal, P 3.6 / F 6.8 / C 3.6) and updated the server DB row directly
  (`kcal` 131 → 88, macros updated, `updated_at` =
  2026-12-13T07:16:55.875Z). Propagation to the phone happens on the next
  sync pull — stage 0006's pull deletes and re-inserts the user's local
  tables from `GET /api/sync/all` every 30 s; no pending outbox op for this
  row existed (its create op was already pushed at 07:10:14.701Z), so the
  stale value cannot be pushed back (last-write-wins compares
  `updatedAt`).
- **Typecheck:** `npx tsc --noEmit` clean in `packages/ai` and `apps/next`.

## 2026-12-13 (follow-up: optimistic add, user request)

- **User request:** tapping "Добавить" should NOT hold the add sheet open
  while the AI estimate is in flight (up to ~7 s on a cold model). Instead:
  collapse the sheet immediately, show the added food in the list WITHOUT
  values — a spinner in place of the kcal and "P – C – F –" for the macros —
  and substitute the values when the server responds.
- **Diagnosis:** `AddFoodSheet.submit()` did `await onAdd(...)` → the sheet
  stayed open for the whole AI round-trip (the await chain: sheet →
  `handleAdd` → screen `onAdd` → `api.aiFoodEstimate` → `createFood`).
- **Design decision — pending rows live in UI state only.** Alternative
  considered and rejected: persist the row immediately with `kcal = NULL`.
  That ripples into the client schema (JS migration), the server schema
  (SQLite cannot `DROP NOT NULL` — table rebuild), the sync `foodRow` zod,
  the web client types, and breaks pull semantics (a local row with no
  server twin is wiped by the pull's delete-and-re-insert). Not worth it
  for the "row survives an app kill during the ~1 s estimate" benefit.
- **Implementation (all in
  `apps/expo/src/components/patterns/nutrition-log.tsx`):**
  - `FoodLogEntry.pending?: boolean`; screen-level state
    `pendingEntries: FoodLogEntry[]` + `pendingSeq` ref in
    `NutritionLogPattern` (ids `pending-1`, `pending-2`, …).
  - `handleAdd`: creates the pending entry (`kcal/p/c/f = 0` placeholders,
    real `title`/`grams`/`time`), renders it, then fires
    `on.onAdd(food)` **without awaiting** — `.then()` removes the pending
    row + fires the existing "Добавлено: X" toast; `.catch()` removes it +
    fires the existing `food_ai_failed` toast (screen-level `toastCard`
    style, top placement).
  - `AddFoodSheet.submit` is now synchronous: `onAdd(...)` → clear the form
    → `onClose()`. The sheet's `busy` state and its failure-toast path are
    gone (the `onError` prop removed from the sheet; failures now surface
    on the screen). The Add button label is always "Добавить" (no
    "Рассчитываем…" state — the wait moved to the list). Closing the sheet
    on the first tap also removes the double-tap hazard.
  - Pending rows merge into **today's** list only (synthesized
    `day.entries = [...day.entries, ...pending]`); they contribute 0 to
    `dayTotals`, so "Съедено" / ring pick the values up via the query
    refetch when the real row lands.
  - `RowHeader`: pending rows render an `EstimatingSpinner` (Reanimated
    ring, the auth-pattern idiom, 14 px, muted base + brand arc) in the
    kcal slot (no "ккал" label) and "P – / C – / F –" in the macro sub-line.
    `FoodRow`: pending rows are non-interactive (tap = no-op, nothing to
    edit or delete); a11y label uses the existing `food_ai_estimating`
    string. The "Недавние" tag cloud is unchanged — pending entries are not
    in `days`, so no "0 ккал на 100 г" plates.
  - `apps/expo/src/app/(tabs)/food.tsx` is **unchanged**: its `onAdd`
    already does estimate → `createFood` → `invalidate()` and rejects on
    failure, which is exactly the contract the pattern now calls
    non-blocking.
- **Deliberate behaviour decisions:** the success toast fires when the
  values land (not at tap time — no "Добавлено" before data exists); a
  pending row cannot be edited or cancelled (it resolves or fails); if the
  app is killed mid-estimate the entry is lost (the accepted trade-off of
  the UI-state approach); adding the same food twice yields two independent
  pending rows.
- **Verification so far:** `npx tsc --noEmit` + `npx eslint .` clean in
  `apps/expo`. Device pass deferred — the user will verify on the Galaxy A56.

## 2026-12-13 (device pass, Galaxy A56 `R5GL33BX2PZ`)

- Fresh release APK built (arm64-only, `EXPO_PUBLIC_SERVER_URL=
  http://10.93.0.89:3000`), installed via `adb install -r`, app launched,
  ru + dark (the user's settings). The corrected "Бутерброд с паштетом"
  row rendered with the stage-0008 values (88 ккал, P 3,6 / C 3,6 / F 6,8,
  40 г) — the server-DB fix had propagated through the pull.
- **Success scenario (verified):** add sheet → name "Сырники" + grams
  100 → tap "Добавить" → **sheet closed immediately** (no AI wait) → list
  gained the pending row `Сырники, 11:32` with the spinner (a11y label
  "…Рассчитываем…") and "P – / C – / F –" → ~1–7 s later the row showed
  **234 ккал, P 15,1 / C 19,2 / F 11,6** + top toast "Добавлено: Сырники"
  (y≈249) → "Съедено" jumped 88 → **322 ккал**, "2 позиции".
- **BUG FOUND — machine-speed double-tap submitted twice.** Batch of two
  taps on "Добавить" (no delay) produced **two** pending rows ("Йогурт"
  ×2, both estimated: 92 / 90 ккал — model jitter on identical calls).
  Root cause: React state updates are async — the second tap landed before
  the re-render, so `canSubmit` was still true in the stale closure and
  `submit()` ran again (two pending rows, two AI calls, two stored meals).
  **Fix:** a `submittedRef` (useRef) checked + set SYNCHRONOUSLY at the top
  of `submit()` (same-frame second tap sees the guard already set), reset
  in a `useEffect` on `open` (writing the ref during render is an eslint
  error — refs must not be touched in the render phase). Rebuilt APK
  (~2 min), reinstalled, re-tested: same double-tap batch → **exactly one**
  pending row ("Каша, 11:38, Рассчитываем…" → 87 ккал).
- **Failure scenario (verified):** stopped the Next dev server
  (`kill` on the turbo/next process tree; restarted afterwards with
  `pnpm dev`, back in <2 s) → add "Тест ошибки" 50 г → the pending row did
  NOT survive (fetch ECONNREFUSED → onAdd rejected → removed) + top toast
  **"Не удалось рассчитать значения — проверьте сеть"** (danger colour).
- **Offline outbox (incidental verification):** "Каша" was added while the
  server was down — it stayed a local row and was pushed by the outbox
  ~20 s after the server came back (visible in the server DB).
- **Tag cloud (verified):** "НЕДАВНИЕ" gained "Сырники, 234 ккал на 100 г"
  (derived from the stored row's kcal/grams) — no "0" plates anywhere.
- **Cleanup:** the four test rows (Сырники 234, Йогурт 90/92, Каша 87) were
  deleted from the server DB after their outbox ops had been consumed; the
  next pull replaced the phone's local tables — the device list is back to
  a single row ("Бутерброд с паштетом, 88 ккал", "Съедено" 88).
- `npx tsc --noEmit` + `npx eslint .` clean in `apps/expo` after the
  double-submit fix.

## 2026-12-13 (follow-up: optimistic edit, user request)

- **User report:** the inline-edit form (tap a row → inline name/grams form)
  misbehaves in all three edit cases:
  1. *name only* — it just overwrites the old name and closes, keeping the
     OLD values (which belonged to the old food — stale data under a new
     name; no re-estimate happens for a non-catalogue rename);
  2. *grams only* — the form shows its own "Рассчитываем…" line and STAYS
     OPEN until the server responds, then updates the value and closes
     (blocking UX, unlike the add);
  3. *both* — same blocking wait.
  Desired: uniform behaviour — the form collapses immediately, name/grams
  update on the row at once, the kcal slot shows the spinner while the
  values are recomputed, then a top notification ("record updated") + the
  recomputed value (exactly the add's optimistic pattern).
- **Design — same principle as the optimistic add:**
  - Pattern-level marker state `recomputing: {id, title, grams}[]` (pure UI
    state). On save the row is transformed for display: new title/grams +
    `pending: true` (reuses the existing pending rendering: `EstimatingSpinner`
    in the kcal slot + "P – / C – F –"), values zeroed → the row
    contributes 0 to the day totals while unknown, like a pending add.
    Unlike pending adds it can live on ANY day (edits happen on past days
    too), so it is a transform of the selected day's entries, not a merge
    into today.
  - `handleUpdate` becomes fire-and-forget (like `handleAdd`): sets the
    marker + `setEditingId(null)` (collapse NOW) → `on.onUpdate(entry,
    patch).then(marker clear + "Обновлено: X" toast).catch(marker clear +
    food_ai_failed toast)`. The marker clear on reject IS the rollback: the
    screen-level `onUpdate` writes to the local DB only AFTER the estimate
    resolves, so on failure the DB still holds the last complete row and
    clearing the marker restores it (name + grams + values).
  - `FoodRowEditForm.save` is synchronous: `submittedRef` guard (same
    double-tap hazard as the add sheet — the form mounts fresh on every
    expansion, so the ref starts false and needs no reset) →
    `onSave(patch)` → the pattern collapses the row; the form unmounts
    with the accordion animation. The form's `busy` state, its
    "Рассчитываем…" line and its error-toast path are gone — `onError`
    removed from the form/row/section chain entirely (toasts are
    screen-level now); the unused `toastStyle` helper deleted.
  - Screen-level `onUpdate` (`apps/expo/src/app/(tabs)/food.tsx`) — the
    behaviour change: a title that still matches the catalogue re-derives
    from catalogue × grams (deterministic, no AI — resolves instantly, the
    spinner is invisible); **ANY non-catalogue change re-estimates via AI —
    including a pure rename** (the food itself changed, so the stored
    values are stale; previously a non-catalogue rename updated the title
    only and kept stale values). A non-catalogue entry stored without
    grams keeps the title-only update (the server estimate requires a
    positive grams).
  - New i18n key `food_toast_updated` ("Обновлено" / "Updated"); the toast
    mirrors `addedToast` (title + timestamp description).
- **Deliberate behaviour decisions:** the row under recomputation is
  non-interactive (it renders as pending — tap is a no-op, nothing to edit
  while values are unknown); the day total drops while the row's values
  are unknown (honest "unknown" semantics, consistent with pending adds)
  and jumps when they land; killing the app mid-estimate loses the edit
  (UI-state trade-off, same as pending adds).
- **Verification:** `npx tsc --noEmit` + `npx eslint .` clean in
  `apps/expo`.
- **Device pass (Galaxy A56 `R5GL33BX2PZ`), fresh APK (arm64-only):**
  the user's own rows were the test data ("Свиная котлета" 174 ккал/60 г
  non-catalogue, "Банан" 98/100 г non-catalogue, "хлеб ржаной"
  101/50 г non-catalogue — the local catalogue is English-only, so every
  Russian title goes through the AI path).
  - *Name-only ("Свиная котлета" → "Плов"):* tap "Сохранить" → form
    closed **instantly** → row "Плов, 10:10, Рассчитываем…" + spinner +
    "P – C – F –", "Съедено" 373 → 199 ккал (the row contributes 0 while
    unknown) → values substituted (**157 ккал**, P 7,1 / C 17,5 / F 6,4) →
    "Съедено" → 356. Server DB row updated to the complete new values
    only after the estimate resolved.
  - *Grams-only ("Банан" 100 → 200 г):* same flow → **197 ккал**
    (consistent ~98.5 kcal/100 g scaling of the previous estimate).
  - *Both ("Плов" → "Плов с курицей" + 60 → 200 г):* row showed the new
    name + 200 г + spinner at once; on settle **304 ккал** + top toast
    **"Обновлено: Плов с курицей"** (y≈249, caught in a 2-s polling dump);
    "Съедено" 298 → 602.
  - *Double-tap ("Плов с курицей" grams 200 → 250, machine-speed batch of
    two taps on "Сохранить"):* exactly **one** pending row ("…Рассчитываем…",
    250 г shown at once) → resolved to **374 ккал**; server log: the
    estimate-call count went 9 → **10** (one re-estimate, the
    `submittedRef` guard works).
  - *Failure (server stopped, "Плов с курицей" → "Борщ" + 250 → 300 г):*
    tap "Сохранить" → fetch ECONNREFUSED (~instant) → the row **rolled
    back** to "Плов с курицей, 250 г, 374 ккал" (previous name/grams AND
    values) + top toast "Не удалось рассчитать значения — проверьте
    сеть"; no "Борщ" row, day total unchanged.
  - *Observation (not a defect in the fix itself):* with a COLD model
    (today the endpoint answered in ~9.5–11.7 s per estimate) one edit
    showed its OLD values for a few seconds before the recomputed ones —
    the window between the marker clearing (on resolve) and the local
    query refetch / 30-s sync pull landing. A warm-model run (~1.5–7 s)
    showed a clean pending → new-values → toast transition with no
    visible intermediate state. Final state always converges to the DB
    row (verified after every test).
  - *Cleanup:* after the pass the server DB rows were restored to the
    user's pre-test values (with a fresh `updated_at` so the
    last-write-wins upsert could not be overridden by a stale phone push);
    the next pull brought the device back to "Съедено" **373 ккал**,
    3 позиции — exactly the user's state.
