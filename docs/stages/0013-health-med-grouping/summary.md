# Stage 0013 — Final Report

**Completed:** 2026-12-15

## 1. What was done

The Health tab's medication UI was reworked around **time-window groups**
(one card + one checkbox per morning / 2h-before-sleep / bedtime) and a
**page-level edit mode** for regimen management. `medication-reminders.tsx`
reworked in place (the stage-0009/0011 screen), shared schema + migrations +
server sync relaxed for fractional doses.

**Grouping + single checkbox** (`MedGroup`)
- All meds of one slot render on ONE background (rounded card) with ONE
  30×30 checkbox in a 44×44 touch target (right edge, vertically centered
  on the group).
- Semantics: the group is "taken" ⇔ every med of the slot has a dose event
  for the shown day. Checking → `logDose` upsert for EVERY med of the slot;
  unchecking → `deleteHealth` for every event id in the slot. The `Actions`
  contract of the route (`apps/expo/src/app/(tabs)/health.tsx`) is UNCHANGED
  — the pattern loops the existing per-med handlers.
- Taken state: the card's background becomes `pal.emeraldTint` — the exact
  same highlight a recorded vital row uses (no green border).
- Read-only past days: unfilled groups dimmed (opacity 0.6), no checkbox
  rendered at all, no add rows even in edit mode, rows not tappable.

**Dose icons instead of "N capsules"** (`DoseGlyph` / `DoseIcons`,
react-native-svg)
- A dose is drawn as pill icons: one icon per whole unit, a half icon for
  0.5, a quarter icon for 0.25 (decomposition `2 → [1,1]`, `1.5 → [1,0.5]`,
  `0.75 → [0.5,0.25]`, `0.25 → [0.25]`).
- The filled fraction uses the med's full colour; the remainder stays the
  faint tint + outline. Capsule/inhaler/bottle fraction = clipPath of the
  left part of the length; tablet half = left half-disc; tablet quarter =
  the upper-left 90° pie slice.
- Shape + colour are deterministic per med id (`medVisual(id)` hash).

**Edit mode** (screen-local boolean, not persisted)
- Header button right of the day title: "Редактировать" (Pencil chip) ↔
  "Готово" (Check, emeraldTint chip).
- Only in edit mode (AND the day editable): "Добавить препарат" dashed rows
  appear per slot, and med rows become tap-to-edit (inline accordion with
  the `MedForm`). In view mode rows are inert — the group checkbox is the
  sole control. Clicking a pill icon never opens the form.

**Form / data changes**
- `meds.qty`: integer → `real` in the shared schema
  (`packages/db/src/schema.ts`); drizzle-kit generated data-preserving
  table-rebuild migrations (server `0004_purple_night_thrasher.sql`,
  mobile `0003_careless_stick.sql`). Server zod: `z.number().positive().max(99)`.
- Form qty: decimal input (ru comma), 0 < qty ≤ 99, 0.25 steps only —
  guarantees an exact icon decomposition.
- The planned-time field was dropped from BOTH display and edit form;
  new rows auto-assigned the slot default (08:00 / 21:00 / 23:00), edits
  keep the row's existing time (column stays NOT NULL).
- Vital-input placeholders (weight / BP / pulse) removed; row padding +
  icon size aligned with the vital rows (12 dp padding, 44 dp icon zone,
  36×20 glyph, 16 px/700 names).

## 2. Verification

- `tsc --noEmit` clean (apps/expo, apps/next, @mentat/db), `expo lint` clean.
- Fractional-qty round-trip through `/api/sync` verified earlier
  (push qty=0.25 → pull back → cleanup delete).
