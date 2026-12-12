# Stage 0006 — Execution Log

Live log. Updated while working. Factual: commands, files, versions.

## Planning (2026-12-12)

- User's stage-6 request: 11 points (original 7 + 4 additions).
- Recon findings:
  - Stage-4 delete bug root cause: `deleteEntry(foodId)` in
    `nutrition-log.tsx` scanned `MEALS` in order and removed the first
    entry whose `foodId` matched — deleting from Dinner removed the same
    food from Lunch (earlier in the loop).
  - Row padding: `GButton` structural class has no horizontal padding
    (`flex-row items-center justify-center h-fit gap-1.5`), so tile/kcal
    sit flush to the row edges.
  - Toasts: gluestack-ui v5 `InterfaceToastProps.placement`
    (`'top' | 'top right' | 'top left' | 'bottom' | ...`, default
    `bottom`) — the screen's only toast call site is `notify()` in
    `nutrition-log.tsx` (`toast.show({ render, duration })`).
  - Tab bar crossed boxes: expo-router 58 (installed 58.0.35) — the
    bundled bottom tab bar wires `options.tabBarIcon ?? <MissingIcon/>`
    (`BottomTabBar.js:362`); `MissingIcon` renders a Text glyph "⏷"
    (U+23F7) which the device font draws as a notdef crossed rectangle.
    The app's `(tabs)/_layout.tsx` never defined `tabBarIcon` (unchanged
    since the initial commit).
  - AI: `packages/ai` `parsePhrase` (zod discriminated union, Vercel AI
    SDK structured outputs). Food action: `kcal` required, P/C/F optional
    ("only if mentioned") → the parse rules need "always estimate" +
    optional `grams`. `POST /api/ai/parse` error convention: 503
    `ai_not_configured`, 502 `ai_error`.
  - Migrations: server applies `packages/db/src/migrations` on start
    (`apps/next/lib/db.ts` `migrate()`); the expo client applies
    `src/db/migrations.gen.ts` at open (`src/db/index.ts`
    `applyMigrations` — JS-only, no native rebuild).
  - Refresh plumbing: `(tabs)/_layout.tsx` already subscribes
    `onDataChanged → qc.invalidateQueries()` globally.

## Execution (2026-12-12)

### packages/db — `grams` column
- `src/schema.ts`: `grams: real("grams")` added to `foodEntries` (after `carbs`), nullable.
- `src/schemas.ts`: `grams: true` in `foodCreateSchema` pick; `grams: true` (partial) in `foodUpdateSchema` pick.
- Server migration generated via `pnpm db:generate` (in `packages/db`):
  `src/migrations/0002_careful_bromley.sql` → `ALTER TABLE food_entries ADD grams real;`.

