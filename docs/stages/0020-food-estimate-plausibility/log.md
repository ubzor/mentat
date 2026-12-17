# Stage 0020 — execution log

## 2026-12-17

### Incident (user report, ~09:25 MSK)

«30 грамм индейки распозналось как 495 калорий, и к сыру тоже есть вопросы.
У нас пармезан маложирный, а там 10 грамм 100 калорий получилось. Макароны
вроде бы верно.»

### Investigation

- Server DB (`apps/next/data/mentat.db`, `food_entries`): the three rows of
  2026-12-17 09:24:46 UTC were written **within 56 ms of each other**
  (created_at .403 / .436 / .459) → one batch write = the AI path
  (`applyActions` after `POST /api/ai/parse`), NOT the manual-add sheet
  (which adds one row at a time):
  - `макароны` 200 g → 260 kcal, 8.4P/2F/52C — sane (1.3 kcal/g; Atwater
    259.6 ≈ 260 ✓)
  - `индейка жареная` 30 g → **495 kcal**, 30P/33F/0C — 16.5 kcal/g,
    physically impossible (pure fat = 9 kcal/g); 63 g of dry matter in a
    30 g portion
  - `сыр` 10 g → **100 kcal**, 3P/8F/0C — 10 kcal/g, impossible; 8 g of fat
    in a 10 g portion
- Pipeline read: voice mic → cloud GigaAM ASR → `POST /api/ai/parse`
  (`parsePhrase` in `packages/ai`) → LLM extracts the actions AND estimates
  kcal/macros in the same single-shot call → confirm card →
  `applyActions` → `createFood` writes the values **verbatim, no guard**.
  The manual-add path (`estimateFoodValues`) has the step-by-step
  decomposition prompt + per-100 g anchors + Atwater instruction + the
  code-level Atwater guard (stage 0008) — the parse path has **none of it**.
- All food rows belong to user `01a26203-3640-726a-9819-184dcb08fa5d`
  (demo@mentat.local, **locale=en**) — so the live path is Russian ASR
  text + `RULES_EN`/`ESTIMATE_EN` prompts with Russian food names (mixing
  noted; not part of this fix).

### Reproduction (live endpoints, model `qwen3.8-27b` on `https://ai.tfl.su/v1`)

Parse path is **non-deterministic run-to-run** — the "glitch" is the model
occasionally returning impossible numbers, and nothing downstream catches it:

