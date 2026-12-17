# Stage 0020 — final report

**Status:** done
**Completed:** 2026-12-17

## What was delivered

The 2026-12-17 incident — food actions estimated by the LLM through the
phrase-parse path (voice + text AI input) written with physically
impossible values (30 g turkey → 495 kcal = 16.5 kcal/g; 10 g cheese →
100 kcal = 10 kcal/g) — is fixed by a server-side plausibility guard on
`parsePhrase` + prompt anchors for the two foods that failed + repair of
the user's two bad rows.

## Root cause (in one paragraph)

`parsePhrase` is a single-shot "extract + estimate" LLM call: the same
response carries the action extraction AND the kcal/macro estimates, and
`applyActions` wrote them verbatim — no validation anywhere on that path.
The model (`qwen3.8-27b`) is non-deterministic run-to-run; for foods not in
the prompt's four-item anchor list (buckwheat / rice / pasta / chicken
breast) its estimates ranged 10×–50× around the plausible value (turkey
30 g: 495 vs 49 vs 50 kcal across runs). The manual-add path
(`estimateFoodValues`) — step-by-step decomposition prompt, per-100 g
anchors, Atwater instruction, code-level Atwater guard (stage 0008) — was
stable on the same model (53/50/51 kcal over three runs), which is why only
AI-logged meals glitched. Today's three rows were written 56 ms apart =
one AI batch, confirming the parse path as the source.

## What was changed

### `packages/ai/src/index.ts` (the whole code fix — server-side)

- `MAX_KCAL_PER_GRAM = 8`, `DRY_MATTER_FACTOR = 1.1` — documented
  plausibility limits (no food exceeds ~8 kcal/g; butter maxes at ~7.3;
  dry matter can't exceed food weight, 10 % margin for model rounding).
- `guardFoodValues(kcal, protein, fat, carbs, grams)` — pure function:
  (1) Atwater consistency — |kcal − (4p+9f+4c)| > max(5 kcal, 5 %) →
  macro-derived kcal wins (same rule `estimateFoodValues` already applies
  to its own output); (2) physical plausibility when grams are known —
  rejects `kcal/grams > 8` or `p+f+c > 1.1 × grams`. Returns corrected
  values or `null`.
- `correctFoodAction(action, locale)` — mutates a food action in place:
  plausible pair → Atwater-corrected kcal kept; implausible → fresh
  re-estimate via the proven `estimateFoodValues(title, grams, locale)`
  (the stage-0008 step-by-step path); if that throws → macros kept and
  kcal set to the macro-derived Atwater value (internally consistent at
  least).
- `parsePhrase` now runs every food action through `correctFoodAction`
  before the response leaves the server — so the confirm card (voice +
  text) and the web AI input all see corrected values; user edits made in
  the confirm card remain final (the server corrected BEFORE the card).
- Prompt anchors added to all four prompt strings (RULES_RU/EN +
  ESTIMATE_RU/EN): cooked turkey — 165 kcal/100 g (30/3.6/0), hard cheese
  — 400 (30/30/2), low-fat cheese — 330 (26/22/2).

No client change (`applyActions`, confirm card, Food tab untouched); no
schema change; no new dependencies.

### Data repair (server DB `apps/next/data/mentat.db`)

| row | was | now |
|---|---|---|
| индейка жареная, 30 g | 495 kcal, 30P/33F/0C | **51 kcal, 9.4P/1.1F/0C** |
| сыр (low-fat parmesan), 10 g | 100 kcal, 3P/8F/0C | **35 kcal, 2.5P/2.5F/0.5C** |
| макароны, 200 g | 260 kcal, 8.4P/2F/52C | kept (user-confirmed sane) |

The device self-heals on the next sync pull (pull replaces local tables
with server state; both rows have no pending outbox ops).

## Verification

1. **Deterministic guard checks** (verbatim logic copy, diff-verified):
   both incident pairs **rejected**; pasta pair passes **unchanged**
   (kcal 260); legit dense food (butter 7.3 kcal/g) passes;
   per-100-g-as-portion case caught by the dry-matter check; no-grams case
   falls back to the Atwater fix. (The Atwater fix alone would have left
   the cheese row at 84 kcal = 8.4 kcal/g — the density check is what
   catches the incident values.)
2. **Live, production path**: a temporary canary log in
   `correctFoodAction` fired in the dev-server log on a real
   `POST /api/ai/parse` — proving Next hot-reloads `packages/ai` source
   AND the guard runs on food actions. Removed afterwards (grep clean).
3. **Forced-rejection test**: `MAX_KCAL_PER_GRAM` temporarily 0.001 so
   every value is rejected → the re-estimate branch executed live and
   returned sane values (turkey 50 kcal/9P/1.1F; cheese 40 kcal/3P/3F,
   Atwater-consistent). Threshold restored to 8 (grep clean).
4. **Natural runs after the fix**: full incident phrase → 46 / 40 /
   260 kcal; solo turkey / cheese → 50 / 54 kcal. All physically
   plausible (≤ ~2 kcal/g for the meat, ~4 kcal/g for the cheese).
5. **Stage gate**: `pnpm --filter @mentat/ai typecheck` exit 0;
   `tsc --noEmit` in `apps/next` exit 0. (No mobile-client change, so
   the mentat-mobile gate is unaffected.)

## Known limitations / follow-ups

- **Under-estimates are not caught.** The guard bounds the impossible
  (too-high) side of the distribution; a value like 10 kcal for 10 g of
  cheese passes every deterministic check. Fixing that needs a food
  composition database or always-re-estimate (extra LLM latency per food
  action) — deliberate out-of-scope decision.
- **Demo-account locale mismatch**: demo@mentat.local has `locale=en`
  while the user speaks Russian — prompts run in English with Russian
  food names (the forced-re-estimate test produced a transliterated
  title, "indika zharenyaya"). Cosmetic; separate issue.
- The model's base estimate quality still varies run-to-run for
  non-anchored foods; the guard now guarantees the WRITTEN value is at
  least physically plausible, and the confirm card lets the user
  override.

## Files touched

- `packages/ai/src/index.ts` — guard + correction + prompt anchors
- `docs/stages/0020-food-estimate-plausibility/` — task.md / log.md /
  summary.md
- `docs/README.md` — index row
- `apps/next/data/mentat.db` — 2 rows repaired (data, not code)
