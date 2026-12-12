# Stage 0006 — Final Report

**Completed:** 2026-12-12

## 1. What was done

The mobile **Food** tab was reworked from the stage-4 sample-data Nutrition log
pattern into a working feature on **real data** (`food_entries`): one
chronological, time-stamped list per day, a real 7-day week strip ending today,
manual adding by **name + grams only** (the server AI estimates kcal +
P/C/F), and top-placed toasts. The water card, insight card, "Burned" stat and
the profile circle were removed; the bottom tab bar got real lucide icons.

All 11 user points — plus the follow-up rework (points 12–13: inline row
editing with in-form delete and keyboard-safe fields, then the
accordion-style expand/collapse animation) — the round-2 feedback
pass (one-line footer, icon Delete with a confirm step, top-toast save,
whole-form keyboard scroll) — and the round-3 pass (grams as the only
quantity, add sheet filling the space above the keyboard, "recent" rows
as name-field prefills with a kcal-per-100 g plate) — are covered (see
`task.md` §2 for the verbatim mapping):

| # | Point | Fix |
|---|---|---|
| 1 | Row padding | `FoodRow` gets `px-3` — tile inset from the left, kcal from the right |
| 2 | Delete-by-name bug | entries carry a unique DB `id`; delete/edit act on the `id` (collisions gone by construction) |
| 3 | Breakfast/lunch/dinner/snacks | single `entries: FoodLogEntry[]` list, `time` "HH:MM", ascending; "Add" pill only on **today** |
| 4 | Fake 7-day dates | `buildWeek()` from `new Date()` (6 previous + today); profile circle "M" removed |
| 5 | Sample data | `food.tsx` reads `food_entries` via react-query and maps to `Data` |
| 6 | Water + insight cards | removed with all related state |
| 7 | "Burned" stat | summary = Goal + Eaten + macro bars; ring budget = `GOAL_KCAL` (2 100) |
| 8 | Manual add | name + grams only → `POST /api/ai/food-estimate` → stored values; **no** kcal/P/C/F inputs anywhere; chat/voice food actions now always carry estimated kcal+P/C/F (+grams when stated) |
| 9 | Toasts at bottom | `notify()` → `toast.show({ placement: "top", … })` |
| 10 | Crossed-rectangle tab icons | root cause was expo-router 58's `MissingIcon` ("⏷" glyph); lucide `tabBarIcon` added to all five tabs |
| 11 | Add-sheet clutter | barcode row gone; Recent/Frequent switcher gone (Recent only); list fills the sheet to the bottom edge |
| 12 (follow-up) | Row tap = inline edit + delete | row expands in place (no popup); footer Отмена/Сохранить/Удалить (plain "Сохранить"); swipe-to-reveal removed at the user's request; expand/collapse animated (Reanimated clip 0⇄contentHeight + fade) |
| 13 (follow-up) | Keyboard covers the fields | list in an explicit-behavior `KeyboardAvoidingView` (`"height"` — RN 0.88's default branch is a no-op; `screenY`-based) + the page scrolls the focused field above the shrunken viewport |
| R2 (feedback) | Footer/keyboard/confirm fixes | equal-width one-line "Отмена"/"Сохранить" (flex-1/flex-1) + 44×44 square icon-only Delete (`Trash2`); delete confirmation re-skins the footer ("Отмена" / "Удалить точно?", 3 s auto-disarm, no popup); the hardcoded "Changes saved" status line removed (top toast only); on focus the page now scrolls the **footer** (whole form) above the keyboard — the root cause of "Save does nothing" |
| R3 (feedback) | Grams only + add-sheet behaviour | portions gone: the inline form is **name + grams for every entry** (follow-up: the name field was hidden on catalogue forms — now it's on all of them; "N ккал на 100 г" follows the live name); row sub-lines always "N г"; one `{title, grams}` save path — the catalogue match is re-resolved from the (possibly new) title: a matching name re-derives values from grams (`FoodUpdatePatch.qty` deleted), a renamed entry becomes AI-estimated; with an input focused the add sheet spans **exactly** the space above the keyboard (`height = keyboardTop`, `bottom = keyboard height` — bottom edge on the keyboard top, so the recent list scrolls); "recent" rows = icon + name + kcal/100 g plate, tapping **prefills** the name field (no instant add, the quick-add pill + `onQuickAdd` action removed) |
| R5 (feedback) | Row layout: no icons, time + grams as columns | food tiles removed; the time takes the icon's left slot as a fixed-width column in brand lime (12.5/700) and leaves the sub-line; the sub-line keeps only P/C/F; the grams ("N г") are their own right-aligned 56 px column before the kcal value (rows without grams show "–"); dead FoodTile/Utensils/tint() removed |
| R4 (feedback) | Compact add-sheet layout | top mode: grabber hidden, header pads to just below the status bar / camera via the safe-area top inset (fixed 24 pt was "flush against the camera", 140 pt "too low"); header = two rows — row 1 name (full width), row 2 grams input flex-1 (stretches) + "Добавить" with "+" icon fit-content (w-fit), both h-10 = input height, the pair fills the row; "recent" is a wrapping tag cloud (`flexDirection: row` + `flexWrap: wrap`, the block itself is flex: 1 and stretches down to the keyboard top in top mode) — pill = name + kcal/100 g number (no captions, no scroll), a tag tap still pre-fills the name field |

**Files:**

- `packages/db/src/schema.ts` — `foodEntries.grams: real("grams")` (nullable);
  `src/schemas.ts` — `grams` in `foodCreateSchema`/`foodUpdateSchema`; server
  migration `src/migrations/0002_careful_bromley.sql`
  (`ALTER TABLE food_entries ADD grams real;`).
- `packages/ai/src/index.ts` — `estimateFoodValues(title, grams, locale)`
  (zod `FoodEstimate` + `Output.object`); parse-rules `food` action now
  **always** estimates kcal+P/C/F and captures optional `grams` (RU + EN).
- `apps/next/app/api/ai/food-estimate/route.ts` (new) — `POST {title, grams}`
  → auth → estimate → `{kcal, protein, fat, carbs}`; 503 `ai_not_configured` /
  502 `ai_error` (ai-parse convention).
- `apps/next/app/api/sync/route.ts` — `foodRow` zod gains `grams`
  (nullable); `app/api/food/route.ts` POST passes `grams`; `app/api/food/
  [id]/route.ts` PATCH forwards `grams`.
- `apps/expo/src/components/patterns/nutrition-log.tsx` — full rework
  (single list, `FoodLogEntry` with id+time, `buildWeek`, `rowsToData`,
  delete-by-id, add-on-today, add sheet = name+grams AI form + full-height
  recent list, edit sheet = catalogue portion stepper vs name+grams
  re-estimate, toasts top; water/insight/burned/profile/barcode/switcher gone).
  Round 2: the inline form footer became equal-width Отмена/Сохранить
  (flex-1/flex-1) + a 44×44 square `Trash2` icon button; the trash arms a
  `confirmingDelete` state that re-skins the footer to
  "Отмена / Удалить точно?" (3 s auto-disarm); the stray hardcoded
  "Changes saved" status render is gone (the line shows "Рассчитываем…"
  only while `busy && gramsChanged`); `focusField` reports the footer's
  window position so the whole form scrolls above the keyboard (the old
  `nameRef`/`gramsRef` field refs are removed).
  Round 3: portions removed — the inline form is fully unified: name +
  grams for **every** entry (follow-up to "почему у яблока нет поля
  'название еды'": the catalogue branch no longer hides the title field);
  the "N ккал на 100 г" line and the save routing follow the **live** name
  via `matchCatalog(title)` — a rename out of the catalogue re-routes the
  entry to the AI-estimated path (re-estimate on a grams change), a
  matching name re-derives values from grams; row sub-lines always show
  grams, one `{title, grams}` save path; the add sheet takes a `keyboardTop`
  prop and grows to fill the space above the open keyboard; recent rows are
  single press-targets (icon + name + kcal/100 g plate) that prefill the
  name field; `onQuickAdd`/`handleQuickAdd`/quick-add pill, `useUnitWord`,
  `catalogQty`, the radio/stepper UI and `FoodUpdatePatch.qty` are gone.
  The exported `Data`/`Actions` contract is preserved; `SAMPLE` still runs
  standalone on the same real week.
- `apps/expo/src/app/(tabs)/food.tsx` — real wiring: `useQuery(listFood)` →
  `rowsToData` (local-day grouping, local HH:MM, catalogue tile match by title
  with a neutral `Utensils` fallback); actions → `aiFoodEstimate` +
  `createFood/updateFood/deleteFood` + `qc.invalidateQueries()`. Round 3:
  `onUpdate` re-resolves the catalogue match from the (editable) title —
  a matching name re-derives values from **grams** (`k = grams /
  food.grams`), a renamed entry goes to the AI path; the `onQuickAdd`
  wiring is removed.
- `apps/expo/src/api/client.ts` — `aiFoodEstimate`; `src/data/local.ts` —
  `createFood`/`updateFood` accept/pass `grams`; `src/components/ai-input.tsx`
  stores `grams` on chat-created food.
- `apps/expo/src/app/(tabs)/_layout.tsx` — lucide `tabBarIcon` on all five tabs
  (Home/ListChecks/Wallet/Utensils/Settings).
- `apps/expo/src/app/(tabs)/index.tsx` — `today()` switched from UTC
  `toISOString().slice(0,10)` to local time (matches the Food page's local-day
  grouping; fixes the pre-03:00 UTC+3 mislabel).
- `apps/expo/src/i18n/translations.ts` — ru + en keys for the rework;
  round 2 adds `food_delete_confirm` ("Удалить точно?" / "Delete for
  sure?").
- `apps/expo/drizzle/0001_lumpy_bug.sql` + regenerated
  `src/db/migrations.gen.ts` (client, applied at app open — JS-only).
- `docs/stages/0006-food-real-data/{task,log,summary}.md`; `docs/README.md`
  index.

**Out of scope (as agreed):** a DB food-catalogue table (the local catalogue +
title match stays), a time picker, barcode scanning, profile behaviour, water
tracking, changing the 2 100 kcal goal, the web client UI, the Money/Tasks/
Settings tabs.

## 2. Verification

- `npx tsc --noEmit` — clean in `apps/expo`, `apps/next`, `packages/ai`,
  `packages/db`.
- `npx eslint .` — 0 problems in `apps/expo` (the only workspace with an eslint
  config).
- Server: dev server restarted to apply migration 0002 + the new route.
  `food_entries` shows `grams real`; `POST /api/ai/food-estimate` returns 401
  (no auth) / 400 (bad body) / 200 with a plausible estimate (`200 g boiled
  rice → 260 kcal, P 5.4, F 0.8, C 57`).
- `grams` round-trips: whole-row outbox push → server `foodRow` zod (nullable)
  → server DB; server pull → local insert.

**Device pass** — Galaxy A56 (`R5GL33BX2PZ`, SM-A566B, Android 17), JS-only
release APK arm64 (44.5 MB, `EXPO_PUBLIC_SERVER_URL=http://10.93.0.89:3000`),
demo account. **Dark + ru** (user's original) and **light + en**; original
settings (Русский, Тёмная) restored afterwards. Asserted via mobile-mcp
accessibility tree + exact PNG pixel sampling (`png-exact.js`).

- **Tab bar (point 10):** five real lucide icons; no `MissingIcon` "⏷" text
  nodes in the a11y tree; icon pixels rgb(136,136,136) on rgb(23,23,23)
  (dark) and rgb(132,132,132) on #FFFFFF (light).
- **Real dates (point 4):** header "суббота, 12 декабря" + "Сегодня"; week
  strip Dec 6 (Sun) … Dec 12 (Sat, today, last); past day shows "пятница, 11
  декабря" + "пятница". No profile circle in the header.
- **Summary card (point 7):** ring "Остаток" + "Цель 2 100 ккал" +
  "Съедено" (live: 0 → 242 → 420 → 538 → 722) + 3 macro bars with exact sums
  (e.g. P 40 / C 49 / F 8 = 38.2+2.0 / 4+45 / 7.4+0.6). No "Сожжено"; no
  water card; no insight card (point 6).
- **Row padding (point 1), pixel-verified:** card-coloured gap between the
  card edge and the tile (left) and the kcal value (right) in both themes
  (dark rgb(20,21,17), light #FFFFFF). Neutral tile for non-catalogue
  "творог" = exactly tint(muted, 0.2) over the card — dark rgb(46,48,42),
  light rgb(233,234,232).
- **Add sheet (point 11):** name field (search slot) + grams field, Add
  button disabled→enabled, "НЕДАВНИЕ" recent list from **real DB data**
  (newly logged items on top), quick-add pills; **no** barcode row, **no**
  Recent/Frequent switcher, list fills the sheet. Name field doubles as the
  list filter (typing filters the rows).
- **AI add (point 8):** "творог" + "200 г" → top toast "Добавлено: творог"
  (y≈249, below the status bar — point 9), row "творог 11:44 · 200 г ·
  P 38,2 C 4 F 7,4" + 242 ккал (plausible; server 200 in 6.6 s). One
  interrupted attempt (the device's VPN app dropped the in-flight request —
  sheet stayed open with an error toast, the designed failure path) —
  succeeded after the VPN was fixed. **No kcal/P/C/F inputs anywhere** in
  the add or edit sheets.
- **Quick-add:** pill "бананы" → instant new row "бананы 11:46 · 178 ккал"
  (stored values, no AI call), chronological order kept, top toast.
- **Edit, non-catalogue:** sheet shows tile + "11:44 · 200 г" + 242 ккал +
  macro stats + НАЗВАНИЕ ЕДЫ / ГРАММЫ inputs; Save disabled when unchanged.
  Grams 200 → 300 → hint "Рассчитываем…", Save enabled → AI re-estimate →
  row "360 ккал" (consistent 120 kcal/100 g), time kept, server row updated
  to `grams=300`.
- **Edit, catalogue:** "Apple" + 180 г → 94 ккал, row sub-line "11:47 ·
  1 штука" (portion model, not grams), catalogue tile. Edit sheet: "50 ккал
  на 100 г", unit ⇄ grams radios, stepper 1 → 2 with live "2 штуки · 367 г"
  + 184 ккал → Save → row 184, server `grams=367`.
- **Delete-by-id regression (point 2):** two same-name "бананы" rows
  (11:46, 11:48) → delete the first → top toast "Удалено: бананы", exactly
  that row removed, the other kept, totals recomputed (900 → 722); the
  deleted row is gone from the server DB.
- **Add-on-today only:** on Dec 11 (past) the "Добавить" pill is absent;
  that day's 4 real entries render with their times (479 ккал).
- **Home card:** "Сегодня … 722 ккал" matches the Food page total (local
  day). Server DB after the pass: творог `grams=300`, Apple `grams=367`,
  бананы `grams=NULL` (legacy entry without grams).
- **Light + en:** every UI string localized ("Today", "Remaining", "Goal
  2,100 kcal", "Eaten", "Food", "4 items"), en-US number format ("1,621");
  palette exact: pageBg #F3F4F1, card #FFFFFF, olive ring #6F9235.
- **i18n fix found on-device:** fractional derived quantities picked the
  wrong Russian plural ("1 штук" instead of "1 штука") — `useUnitWord` now
  selects the plural form from `Math.floor(qty)`; final APK rebuilt with the
  fix.

**Follow-up device pass (points 12–13 + accordion animation)** — same A56,
final release APK; **en + dark → en + light → ru + light → ru + dark**
(user's original Русский/Тёмная restored). Keyboard visibility confirmed by
the user visually; a11y coordinates as the objective check.

- **Inline edit (12):** tap on a row expands it in place — header stays,
  form (name + grams / catalogue portion) appears below with the footer
  Отмена · Сохранить · Удалить. The Save button is plain "Сохранить" (no
  kcal in the label; the live estimate preview stays in the status line).
  No popup, no swipe, no long-press; one row expanded at a time.
- **In-form delete (12):** quick-added a duplicate "творог 13:54", opened
  it, tapped Удалить (danger button, rightmost) → exactly that row removed
  (per-id), the 11:44 original and Apple untouched, "2 items", server DB
  after the outbox flush shows the 2 rows.
- **Save + AI (12):** grams 300 → 250 → live "Рассчитываем…" preview →
  Сохранить → row 360 → 303 ккал (consistent 121 kcal/100 g), server
  `grams=250`; restored 300 → AI re-estimate 363 ккал (small model jitter
  vs the original 360 — inherent to AI estimates), server `grams=300`.
- **Keyboard (13):** with a field focused the page scrolls it above the
  keyboard: grams field lands top 1188 px / bottom ≈1290 px vs keyboard
  top 1332 px; the name field (966 px) stays visible too; switching fields
  re-scrolls immediately; Отмена/Сохранить/Удалить stay tappable.
- **Accordion animation:** expand/collapse springs smoothly (clip height
  0 ⇄ measured content + content fade); closing unmounts the form after the
  spring lands (state resets); a mid-close reopen just re-springs. Verified
  in all four theme/language combos.
- **Bugs found & fixed on-device during this pass:** (a) the form measured
  itself as 0 inside the `height: 0; overflow: hidden` clip → animation
  target pinned at 0 (invisible form) — fixed by measuring an absolutely
  positioned content view; (b) `runOnJS(console.log)` from a worklet
  callback crashed the app (`scheduleOnRN` only accepts host functions) —
  the instrumentation switched to a `useRef`-held JS function.

**Round-2 device pass (user feedback fixes)** — same A56, rebuilt release
APK, **Русский + Тёмная** (the user's original settings; the app had
reverted to English between sessions and was restored again). Objective
checks via the mobile-mcp a11y tree (toasts appear as `View text="…"`
nodes — see gotchas).

- **Footer (one-line ru labels):** "Отмена" 368×124 px and "Сохранить"
  369×124 px — equal size; label text nodes 57 px tall (one line, where a
  wrapped label is ≈96 px); "Удалить" is a 123×124 px (44 DIP) square
  trash icon with no text node. No "Изменения сохранены" / "Changes
  saved" text anywhere in the form.
- **Save with the keyboard open:** focused grams field → the whole form
  scrolled above the keyboard (footer 1174–1298 px vs keyboard top
  1332 px, previously the footer sat under the IME) → typed 290 → Save
  (keyboard still open) → AI re-estimate → row "творог, 11:44, 351 ккал",
  form collapsed, top toast "Изменения сохранены" at (325, 249). Restored
  300 → 363 ккал (the server row was pinned back to the original
  363/51.6/14.4/5.7 after a 360 AI-jitter estimate).
- **Delete confirmation:** trash tap → footer re-skins to "Отмена /
  Удалить точно?" (the confirm label one line, 298×57 px) → second tap →
  exactly that row removed, top toast "Удалено: творог" at (385, 249),
  form collapsed. Verified the 3 s auto-disarm (the armed footer reverted
  on its own) and the "Отмена" disarm (note: the *normal* footer's
  "Отмена" closes the form — expected). Two quick-added duplicates
  (14:46, 14:49) were deleted this way, leaving the original demo rows:
  творог 300 г/363 ккал (11:44) + Apple 367 г/184 ккал (11:47).
- **Data incident, no bug:** the Apple row had disappeared before this
  pass — an accidental one-tap delete on the old build (no confirmation),
  which is exactly what the user reported. The sync routes were audited
  (delta upsert/delete by id — correct) and the row was restored into the
  server DB (catalogue-derived values: 367 г = 2.04 × 180 г → 184 ккал,
  P 1.0 / C 51.0 / F 0.8) and picked up by the next sync pull.

 **Round-3 device pass (grams only + add sheet)** — same A56, rebuilt
 release APK, Русский + Тёмная; the user was using the phone in parallel
 (added "бананы 15:14" and "Apple 15:24" themselves) — see the gotcha
 below.

 - **Apple inline form (catalogue):** a single "ГРАММЫ" input seeded
   "367" + "50 ккал на 100 г" under it; **no** unit/grams radios, no
   piece stepper, no "штук" anywhere in the a11y tree. Follow-up build:
   the form is name + grams for every entry — the name field ("Apple")
   is present on the catalogue form too.
 - **Grams re-derivation verified on real data:** a Save with grams 300
   (landed on the user's "Apple 15:24" row because the user switched
   rows mid-test) updated the server DB row to 300.0 g / 150 ккал —
   exactly 300/180 × 90, no AI call.
 - **Row sub-lines:** "творог, 11:44, 363 ккал" / "Apple, 11:47, 184
   ккал" with "… · N г" sub-lines — never "1 штука".
 - **Recent-row plates (keyboard closed):** the "НЕДАВНИЕ" list shows
   icon + name + kcal-per-100 g plate — Apple → "50 ккал на 100 г",
   творог → "121 ккал на 100 г", бананы (no grams) → "178 ккал" total
   (fallback chain works).
 - **Add sheet + keyboard (final build):** with an input focused the
   sheet is full screen height — name (top 221 px), grams (356), "Добавить"
   (1195), "НЕДАВНИЕ" (662) and the recent rows (727–1030 px) all sit above
   the 1332 px keyboard line; the recent list filters live by the name
   field (typing "творог" leaves only the творог row).
 - **Recent prefill (final build):** tapping a recent row — by its name
   area, keyboard open or closed — sets the name field ("творог" / "Apple")
   and keeps the sheet open; **no** entry is created (row count unchanged,
   Add button disabled until grams are typed).
 - **Recent list scrolls with the keyboard open (final build):** the sheet
   spans screen top → keyboard top (bottom edge flush at 1332 px); with 6
   unique titles only 4 rows fit above the IME, a swipe scrolls the list and
   the remaining rows (паштет, параллель 3) reach the keyboard line.
 - **Round-4 layout (final build):** top-mode header below the camera —
   grabber hidden, paddingTop = safe-area top inset (title ≈ just under
   the status bar; 24 pt was "flush against the camera", 140 pt "too
   low") — the tag-cloud block stretches (flex: 1) down to the keyboard
   top; inputs are two rows — row 1 name (full width), row 2 grams input
   flex-1 + "Добавить" with "+" icon fit-content (w-fit), h-10 = input
   height — the pair fills the whole row; "recent" is a wrapping tag
   cloud (row + wrap; name + kcal/100 g, e.g. "творог 121") with no
   scroll — all 6 current titles visible above the keyboard; a tag tap
   pre-fills the name field as before.
 - **Legacy rows gained grams (data fix):** бананы (×2) 200 g → 89,
   хлеб ржаной 60 g → 255, паштет с индейкой 20 g → 240, параллель 3
   100 g → 100 kcal/100 g — portion sizes back-derived from the AI's own
   macros (the old add flow stored no grams); the edit forms now seed
   grams and the tag cloud shows real per-100 g values. A tag without a
   derivable per-100 g shows the name only (no raw-total fallback).
 - **Round-5 row layout (final build):** rows read [time, lime] [name +
   P/C/F] [N г] [kcal] — no icon tiles; grams column right-aligned and
   aligned with the kcal column across rows.
 - **Final data state (server DB):** творог 300/363 (11:44), Apple 367/184
   (11:47) — the original demo rows — plus the user's own rows (бананы
   178 without grams, Apple 367/184 15:24, restored after the mid-test
   300/150 save).

## 3. Gotchas worth remembering

- **`MissingIcon` (crossed rectangles):** expo-router 58 renders a "⏷" Text
  glyph for any tab without `tabBarIcon`; the device font has no such glyph, so
  it draws as a notdef crossed box. Every tab needs an explicit `tabBarIcon`
  that reads the `({ color, size })` props.
- **`tabBarIcon` typing:** the icon callback's `color` is a `ColorValue`
  (may be `null`), not `string` — narrow with `typeof color === "string"`
  before passing to lucide.
- **Delete-by-name bug (stage 4):** removing "the first entry with this
  foodId" across ordered sections silently deletes the wrong row when the same
  food is logged twice. Delete by unique `id` instead.
- **gluestack v5 toasts:** `toast.show({ placement })` — `placement` defaults to
  `bottom`; `"top"` keeps it in the status-bar area, so add `marginTop:
  insets.top` to the toast card.
- **Local-time day vs UTC day:** `toISOString().slice(0,10)` is the UTC date —
  wrong "today" before 03:00 at UTC+3. Use `getFullYear/getMonth/getDate` for
  any local-day grouping.
- **Client DB migrations are JS-only:** `migrations.gen.ts` (regenerated via
  `node scripts/gen-migrations.mjs`, not raw drizzle-kit) is applied at app
  open — a new nullable column needs no native rebuild.
- **Adjust-state-during-render** (not `useEffect`) is the eslint-preferred way
  to re-sync a local copy of a prop when it changes (`react-hooks/
  set-state-in-effect`).
- **Russian plurals for fractional quantities:** derived catalogue
  quantities are fractional (entry kcal ≠ catalogue kcal, e.g. 1.04) — pick
  the plural form from `Math.floor(qty)`, not the raw float.
- **Device-testing hygiene (mobile-mcp):** the sheet's submit button sits
  under the open keyboard — send `KEYCODE_BACK` first, then tap. A third-party
  VPN app on the A56 (Happ) drops in-flight HTTP requests when it takes the
  foreground; the add-sheet failure path (sheet stays open, top error toast)
  is the correct behaviour in that case.
- **RN 0.88 `KeyboardAvoidingView`: a missing `behavior` is a silent no-op** —
  it falls into a default branch that renders a plain view and ignores the
  keyboard entirely (verified in `Libraries/Components/Keyboard/
  KeyboardAvoidingView.js`). Pass `behavior="height"` (Android) / `"padding"`
  (iOS) explicitly. And for the scroll math use the keyboard event's
  `screenY` (the system's visible-window bottom, includes the bottom system
  bar), **not** its `height` (which excludes the bar — ~100 px off on the
  A56). Android 15+ edge-to-edge (targetSdk 36) makes `adjustResize` a
  no-op, which is why the KAV is needed at all.
- **Measuring inside a `height: 0; overflow: hidden` clip returns 0.** A
  child's `onLayout` inside such a box reports 0 (no re-layout after the box
  grows), which pins an "animate 0 → contentHeight" accordion target at 0
  forever (invisible form). Measure an **absolutely positioned** content view
  instead — absolute layout is independent of the parent's height.
- **Worklets: `runOnJS(console.log)` crashes.** The worklets runtime only
  accepts host-function references for `scheduleOnRN`; a bundled
  `console.log` is "local" → `CppException` on the main thread when the
  animation callback fires. Keep a `useRef`-held JS function and call
  `runOnJS(fn)(args)`.
- **Reanimated 3: `withSpring` returns the target value** (a number), not an
  animation object — there is no `.onFinish`; completion is the third-arg
  callback (a worklet; use `runOnJS` inside it).
- **Keyboard scroll target = the form's footer, not the field** (round 2):
  scrolling only the focused field above the keyboard leaves the form's
  button footer under the IME — the buttons untappable, and the designed
  success UX (collapse + toast) looks like "nothing happens". On focus,
  report the footer's `measureInWindow` y + height and scroll that.
- **Gluestack toasts in the a11y tree are `View text="…"`, not `TextView`**:
  `toast.show` renders the toast card as a container view carrying the
  text — a device verification that greps for `TextView.*<toast text>`
  will always miss it. Grep the text without a node-type filter.
- **mobile-mcp `list_elements` is viewport-scoped**: off-screen rows of a
  `ScrollView` (e.g. a form footer below the last row, or rows scrolled
  away) are absent from the dump — a missing element means "off-screen or
  unmounted", not "not rendered". Scroll the list (`mobile_swipe_on_screen`
  from an *empty* area) before concluding.
- **A swipe that starts on a `GButton` row is swallowed** by the row's
  press handler — the list doesn't scroll. Start list scrolls from empty
  padding/margin areas (or inside the expanded form's background).
- **AI re-estimates jitter**: the same food+grams re-estimates to slightly
  different values on each save (300 g творог → 363, then 360 ккал) —
  inherent to the model, not a sync bug; pin exact demo values in the
  server DB when a stable state matters.
- **Keyboard-open sheet geometry (round 3, three iterations):** a
  bottom-anchored sheet with `height = screenY` fills only a
  `2·screenY − screenHeight` strip (324 px on the A56); full screen height
  fills the visible space but leaves the sheet's inner ScrollView viewport
  extending ~1000 px behind the IME — a list shorter than that full
  viewport is judged "not scrollable" and its lower rows become
  unreachable. Correct shape: `height = keyboardTop` + `bottom =
  screenHeight − keyboardTop` (the gluestack Overlay is full-screen
  absolute, so screen coordinates) — the sheet's bottom edge sits ON the
  keyboard top, its ScrollView ends there too, and the list scrolls as
  soon as it is longer than the visible strip.
- **kcal/100 g derivation needs a fallback chain (round 3):** stored
  entries may lack `grams` (chat-created) and non-catalogue titles have no
  portion to scale from — derive per-100 g from stored kcal/grams first,
  then the catalogue portion, then show the stored total kcal.
- **The user drives the device in parallel (round 3):** rows the user adds
  from the phone (бананы 15:14, Apple 15:24) interleave with an
  automated device pass — an "Apple 11:47" save landed on the "Apple
  15:24" row instead. Re-read the a11y tree before each interaction (the
  expanded row / focused field can be a different one than expected) and
  never assume a tap hit the row you expanded; verify results in the
  server DB by row id, not by title.
- **`size="icon"` buttons are a fixed 36×36 box (round 3):** in this
  wrapper the button size variant `icon` compiles to `h-9 w-9` — a
  whole-row recent button was 36 px wide, so the row's `flex-1` name
  text collapsed to zero width (rows showed **icons only** — user:
  "в недавних пропал весь текст") and the tap area
  shrank to the tile (a11y reported the overflowing box as 101×101).
  Fix: `className="w-full h-fit"` on the row GButton — tw-merge lets
  the class prop override the variant, so the whole row (icon + name +
  kcal/100 g plate) becomes one full-width press target at content
  height.

## 4. Hand-offs

- **Food catalogue:** still local in `nutrition-log.tsx`; DB rows match it by
  title. A later stage may promote it to a DB table (and make the add-sheet
  list data-driven) without changing the screen's `Data` contract.
- **Time editing:** entries are stamped at add time; a time picker is a
  follow-up (would need `eatenAt` updates + a new action).
- **Goal (2 100 kcal)** is a constant; a user profile in the DB would make it
  (and the macro goals) per-user.
- **Voice input** remains broken (the vLLM AI server has no audio endpoint) —
  known limitation, out of scope (see `docs/OPS.md`).
- **Web client** is untouched; the nullable `grams` column is backward
  compatible.