- **Full device pass on the phone (Galaxy A56, release APK),
  2026-12-15 MSK — all green:**
  - Health tab renders with restored real data; Локрен qty=0.25 renders a
    quarter glyph (left quarter solid `#EF4444` + faint remainder —
    pixel-sampled); two-whole-pill doses render two icons.
  - User's real regimen entered through the app: Локрен ¼ (tablet,
    morning), Золофт ½ (capsule, morning), Флуоксетин 2 (tablet, morning),
    Миртазапин ½ (tablet, evening) + Миртазапин ½ (tablet, bedtime);
    the 3 demo test meds deleted through the edit form's
    two-tap-confirm delete.
  - Morning group checkbox: one tap → counter 1/6 → 4/6, checkbox
    `#10B981` + white check, card background `#0B2721` pixel-identical to
    a recorded vital row's emeraldTint.
  - Server DB after sync: 3 `health_entries` kind='med' rows (today,
    morning) + 5 `meds` rows with REAL qty (0.25 / 0.5 / 2.0 / 0.5 / 0.5).
  - Read-only past day (user's own Mon data): no checkbox, unfilled group
    dimmed to `#13151B` (= pal.row @ 0.6 over page bg, pixel-verified),
    edit mode is a no-op there.
  - No placeholders on vital inputs, no planned-time chips anywhere.

## 3. Gotchas worth remembering

- **Sync FK incident (data-loss bug, fixed this stage):** mobile migration
  0003 (table rebuild) ends with `PRAGMA foreign_keys=ON` — the first in
  the lineage to flip the connection's FK state; the app never inserts the
  signed-in user into the local `users` table; `syncNow()`'s pull DELETEd
  local rows then INSERTed server rows WITHOUT a transaction → first insert
  threw `FOREIGN KEY constraint failed`, `catch {}` swallowed it → local
  tables left wiped. Fixes: (A) `PRAGMA foreign_keys = OFF` after
  `applyMigrations()` in `getDb()` (local DB is a replica; integrity is
  enforced server-side); (B) the pull's table replacement is now one
  `d.transaction(...)` so a failed insert rolls back the deletes. Server
  data was never at risk — recovery = install fixed APK → relaunch → next
  sync cycle re-pulls everything.
- **Bridgeless RN release builds turn UI crashes fatal:** an uncaught JS
  exception on the mqt thread kills the Android process (signal 9), no
  redbox. Diagnose via `adb logcat` (`FATAL EXCEPTION: mqt_v_native` +
  `ReactNativeJS` component stack).
- **react-native-svg elements must be the package's capitalized React
  components** (`Defs`, `ClipPath`, `G`, `Rect`, …) — lowercase DOM tags
  (`<defs>`, `<clipPath>`, `<g>`, `<rect>`) are not registered RN views
  and crash with "View config getter … start component names with a
  capital letter".
- **Signed vs unsigned shift in the med colour hash:**
  `colors[(h >> 3) % 6]` with `h` unsigned in [0, 2**32) goes negative for
  hashes ≥ 2**31 (JS `%` keeps the sign) → `colors[-k]` = undefined →
  `tint(undefined)` → crash on ~42 % of new meds. Use `>>> 3`.
- **MedForm's delete-confirm window is 3 s** (`setTimeout` reset) — the
  two taps (arm + confirm) must land inside it; automation round-trips are
  slower, so both taps go in one script with a short delay.
- **mobile-mcp element refs are re-issued on every list call** — always
  re-list before tapping by ref; on this device coordinate taps also
  mis-fire occasionally (use fresh ref taps).
- **The Food tab's "known foods" quick-add chips derive their "N ккал на
  100 г" from the user's own recent entries**; the kcal/macros of a new
  entry are the SERVER AI's estimate (name + grams in, AI values out).

## 4. Hand-offs

- The user's real regimen now lives on device + server (5 meds, fractional
  qty); today's morning group is marked taken (3 dose events).
- All stage-0013 changes are UNCOMMITTED on branch `main` (commit/push only
  on explicit user command).
- The Za-dachi (tasks) tab remains the stage-0007 demo calendar screen —
  unrelated to this stage.
- If future work touches `meds.qty` consumers, remember it is REAL now
  (0.25 steps) on both lineages and in the sync payloads.
- User-tracked stock is now SET (round 6): Локрен 19,75 / Золофт 1 /
  Флуоксетин 27 / Миртазапин 17 (the shared supply lives on the
  EVENING row; `consumeStock`'s same-name-sibling fallback keeps the
  count whole-tablet/day — see log.md round 6).
- The Health header now has TWO icon-only buttons: the "График" stub
  (no action yet — the chart screen is a future stage) and the
  edit-mode PENCIL (round 7 replaced the round-6 gear on the user's
  request). The page layout is the ORIGINAL scrolling one (round-7's
  fixed header was reverted in round 8 — the header + 7-day strip +
  sections all scroll together).

## 5. Addendum — user-feedback rounds (2026-12-15, after the device pass)

Eight user-feedback rounds were implemented on the phone, each
device-verified (full details in `log.md`):

1. **Group = one counter item + VitalRow-style card header + ONE
   uniform dose glyph.** "Утро" reads "2/4" (was 4/6); the group card
   is a header row (bottle-with-cross icon chip + "Приём препаратов" +
   checkbox on the right) over the med list; the dose icons are a
   single amber (#F59E0B) circle (whole = disc + score line, ½ / ¼ =
   filled fraction + dashed outline) — the stage-0009 multi-colour
   per-id glyph set is gone.
2. **Icon polish + the check is FINAL.** Icons 22→26 dp; whole icon
   got the tablet score line; the quarter's dashed-arc SVG flags bug
   fixed (sweep=1 resolved to the mirrored circle → dashes off-viewBox
   and invisible); header chip icon = apothecary bottle with a cross
   (custom `IntakeIcon`). Once a window is marked taken the checkbox
   DISAPPEARS (user correction: a static filled check was not wanted)
   — the emeraldTint background is the "taken" signal; unmarking is not
   offered anywhere (`onDoseUndo` stays in the contract only).