- «съел 30 грамм жареной индейки, 10 грамм сыра пармезан и 200 грамм
  макарон» → 49/44/260 kcal (my run) vs 495/100/260 (user's run)
- «индейка жареная 30 грамм» → 50 kcal (my run) vs 495 (user's run)
- «сыр 10 грамм» → **10 kcal** (my run — now UNDER-estimating) vs 100
  (user's run)

Estimate path (manual add) with the same model is stable:
«индейка жареная» 30 g → 53 / 50 / 51 kcal over three runs.

Root cause: the parse path trusts a single-shot LLM guess with zero
server-side validation; the model's per-run noise ranges 10×–50× around the
plausible value for foods that are NOT in the prompt's small anchor list
(buckwheat / rice / pasta / chicken breast). Turkey and cheese are not
anchored → free hallucination.

### Fix

`packages/ai/src/index.ts` (server-side, so voice + text + web AI input all
benefit; the confirm card then shows already-corrected values and any user
edit in the card stays final):

1. `guardFoodValues(kcal, p, f, c, grams)` — pure function:
   - Atwater consistency (same rule as `estimateFoodValues`' existing
     guard): |kcal − (4p+9f+4c)| > max(5 kcal, 5 %) → trust the
     macro-derived kcal;
   - physical plausibility, only when grams are known:
     `kcal/grams > MAX_KCAL_PER_GRAM (8)` → reject (no food exceeds ~8
     kcal/g; butter maxes at ~7.3); `p+f+c > grams * DRY_MATTER_FACTOR
     (1.1)` → reject (dry matter can't exceed food weight).
   - Returns corrected values or `null` (implausible).
2. `correctFoodAction(action, locale)` — applied by `parsePhrase` to every
   food action before the response leaves the server: plausible → keep
   (Atwater-corrected); implausible → re-estimate via the proven
   `estimateFoodValues(title, grams, locale)`; if that throws (AI endpoint
   down / no grams) → keep macros, set kcal to the macro-derived Atwater
   value so the row is at least internally consistent.
3. Prompt anchors (ru + en, both RULES and ESTIMATE): cooked turkey —
   165 kcal/100 g (30/3.6/0), hard cheese — 400 (30/30/2), low-fat cheese —
   330 (26/22/2) — exactly the two foods that failed.

No client change: `applyActions` / confirm card untouched.

### Data repair (server DB)

- `01a28351-80e4-7bfd-85c9-e457b8188b36` индейка жареная 30 g:
  495/30/33/0 → **51/9.4/1.1/0** (median of the three stable live estimate
  runs; Atwater 47.5 vs 51 ✓)
- `01a28351-80fb-7938-a1ec-e2c97dfdc897` сыр 10 g:
  100/3/8/0 → **35/2.5/2.5/0.5** (low-fat parmesan per user; Atwater 34.5 ✓)
- `01a28351-80c3-74db-85cf-0e8904e1efef` макароны 200 g: kept (user said
  "вроде бы верно"; Atwater-consistent).
- Device self-heal: the next sync pull REPLACES local tables with server
  state, and the two rows have no pending outbox ops (already pushed), so
  the phone picks up the repaired values without any app action.

### Verification

- **Guard unit checks** (`/tmp/opencode/guard-check.mjs`, verbatim copy of
  the logic — diff confirms only the TS type annotations differ):
  - incident turkey pair (495, 30/33/0 @30 g) → **rejected** ✓
  - incident cheese pair (100, 3/8/0 @10 g) → **rejected** ✓
    (Atwater fix alone would have left 84 kcal = 8.4 kcal/g — the density
     check is what catches it)
  - pasta pair (260, 8.4/2/52 @200 g) → passes **unchanged** ✓
  - legit dense food (butter 218 kcal @30 g = 7.3 kcal/g) → passes ✓
  - per-100-g-as-portion (165 kcal, 33.6 g dry matter @30 g) → rejected by
    the dry-matter check ✓
  - no-grams case → Atwater fix only (495 → 417) ✓
- **Live end-to-end**:
  - Canary `console.log` temporarily in `correctFoodAction` → fired in
    `/tmp/mentat-dev.log` on a real `POST /api/ai/parse` (`[stage-0020
    canary] correctFoodAction индейка жареная 50 g=30`) → proves the dev
    server hot-reloads `packages/ai` source AND the guard runs on the
    production path. Canary removed afterwards (grep clean).
  - Forced-rejection test: `MAX_KCAL_PER_GRAM` temporarily set to 0.001 so
    every value is rejected → parse of «индейка жареная 30 грамм» returned
    50 kcal / 9P/1.1F (the estimate path's output — re-estimate branch
    proven live) and «сыр 10 грамм» → 40 kcal / 3P/3F/0.2C (Atwater 39.8
    ≈ 40 ✓). Threshold restored to 8 afterwards (grep clean).
  - Natural runs after the fix (threshold 8): full incident phrase →
    46 kcal turkey / 40 kcal cheese / 260 kcal pasta; solo runs → 50 /
    54 kcal. All physically plausible.
- **Stage gate**: `pnpm --filter @mentat/ai typecheck` exit 0;
  `tsc --noEmit` in `apps/next` exit 0 (no mobile-client change, so the
  mentat-mobile gate is unaffected).

### Notes / follow-ups (NOT done in this stage)

- The demo account has `locale=en` while the user speaks Russian — the
  parse/estimate prompts run in English with Russian food names; during the
  forced-re-estimate test the ESTIMATE_EN path transliterated the title
  ("indika zharenyaya"). Cosmetic; user could switch the app language or
  the account locale.
- Under-estimates (e.g. «сыр 10 грамм» → 10 kcal) are NOT caught — there is
  no deterministic way to prove a value is too low without a food database.
  The guard bounds the catastrophic (impossible) side of the distribution.
