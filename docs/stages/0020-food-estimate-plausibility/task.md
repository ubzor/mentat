# Stage 0020: AI food-estimate plausibility guard (parse path)

**Status:** in progress
**Started:** 2026-12-17

## 1. Goal

Fix the 2026-12-17 incident where food actions estimated by the LLM through
the phrase-parse path (voice + text AI input) were written with physically
impossible values — 30 g turkey → 495 kcal (16.5 kcal/g), 10 g cheese →
100 kcal (10 kcal/g) — while the manual-add path (same model) stayed sane.

## 2. Scope

- In:
  - Server-side post-processing in `parsePhrase` (packages/ai): Atwater
    consistency guard + physical-plausibility checks (energy density
    ≤ 8 kcal/g; dry matter ≤ 1.1 × weight); implausible pairs are replaced
    with a re-estimate from the proven step-by-step `estimateFoodValues`
    path; on re-estimate failure the macro-derived Atwater kcal is kept.
  - Anchor additions to both prompt sets (ru + en): cooked turkey,
    hard cheese, low-fat cheese — the two foods that failed.
  - Data repair of the user's two bad 2026-12-17 rows in the server DB
    (turkey 495 → ~51 kcal; cheese 100 → ~35 kcal; pasta row kept).
- Out (explicitly NOT doing in this stage):
  - Client-side value validation — the server corrects before values
    reach the confirm card; user edits in the card are final.
  - Product-specific knowledge ("our parmesan is low-fat") — the model
    cannot know the user's brand; anchors + guard only.
  - The demo-account locale mismatch (locale=en on Russian phrases) —
    separate issue, noted for the user.

## 3. Plan

1. Reproduce through the live `/api/ai/parse` and `/api/ai/food-estimate`
   endpoints (done: model output varies run-to-run; parse path has
   catastrophic variance, estimate path stable).
2. Implement `guardFoodValues` + `correctFoodAction` in
   `packages/ai/src/index.ts`; wire into `parsePhrase` for every food
   action.
3. Add the turkey / cheese anchors to RULES_RU/EN and ESTIMATE_RU/EN.
4. Verify: unit-level checks of the guard with the incident values
   (495/30/33/0 @30 g and 100/3/8/0 @10 g must be rejected); live parse
   endpoint runs on the incident phrases; typecheck gate.
5. Repair the two server-DB rows (values + updated_at).
6. Report (summary.md + index row).

## 4. Acceptance criteria

- [ ] A food action from `parsePhrase` whose kcal exceeds 8 kcal/g or whose
      macros exceed 1.1 × grams is re-estimated server-side; the returned
      values are physically plausible.
- [ ] Atwater consistency (within max(5 kcal, 5 %)) is enforced on
      parse-path food actions, same guard as `estimateFoodValues`.
- [ ] The incident value pairs (495 kcal / 30·33 g macros @ 30 g;
      100 kcal / 3·8 g macros @ 10 g) are rejected by the guard and end
      up ≤ ~100 kcal total after correction.
- [ ] A plausible pair (pasta 260 kcal / 8.4·2·52 g macros @ 200 g) passes
      through unchanged.
- [ ] The user's 2026-12-17 turkey + cheese rows are repaired in
      `apps/next/data/mentat.db`.
- [ ] Stage gate: `@mentat/ai` typecheck + `apps/next` tsc --noEmit clean.