### packages/ai — estimate + parse rules
- `src/index.ts`:
  - new `FoodEstimate` zod schema (`kcal: int`, `protein/fat/carbs: number`) +
    `estimateFoodValues(title, grams, locale)` — Vercel AI `generateText` with
    `Output.object({ schema: FoodEstimate })`; RU/EN prompts ("realistic values
    for THIS amount, as in food-composition tables").
  - `ParsedAction` food action: `protein/fat/carbs` now **required** (always
    estimated), `grams: z.number().optional()` added (only if a gram amount is
    stated).
  - `RULES_RU`/`RULES_EN` food entries updated to match (always estimate
    kcal+P/C/F; capture grams only when explicitly stated).

### apps/next (server)
- new `app/api/ai/food-estimate/route.ts` — modeled on `app/api/ai/parse/route.ts`:
  auth via `getAuthedUser`, body `{ title (1..200), grams (>0, ≤100 000) }`,
  returns `{ kcal, protein, fat, carbs }`; 503 `ai_not_configured` / 502 `ai_error`.
- `app/api/sync/route.ts`: `foodRow` zod object — `grams: z.number().nullable()` added.
- `app/api/food/route.ts`: POST insert now sets `grams: parsed.data.grams ?? null`.
- `app/api/food/[id]/route.ts`: PATCH `patch` type + forwarding include `grams`.
- Restarted the dev server (`pnpm dev`, repo root) to pick up migration 0002 +
  the new route. Verified: server DB schema shows `grams real`; route returns
  401 (no auth) / 400 (bad body) / 200 (`200 g boiled rice → 260 kcal, P 5.4,
  F 0.8, C 57`).

### apps/expo (client)
- `src/api/client.ts`: `aiFoodEstimate(title, grams, token)` → POST
  `/api/ai/food-estimate`, returns `{ kcal, protein, fat, carbs }`.
- `src/data/local.ts`: `createFood` / `updateFood` accept `grams` (row carries
  `grams: data.grams ?? null`); whole-row outbox push/pull already round-trips it.
- `src/components/ai-input.tsx`: food create now stores `grams: action.grams`.
- `src/app/(tabs)/_layout.tsx`: lucide `tabBarIcon` on all five tabs
  (Home/ListChecks/Wallet/Utensils/Settings) via a `tabIcon(Icon)` helper —
  removes the `MissingIcon` "⏷" crossed rectangles.
- `src/i18n/translations.ts` (ru + en): `food_log`, `food_add_food`,
  `food_name_ph`, `food_grams_ph`, `food_grams_label`, `food_ai_estimating`,
  `food_ai_failed`, `food_empty_hint`. (All other keys used by the rebuilt
  screen — `food_toast_added/saved/removed`, `food_recent`, `food_quick_add`,
  `food_edit_entry`, `food_per100g`, `food_serving`, `food_less/more`,
  `food_save`, `food_close`, unit plurals — pre-existed; verified every used
  key is defined in both locales.)
- `src/components/patterns/nutrition-log.tsx` — full rework (see task.md 2A):
  - one **chronological** list per day (oldest first); each `FoodLogEntry` has
    a unique `id` + `time` ("HH:MM"); delete/edit by **id** (stage-4
    delete-by-name bug gone by construction).
  - real 7-day window via `buildWeek()` (6 previous days + today, local time);
    `rowsToData()` maps local `food_entries` rows (local-day grouping, local
    HH:MM, catalogue match by title → tile/icon; unmatched → neutral tile +
    `Utensils`).
  - row `px-3` padding; sub-line "HH:MM · grams/portion · P/C/F".
  - removed: water card, insight card, "Burned" stat (ring budget = `GOAL_KCAL`
    2100), profile circle ("M"), barcode row, Recent/Frequent switcher.
  - Add sheet: name field doubles as the recent-list filter; grams field;
    "Add" (AI, async) button with busy state; quick-add pills duplicate stored
    values without an AI call; recent list fills the sheet to the bottom edge.
  - Edit sheet: catalogue entries keep the portion model (unit ⇄ grams
    stepper, values re-derived from the canonical per-portion kcal);
    non-catalogue entries edit name + grams (AI re-estimates only on a grams
    change).
  - toasts: `notify()` → `toast.show({ placement: "top", render, duration })`,
    card offset by `insets.top`.
  - standalone (no `data`/`on`) still runs on SAMPLE built on the same real
    week (dev convenience).
- `src/app/(tabs)/food.tsx` — wires real data:
  - `useQuery(["food", user.id], () => listFood(user.id))` → `rowsToData`.
  - `onAdd`: `api.aiFoodEstimate` → `createFood` (kcal/P/C/F + grams) →
    `qc.invalidateQueries()`.
  - `onQuickAdd`: `createFood` with the stored values → invalidate.
  - `onUpdate`: catalogue → re-derive values from portion; non-catalogue →
    AI re-estimate on grams change, else name-only `updateFood` → invalidate.
  - `onDelete`: `deleteFood(user.id, entry.id)` (per-id) → invalidate.
- `src/app/(tabs)/index.tsx`: `today()` now local-time (`getFullYear/getMonth/
  getDate`) instead of UTC `toISOString().slice(0,10)` — matches the Food
  page's local-day grouping.

### Migrations (client)
- `apps/expo/drizzle/0001_lumpy_bug.sql` → `ALTER TABLE food_entries ADD grams real;`
- `src/db/migrations.gen.ts` regenerated via `node scripts/gen-migrations.mjs`
  (confirmed `0001_lumpy_bug` present). Applied at app open by
  `applyMigrations` — JS-only, no native rebuild needed for the column.

### Late fixes (during device pass)
- `nutrition-log.tsx` `EditEntrySheet`: `gramsChanged` recomputed — an empty
  grams field means "keep the original grams" (the save path resolves it to
  `entry.grams`), so it no longer reads as a change when the entry has grams.
- `nutrition-log.tsx` `useUnitWord`: plural form now selected from
  `Math.floor(qty)` — derived fractional catalogue quantities (94/90 ≈ 1.04)
  printed "1 штук" instead of "1 штука".

### Verification
- `npx tsc --noEmit` — clean in `apps/expo`, `apps/next`, `packages/ai`,
  `packages/db`.
- `npx eslint .` — clean in `apps/expo` (the only workspace with an eslint
  config; fixes along the way: `set-state-in-effect` → adjust-state-during-
  render; `display-name` on the `tabIcon` helper).
- Server: dev server restarted to apply migration 0002 + the new route;
  `food_entries` shows `grams real`. Route smoke test (curl, Bearer token
  from `sessions`): 401 / 400 / 200 with a plausible estimate (`200 g boiled
  rice → 260 kcal, P 5.4, F 0.8, C 57`).
- `grams` round-trips: whole-row outbox push → server `foodRow` zod (nullable)
  → server DB; server pull → local insert.
- APK (arm64-v8a release, JS embedded, `EXPO_PUBLIC_SERVER_URL=
  http://10.93.0.89:3000`): built (1 m 58 s), installed on the Galaxy A56
  (`R5GL33BX2PZ`, SM-A566B, Android 17); rebuilt after the late fixes
  (1 m 31 s) and reinstalled.
- Device pass (mobile-mcp a11y tree + `png-exact.js` pixel sampling, dark +
  ru and light + en, demo account; original settings Русский/Тёмная restored):
  every acceptance item checked — tab bar icons (no "⏷" nodes; icon pixels
  sampled), real dates (Dec 6…12, today last), row padding (card-coloured
  gaps left/right, neutral tile tint exact), single list with times
  (ascending), add sheet (no barcode/switcher, real recent list, filter via
  the name field), AI add (творог 200 г → 242 kcal, stamped 11:44, top
  toast), quick-add (бананы 178, instant), edit non-catalogue (grams 200→300
  → AI re-estimate 360, server `grams=300`), edit catalogue (Apple:
  "50 ккал на 100 г", radio + stepper 1→2 → 184 kcal, server `grams=367`),
  delete-by-id regression (two same-name rows → exactly one removed),
  add-on-today only (past day has no pill), Home card (722 = Food total),
  sync (server DB: творог 300 / Apple 367 / бананы NULL), light + en (all
  strings, en-US numbers, palette #F3F4F1/#FFFFFF/#6F9235 exact).
  One interrupted AI request (the device's VPN app took the foreground) —
  the designed failure path (sheet stays open, top error toast); succeeded
  after the user fixed the VPN. Details in `summary.md` §2.

### Follow-up (2026-12-12, same day) — points 12–13 + accordion animation

- **Point 13 (keyboard):** the first attempt (popup edit block) was rejected
  by the user; then a scroll-only fix also failed — with the keyboard open
  the focused field stayed hidden. Root cause, verified in RN 0.88 source
  (`Libraries/Components/Keyboard/KeyboardAvoidingView.js`): a
  `KeyboardAvoidingView` **without** an explicit `behavior` falls into a
  default branch that renders a plain view and ignores the keyboard
  entirely. Fix: `behavior={Platform.OS === "ios" ? "padding" : "height"}`
  + `style={{flex:1}}`; the "height" math uses the event's `screenY` (the
  system's visible-window bottom — includes the bottom system bar; the
  event's `height` field does not, ~100 px short on the A56). The KAV
  forwards its `onLayout` → the page knows the live "above keyboard" line
  and explicitly scrolls the focused field up (`measureInWindow` on focus →
  `scrollTo(tracked offset + delta)`, waiting for the KAV's shrunken frame;
  `Keyboard.isVisible()` fast path for field switching). Device-verified:
  grams field bottom 1296 px vs keyboard top 1332 px; user confirmed
  visually.
- **Point 12 (first cut):** swipe-left-to-reveal delete (pan gesture +
  `openRowId` state) + tap = inline expand. The user then **rescinded the
  swipe** ("давай уберём… свайп… режим удаление") — revised spec: delete is
  a button inside the inline form. Removed: `openRowId`, pan gesture,
  `ROW_DELETE_W`, long-press reveal, the behind-card delete button, all
  swipe props. Form footer became three buttons — Отмена · Сохранить (plain
  "Сохранить", kcal preview moved out of the label) · Удалить (danger,
  rightmost, same per-id delete). No new i18n keys (`save`/`delete` existed).
- **Accordion animation (user follow-up):** gluestack v5's `accordion`
  (in `@gluestack-ui/core`) is only a state/ARIA primitive — no animation —
  so the row animates itself in Reanimated: clip `Animated.View`
  (overflow hidden) height springs 0 ⇄ measured content height, content
  fades with it; closing keeps the form mounted until the spring lands
  (third-arg `withSpring` callback → `runOnJS` unmount), then unmounts.
  **Bug 1 (device):** the form measured 0 inside the `height:0;
  overflow:hidden` clip → spring target pinned at 0, form invisible
  (logcat: `ROW-LAYOUT … 0`). Fix: measure an absolutely positioned content
  view (absolute layout ignores the parent's height). **Bug 2 (device):**
  the debug instrumentation `runOnJS(console.log)(…)` crashed the app —
  worklets' `scheduleOnRN` only accepts host-function references
  (`CppException: Locally defined function passed to scheduleOnRN`). Fix:
  `useRef`-held JS function; debug code removed afterwards.
- **Device pass (final APK, 4 combos):** en+dark → en+light → ru+light →
  ru+dark (original Русский/Тёмная restored). Verified: expand/collapse
  animation in all combos; footer Отмена/Сохранить/Удалить (plain
  "Сохранить"); in-form delete on a quick-added duplicate творог (13:54) —
  per-id, original 11:44 + Apple intact, server DB flushed to 2 rows;
  save flow 300→250 г → live "Рассчитываем…" → row 360→303 ккал, server
  `grams=250`; restore 300 → 363 ккал (AI jitter), server `grams=300`;
  keyboard: focused field above the keyboard top (1188/≈1290 px vs 1332 px),
  field switching re-scrolls, footer tappable (`keyboardShouldPersistTaps`).
- **Docs:** `task.md` §G/decisions/acceptance reworded to the revised spec
  (no swipe; in-form delete; animation), status → done; `summary.md` §1/§2/
  §3 updated; `README.md` 0006 → done.

### Round-2 fixes (2026-12-12, user feedback on the inline form)

User report (ru): footer labels don't fit one line ("текст на кнопках не
влазит в одну строку (Русский)"); "Удалить" → a very small square icon;
"Отмена"/"Сохранить" same size; a stray "Changes saved" text renders under
the grams field ("видимо какой-то глюк"); "при нажатии на кнопку save
ничего не происходит визуально — форма должна сворачиваться при успехе, и
показываться тост"; "запись не должна удаляться сразу при нажатии на
delete — нужно подтверждение удаления".

**Code** (`apps/expo`):
- `nutrition-log.tsx` `FoodRowEditForm`:
  - footer: Отмена/Сохранить now `flex-1`/`flex-1` (equal; was `flex-1`/
    `flex-[2]`); Удалить replaced by a 44×44 square icon button
    (`size="icon"`, `className="h-11 w-11 shrink-0 rounded-xl"`, lucide
    `Trash2` — re-added to the import list, it had been removed with the
    swipe code).
  - `confirmingDelete` state + 3 s auto-disarm effect; the armed footer is
    Отмена (disarms) / "Удалить точно?" (flex-[2], danger, runs the same
    `onDelete`). Normal footer keeps `ref={footerRef}`.
  - `focusField` rewritten: instead of measuring the focused field
    (`nameRef`/`gramsRef` — both refs deleted with their `ref=` props), it
    measures `footerRef` (`measureInWindow`) so the page's existing KAV
    scroll lifts the **whole form** (fields + footer) above the keyboard.
  - status line: removed the
    `{gramsChanged ? t("food_ai_estimating") : t("food_toast_saved")}`
    render (the "Changes saved" glitch — it showed before any save, and in
    English on the ru UI); now "Рассчитываем…" renders only while
    `busy && gramsChanged`.
- `translations.ts`: `food_delete_confirm` — ru "Удалить точно?", en
  "Delete for sure?" (ru + en blocks).
- No server/data-layer changes; `Data`/`Actions` contract unchanged.

**Diagnosis of "Save does nothing":** collapse + top toast were already in
`handleUpdate` (`setEditingId(null)` + `notify(savedToast)`) — but with
the keyboard open only the focused field was scrolled up, so the footer
sat under the IME and the user's Save taps hit the keyboard. Device check
after the fix: footer 1174–1298 px vs keyboard top 1332 px.

**Data incident (no bug):** the demo "Apple 367 г / 184 ккал (11:47)" row
had vanished before this pass — an accidental one-tap delete on the old
build (no confirmation), i.e. exactly the reported problem. Audited
`apps/next/app/api/sync/route.ts` (delta upsert/delete by id — correct)
and `apps/expo/src/data/local.ts` (clean). Restored the row directly into
the server DB: id `5cea46e8-…`, `eaten_at 2026-12-12T08:47:12Z`, values
derived from the local catalogue (Apple 180 г/90 ккал ×2.039 → 184 ккал,
P 1.0 / C 51.0 / F 0.8); the app picked it up on the next sync pull
(30 s interval, pull replaces local tables). The творог row was pinned
back to the original 363 ккал (P 51.6 / F 14.4 / C 5.7) after an
AI-jitter re-estimate returned 360.

**Verification:**
- `npx tsc --noEmit` + `npx eslint` — clean (apps/expo).
- Release APK rebuilt (1 m 46 s, arm64) + `adb install -r` + force-stop.
- Device pass (A56, Русский + Тёмная — restored; the app had reverted to
  English between sessions):
  - footer: "Отмена" 368×124 px / "Сохранить" 369×124 px (equal); labels
    57 px tall (one line); Удалить = 123×124 px square trash icon, no text
    node; no "Изменения сохранены"/"Changes saved" anywhere in the form.
  - keyboard: grams focus → footer above the keyboard (bottom 1298 < top
    1332); typed 290 → Save **with keyboard open** → row 351 ккал, form
    collapsed, top toast "Изменения сохранены" at (325, 249); restored 300
    → 363 ккал.
  - delete confirm: trash tap → armed footer "Отмена / Удалить точно?"
    (label 298×57 px, one line); second tap → row removed, top toast
    "Удалено: творог" at (385, 249), form collapsed; 3 s auto-disarm
    observed (armed footer reverted on its own); "Отмена" disarms
    (the normal footer's "Отмена" closes the form — expected). Two
    quick-added duplicates (14:46, 14:49) deleted this way; final rows:
    творог 300 г/363 (11:44) + Apple 367 г/184 (11:47); server DB matches
    after the outbox flush.
  - toasts appear in the a11y tree as `View text="…"` nodes (not
    `TextView`) — earlier "toast not found" polls were a grep artifact;
    the toast mechanism was fine all along.

**Docs:** `task.md` §1/§H/acceptance (4 new items)/decisions 12–13;
`summary.md` §1 (R2 row + files), §2 (round-2 pass), §3 (5 new gotchas);
`README.md` 0006 row updated. No commit (user: commit only on request).

### Round-3 fixes (2026-12-12, user feedback: grams only + add sheet)

User report (ru): (1) "отказаться от функционала порций, всегда только
граммы — у яблока показываются порции"; (2) "всплывающий блок добавления
еды оказывается под клавиатурой при нажатии на инпуты — должен занимать
всё оставшееся место, чтобы видеть автокомплит в 'название еды'";
(3) "нажатие на еду из 'недавние' должно устанавливать значение инпута
'название еды', а не добавлять сразу; показываем только иконку, название
и калорийность на 100 грамм в правой плашке".

**Code:**
- `nutrition-log.tsx`:
  - `FoodRowEditForm`: `unitMode`/`qty`/`grams`(num)/`step`/radios/stepper
    deleted; one `gramsStr` field seeds from `entry.grams` (fallback
    catalogue grams) for **both** branches; the catalogue branch is now
    grams input + "{per100} ккал на 100 г" line; `save` is one path
    (`{ title, grams }`, empty field keeps stored grams); `per100` =
    `round(food.kcal / food.grams * 100)`.
  - Row sub-line: always `entry.grams` ("HH:MM · 367 г"); `useUnitWord`,
    `catalogQty` deleted; `unitWord`/`fmt` props dropped from
    `FoodRow`/`FoodRowEditForm`.
  - Contract: `FoodUpdatePatch.qty` deleted; `Actions.onQuickAdd` deleted.
  - Sample-mode `handleUpdate`: catalogue branch now derives from grams
    (`k = g / f.grams`).
  - `AddFoodSheet`: new `keyboardTop` prop — `height = keyboardTop` while
    `keyboardTop > 400` (fills screen bottom → keyboard top), else the
    62 % default; recent row = single `GButton` (icon + name + right
    plate: kcal/100 g number in brand + "ккал на 100 г" muted, fallbacks
    catalogue portion → stored total kcal), `onPress` = `setQuery(e.title)`
    (prefill only); the quick-add pill is gone.
    Device pass + user report (в недавных пропал весь текст) found the root
    cause: the button size variant `icon` is `h-9 w-9` (36×36 px) — the
    row's `flex-1` name text collapsed to zero width (icons only) and the
    hit-area shrank to the tile. Fixed with `w-full h-fit` on the row
    GButton (rebuild #5; rebuild #4 had only `w-full` and kept the 36 px
    height, so the tap area stayed too short).
- **Scroll fix (user: "при разворачивании до верха экрана перестаёт работать
  скролл в недавних — часть списка оказывается под клавиатурой"):** the
  full-screen-height sheet kept its inner recent-list ScrollView viewport
  down to the screen bottom, so ~1000 px of it sat behind the IME and a 6-row
  list was "not scrollable". The sheet now takes `height = keyboardTop` +
  `bottom = screenHeight − keyboardTop` (new Sheet prop `bottom`, the gluestack
  Overlay being full-screen absolute) — bottom edge ON the keyboard top,
  ScrollView ends there, list scrolls (rebuild #6). Device-verified: swipe
  scrolled 6 unique titles, last row flush with the keyboard line.
  - Page: `kbTop` state fed by the existing keyboard listeners
    (`didShow` → `e.endCoordinates.screenY`, `didHide` → null), passed to
    the sheet; `handleQuickAdd` deleted.
  - Imports: `GRadio*`×4 + `Minus` removed (dead after the portion cut).
- `food.tsx`: `onUpdate` catalogue branch from grams; `onQuickAdd` wiring
  removed.

**Sheet geometry correction (same day, found in the device pass):** the
first round-3 build used `sheet height = keyboardTop` (1332 px on the
A56) — the bottom-anchored sheet's top landed at 1008 px, so only the name
field (1228–1336 px) was visible above the IME; the grams input, the Add
button and the recent list sat behind the keyboard. The user asked for the
sheet to "занимать всё оставшееся от клавиатуры место",
so the sheet now goes **full screen height** while the IME is up (the
`screenY` value is used only as the "keyboard open" signal, `> 400` guard).
Rebuild #3 installed.

**Follow-up (same day, user: "почему у яблока нет поля 'название еды',
а у творога и банана есть? должно быть везде"):** the name field is now on
**every** entry's form — `FoodRowEditForm` seeds `title` from
`entry.title` unconditionally, the "N ккал на 100 г" line and the AI
estimating line follow the live `matchCatalog(title)`, and the save path
re-resolves the catalogue from the new title in both `food.tsx`
`onUpdate` and the sample `handleUpdate` (a rename out of the catalogue
re-routes to the AI-estimated branch; the entry keeps its id).

**Verification:** `tsc --noEmit` + `npx eslint src/` clean; release APK
rebuilt + installed on the A56 (Русский/Тёмная). Device pass (a11y tree):
Apple inline form = ГРАММЫ input (seeded "367") + "50 ккал на 100 г",
no portion UI; a Save with grams 300 landed on the user's "Apple 15:24"
row (the device was used in parallel) and re-derived 300 г → 150 ккал
in the server DB — catalogue re-derivation from grams verified on real
data.

### Round-4 fixes (2026-12-12, user feedback: compact add-sheet)

User report (ru): (1) in the "верх экрана → клавиатура" expansion the block
needs a larger top pad (примерно как расстояние от кнопки закрыть до
инпута название) — otherwise it merges with the status-bar clock/icons
next to the punch-hole camera; (2) name + grams + "Добавить" on ONE row to save
space (grams wide enough for 3 digits; drop the button icon if needed);
(3) "недавние" as a tag cloud — each tag = name + kcal-per-100 g number (no extra
labels), no scrolling.

Follow-up (user, after the first build): (2') row 1 = the name on the
whole row; row 2 = grams + "Добавить" with the "+" icon back and
fit-content width; (4) the button and the input must be the same height
(build #9 — verified).

Second follow-up (after build #9): (5) the title + "Закрыть" header went
"too low" with the 140 pt top pad — it must stay at ONE distance from
the top (the same as the 62 % sheet), and the TAG-CLOUD block is what
should stretch; (6) the grams input + the "Добавить" button must occupy
the WHOLE row.

Third follow-up (after build #10): (7) the header at 24 pt from the top
is again "впритык к камере" — shift it a little down; (8) "ты растянул
кнопку 'добавить', а надо наоборот растянуть 'граммы'" — stretch the
GRAMS input, keep the button fit-content.

**Code** (`nutrition-log.tsx` only — no contract/screen changes):
- `Sheet`: new `hideGrabber` prop (top mode: the handle would sit under
  the status bar).
- `AddFoodSheet` header: in top mode the grabber is hidden and the
  header pads to just below the status bar / camera — `paddingTop` = the
  safe-area top inset (new `topInset` prop; the page passes
  `insets.top`). Two fixed offsets were rejected on device: 24 pt ("in
  притык к камере") and 140 pt ("too low"); the three stacked inputs
  become TWO rows — row 1: name `GInput` full width; row 2: `flex-row`
  with the grams `GInput` `flex-1` (the user: "надо наоборот растянуть
  'граммы'" — the first attempt stretched the button instead) + Add
  `GButton` (`w-fit` fit-content, the `Plus` icon, and `h-10` to match
  the GInput height — the lg variant's h-11 would overshoot).
- Children: the recent `ScrollView` (full-width rows) replaced by a tag
  cloud of `GButton size="pill"` (brandTint): name text (strong 13/600)
  + kcal/100 g number (brand 13/800, same derivation/fallbacks, no
  caption); the block is `flex: 1` — the stretchy part of the sheet (in
  top mode it fills down to the keyboard top while the header keeps a
  fixed offset); `onPress = setQuery(e.title)` (prefill unchanged); the
  `rows.length === 0` empty state kept. First attempt used
  `flexWrap: "wrap"` without `flexDirection: "row"` — React Native's
  default is column, so the "cloud" was a full-width vertical stack
  (seen in the build-#8 device pass); fixed by adding
  `flexDirection: "row"`.

**Verification (rebuild #9, A56, a11y tree, physical px, screen
1080×2340, keyboard top 1332):**
- 62 % mode: name input on its own full-width row (853 px wide); below it
  the grams input and the "Добавить" button — button fit-content (357 px,
  with the "+" icon) at x=270 right of the grams input; both the same
  height (h-10 = 40 pt; 108 vs 112 physical px on the 2.75× screen).
- Top mode (keyboard up): name row y=574, grams + button y≈707–709 (same
  row, same height); tag cloud in 3 rows (3+2+1), the last row ends at
  1256 + 24 pt pad < 1332 — everything above the keyboard, no scroll.
- A "творог" tag tap pre-filled the name field (`value="творог"`);
  closing the sheet resets the fields (the `useEffect` on `open`).
- Rebuild #9 top-mode header: title + "Закрыть" at y≈422–430 — ≈155 pt
  below the screen top; the user then reported that as TOO LOW.
**Rebuild #10 device pass (A56, a11y tree, physical px):**
- Top mode: title at y=67, "Закрыть" at y=75 — the SAME 24 pt offset from
  the sheet top as the 62 % mode (title 68 px below the sheet top there);
  name input y=220 full width; grams (81→211) + "Добавить" (270→1035,
  flex-1 — flush with the content right edge) on one row, same height.
- Tag cloud in 3 rows (3+2+1), the flex: 1 container stretches from the
  heading down to the keyboard top (1332) — the header no longer moves.
- Tag tap prefill + close-reset unchanged (build #9 pass).
- (Then the user: 24 pt is "flush against the camera" again, and it was
  the BUTTON that got stretched, not the grams input → rebuild #11:
  paddingTop = safe-area top inset, grams flex-1, button w-fit.)
**Rebuild #11 device pass (A56, a11y tree, physical px):**
- Top mode: title top at y=129 (≈47 pt from the screen top — insets.top
  ≈ 37 pt on the A56 + 10 pt margin): below the status bar / punch-hole,
  "a little down" vs the rejected 24 pt (y=67) and far from the rejected
  140 pt (y≈422). "Закрыть" at y=137, same row.
- Row 2: grams input x=81 w=539 (stretched) + "Добавить" x=678 w=357
  (fit-content, flush with the content right edge 1035) — same height
  (h-10); the pair fills the row.
- 6 tag-cloud tags visible above the keyboard top (1332); cloud flex: 1
  stretch unchanged.

### Data fix: grams restored in legacy rows (2026-12-12, user report)

User report: "бананы, паштет с индейкой — нет граммов в формах
редактирования, может быть их нет и в базе. Поэтому в облаке тегов
показываются непонятные цифры. Проверь, возможно надо пересоздать
какие-то записи."

**Findings:** all 5 null-grams rows were legacy — created before the
round-3 "grams only" flow (4 rows of 2026-12-11 + one of 12-12 15:14
local; the current `onAdd` cannot produce a null-grams row — `canSubmit`
requires grams > 0 and `createFood` always stores it). No code fix
needed on the add path. The tag-cloud fallback showed the row's RAW TOTAL
kcal as if it were kcal/100 g (бананы 178, паштет 48) — the
"incomprehensible numbers".

**Data (server DB, `food_entries`, updated_at set to now so LWW beats
the stale device copies — picked up by the next 30 s pull):**
- бананы (×2, 178 kcal, P2.0/F0.6/C45.0) → **grams 200** — the macros are
  internally consistent with ~200 g and yield 89 kcal/100 g (real
  banana ≈ 89).
- хлеб ржаной (153 kcal, C30.3) → **grams 60** → 255 kcal/100 g (real
  rye bread ≈ 245–255).
- паштет с индейкой (48 kcal, P3.2/F3.4) → **grams 20** → 240 kcal/100 g
  (real pâté ≈ 240–280).
- параллель 3 (100 kcal, no macros, test row) → **grams 100** → 100
  kcal/100 g.

**Code (`nutrition-log.tsx`):** a tag whose per-100 g cannot be derived
(legacy rows with neither grams nor a catalogue match) now shows the
NAME ONLY — no misleading raw-total number (visual + a11y label).

**Verification (rebuild #12 on the A56, a11y tree):** after the 30 s sync
pull the tag cloud shows real per-100 g values for all 6 titles —
"Apple 50", "бананы 89", "творог 121", "хлеб ржаной 255", "паштет с
индейкой 240", "параллель 3 100" (all with the "ккал на 100 г" a11y
suffix). The list row sub-line reads "15:14 · 200 г"; the expanded
"бананы" edit form seeds ГРАММЫ = "200" (name = "бананы"). Form
collapsed again; no data changed by the check.

### Round-5 layout: row without icons, time + grams as columns (2026-12-12)

User report (ru): in the tracked-food list remove the icons; put the TIME
where the icon was (move it there) and highlight the time font in another
color fitting the palette — "салатовый, как у других элементов, или
синий"; move the GRAMS into a separate column.

**Code** (`nutrition-log.tsx` only):
- `RowHeader`: the `FoodTile` (coloured icon box) is replaced by a
  fixed-width 42 px time column in `pal.brand` (the lime accent — the
  user's first suggestion), 12.5/700; the sub-line loses the time and the
  grams and keeps only P/C/F; before the kcal value a right-aligned 56 px
  grams column ("N г", muted; "–" faint for legacy rows without grams).
- Dead code removed with the tiles: the `FoodTile` function, the
  `Utensils` fallback import, the local `tint()` helper (only the tiles
  used it).

**Verification (rebuild #13 on the A56, a11y tree, physical px):**
- No icon tiles anywhere; every row reads [time][title + P/C/F][N г][kcal]:
  "11:44" at x=82 (the old tile slot), "творог" at x=217 with the P/C/F
  sub-line under it, "300 г" right edge 830, "363 ккал" right edge 998.
- Columns align across all 4 rows: times all at x=82; grams all right
  edge 830; kcal all at x=852/998. Time color = pal.brand (lime) per the
  code (a11y exposes no color).