3. **Server-confirmed top notifications.** Every Health-tab write
   (vital save / group mark / med add-update / med delete) toasts at
   the top ONLY after the server acknowledged it: new contract member
   `Actions.onSync` (route wires it to `syncNow()`), one retry covers
   the periodic-sync-in-flight false-negative; success title or
   "Не удалось отправить" (danger).
4. **"In stock" section restored + page compaction.** New
   `meds.stock_count` column (REAL, nullable = not tracked; server
   migration `0005_short_bastion`, mobile `0004_dizzy_the_hunter`):
   the user sets the remaining count in the med form ("Остаток" field,
   sharing its line with the dose field; 0.25-step fractions allowed —
   e.g. 19,75 for a med taken quarter by quarter), and it decrements by the
   dose qty the moment a window is marked taken
   (`consumeStock` in `src/data/local.ts`). The "В НАЛИЧИИ" card at
   the bottom of the page lists every tracked med (count + unit
   short; 0 = "Закончился" in danger colour) and is hidden when no
   med is tracked. The whole page got ~15–25 % tighter (row heights,
   icon chips, inputs, buttons, paddings — see log.md for the full
   list; the 26 dp dose icons were kept per the user's earlier
   explicit request). (Round 5, logged separately in log.md: the
   stock field accepts 0.25-step decimals — the user's real Локрен
   value is 19,75.)

   Data cleanup performed on the server DB on the same day per user
   instruction: today's (2026-12-15) records reduced to the morning
   track only (weight 89.6 + the 3 morning dose events); 13–14 Dec
   health records deleted; food entries never touched.

5. **Header icon buttons + quarter dividers + shared stock (round
   6).** The header's "Редактировать"/"Готово" text pill became TWO
   icon-only 32×32 chips: the "График" stub (lucide `ChartLine`, no
   action yet — a11y label via the new `health_chart` key) and the
   edit-mode toggle as a `Settings` gear (ON = emeraldTint chip +
   bright-emerald gear, pixel-verified). The quarter dose glyph
   gained dashed vertical/horizontal dividers — the tablet reads as
   "split into four equal parts, one filled, three empty"
   (pixel-verified: dense TL quadrant 66 %, sparse symmetric dashes
   in the other three). Stock is now a SHARED supply per med name:
   the count lives on one row, and `consumeStock` falls back to the
   tracked same-name sibling row when the taken row isn't tracked —
   Миртазапин (½ evening + ½ bedtime) now counts down a whole
   tablet/day off the single "17" the user sees, and the "В
   НАЛИЧИИ" card lists each med ONCE (no duplicate rows). The
   user's stock values were set in the server DB: Золофт 1,
   Миртазапин 17 (evening row), Флуоксетин 27 (Локрен 19,75 was
   already user-set). Device-verified incl. the fallback (marking
   the bedtime group dropped the evening row 17 → 16.5 server-side)
   + the first on-device visual capture of the "Отмечено" success
   toast; test data cleaned up afterwards (event deleted, stock
   restored, the phone self-healed via the next sync pull).

6. **Round-7 corrections (same day).** The round-6 quarter-glyph
   dashed dividers were REVERTED (back to filled quarter + dashed
   outline, pixel-verified: the divider bands went 43/56 → 0/10
   amber px). The gear icon was replaced by the EDIT (pencil) icon
   ("сделай всё-таки иконку 'редактировать'") — same icon-only chip
   and active states. The header (eyebrow + day title + the two
   icon buttons — and the 7-day strip on a same-evening follow-up:
   "выбор из 7 дней тоже попал в заголовок") is now FIXED above the
   scroll area — only the day's sections scroll below it; the day
   picker works from its pinned position (device-verified: tapping
   "пн 14" in the fixed strip switched the day). The keyboard
   field-into-view math gained a `kavTopRef` offset for the KAV's
   new position below the fixed header (device-verified: a focused
   BP input scrolled to 61 px above the IME top edge; the offset
   picks up the strip's height automatically — it is measured from
   the whole block's onLayout).

7. **Round-8: fixed header REVERTED.** The round-7 fixed-header
   experiment (header + day picker pinned above the scroll area)
   was dropped on the user's request ("вернём как было изначально,
   без закреплённого хедера") — the header, the 7-day strip and the
   sections scroll together again (the original round-6 layout);
   `kavTopRef` + the keyboard offset went with it (original
   `visibleBottom` formula restored). KEPT: the round-6/7 icon-only
   header buttons (the "график" stub + the edit pencil), the
   reverted quarter glyph, the shared-stock `consumeStock` fallback
   and the user's stock values. Device-verified (header + strip
   scroll away at scroll-bottom again; the strip still switches
   days; pencil toggle clean).
