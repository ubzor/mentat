# Stage 0008: AI food estimate quality — overestimated kcal for composite dishes

**Status:** done
**Started:** 2026-12-13

## 1. Goal

Manual food add (name + grams → AI-estimated kcal + macros, stage 0006)
returned unrealistically high values: "Бутерброд с паштетом" at 40 g came
back as **131 kcal** (≈328 kcal/100 g, 10.5 g fat in a 40 g sandwich) —
~30 % above the standard-table value (~90–110 kcal). Make estimates land on
food-composition-table values and keep the returned kcal consistent with the
returned macros.

## 2. Scope

- In:
  - Root-cause investigation of the 131 kcal estimate
  - `estimateFoodValues` prompt rework (RU + EN) in `packages/ai`
  - Server-side consistency guard (Atwater equation) in `estimateFoodValues`
  - Re-compute + fix the user's stored row in the server DB
  - **Optimistic food add (user follow-up):** tapping "Добавить" in the
    mobile add sheet closes the sheet immediately — no waiting for the AI
    response. A pending row (spinner instead of kcal, "P – C – F –")
    appears in the list at once; when the estimate lands, the values are
    substituted in (+ success toast); on failure the row goes away (+
    error toast).
  - **Optimistic food edit (user follow-up):** the inline-edit form's
    "Сохранить" collapses the form immediately, whatever was changed
    (name only / grams only / both — all three cases behaved wrongly
    before: rename kept stale values, grams change blocked the form on
    "Рассчитываем…"). New behaviour is uniform and mirrors the add:
    name/grams update on the row at once, the kcal slot switches to the
    spinner ("P – C – F –") while the values are recomputed, then the
    recomputed values are substituted in + top toast "Обновлено: X". On
    AI failure the row rolls back to its last complete values (+ error
    toast). A rename of a non-catalogue entry now re-estimates (the food
    itself changed, so the stored values are stale).
- Out (explicitly NOT doing in this stage):
  - DB food-catalogue table (stage-0006 hand-off; the local catalogue stays)
  - Persisting the pending row in the DB with a NULL kcal (schema + sync
    + web ripple; rejected — see `log.md`)
  - `parsePhrase` food-action estimates (chat/voice path, separate prompt)
  - Changing the AI model or endpoint

## 3. Plan

1. Trace the add path: add sheet → `POST /api/ai/food-estimate` →
   `estimateFoodValues`; check the stored row in the server DB.
2. Reproduce the estimate directly against the configured model.
3. A/B test a step-by-step decomposition prompt with per-100 g table anchors.
4. Ship the better prompt + an Atwater consistency guard.
5. Re-estimate the user's row through the live endpoint and update the
   server DB row.
6. **Optimistic add:** make the add sheet submit synchronously (close
   immediately), render optimistic pending rows in the food list until the
   estimate settles (spinner + "P – C – F –"), success toast on resolve,
   error toast + row removal on reject. Pending rows live in UI state only —
   the DB keeps receiving complete rows (no schema change).
7. **Optimistic edit:** make the inline form's save synchronous — the row
   takes the new name/grams at once + the pending rendering (spinner +
   "P – C – F –"), the form collapses immediately; the screen-level
   `onUpdate` re-estimates (non-catalogue: ALWAYS — including pure
   renames; catalogue: local derivation) and persists the complete row
   only after the estimate resolves. Success toast "Обновлено: X" on
   resolve; on reject the marker clears → the row rolls back to its last
   complete values + error toast (the DB never saw the incomplete
   change). Same `submittedRef` double-submit guard as the add sheet.

## 4. Acceptance criteria

- [x] "Бутерброд с паштетом" 40 g estimates to roughly 90–110 kcal (table
      value), not ~131
- [x] Returned kcal never contradicts the model's own macros by more than
      max(5 kcal, 5 %)
- [x] The user's stored row is corrected in the server DB
- [x] `tsc --noEmit` clean in `packages/ai` and `apps/next`
- [x] Tapping "Добавить" closes the add sheet without waiting for the AI
      response; a pending row (spinner, "P – C – F –") is visible in the
      list immediately
- [x] When the estimate lands, the pending row's kcal + P/C/F are
      substituted and the "Добавлено" toast fires; on failure the pending
      row is removed and the existing error toast fires
- [x] Pending rows are not editable/deletable, contribute 0 to day totals,
      and never reach the local DB / outbox / server
- [x] `tsc --noEmit` + `expo lint` clean in `apps/expo`
- [x] Device pass on the Galaxy A56: success (spinner → values → toast →
      day total), failure (server stopped → row gone + error toast),
      double-tap (single row — required the `submittedRef` fix, see
      `log.md`)
- [x] Device pass for the optimistic edit (Galaxy A56): name-only change
      (non-catalogue) re-estimates (form closed instantly, row shows new
      name + spinner, values substituted, "Обновлено" toast); grams-only
      change same; combined change same; machine-speed double-tap on
      "Сохранить" → exactly one re-estimate (server log verified); server
      stopped → row rolls back to its previous name/grams/values + error
      toast; the server DB receives only complete rows
