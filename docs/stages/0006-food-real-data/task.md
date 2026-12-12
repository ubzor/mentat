# Stage 0006: Food page — single time-stamped list, real dates, real data (mobile)

**Status:** done
**Started:** 2026-12-12

## 1. Goal

Rework the mobile **Food** tab from the sample-data Nutrition log pattern into a
working feature on **real data** (`food_entries`): one chronological list of
logged food items per day (no more breakfast/lunch/dinner/snacks sections) with
the logged time (HH:MM), a real 7-day week strip ending today, manual adding
by **name + grams only** (the server AI estimates kcal + protein/fat/carbs),
and top-placed toasts. The water tracker, insight card, "Burned" stat and the
profile circle are removed. The bottom tab bar gets real icons (SDK 58 renders
a `MissingIcon` placeholder glyph — a crossed box — for tabs without
`tabBarIcon`). Follow-up (points 12–13): tapping a row expands it **in place
for inline editing** (header + form + Cancel / Save / Delete — no popup
block); deletion lives in the form's footer (the swipe-to-reveal that
originally shipped was replaced at the user's request); because the form
lives in the scrolling list, a focused field stays visible above the
keyboard. A round-2 feedback pass (§H) tightened the inline form:
one-line footer labels, a square icon-only Delete with a confirmation
step, the stray hardcoded "Changes saved" status line removed in favour
of the top toast, and — the root cause of "Save does nothing" — the whole
form (not just the focused field) scrolled above the keyboard. A round-3
pass (§I) makes **grams the only quantity** (portions gone: the inline
form is a single grams field for every entry, row sub-lines always show
grams), makes the add sheet **fill the space left above the keyboard**
while an input is focused, and turns the "recent" list rows into
**name-field prefills** (icon + name + kcal-per-100 g plate, no instant
add).

## 2. Scope

- In:

  **A. Pattern rework** (`apps/expo/src/components/patterns/nutrition-log.tsx`):
  - **Row padding** (user point 1): food rows get 12 px horizontal padding —
    the tinted tile is no longer flush with the left edge, the kcal value no
    longer flush with the right.
  - **Delete-by-identity** (user point 2): the stage-4 bug where deleting a
    food from one section removed the first same-named entry in an earlier
    section (`deleteEntry(foodId)` scanned meals in order) is fixed by
    deleting via the entry's unique DB `id`. In the single list each row has
    a unique id, so same-name duplicates can no longer collide.
  - **Single list** (user point 3): `DayData.meals: Record<MealId, DayEntry[]>`
    becomes `DayData.entries: FoodLogEntry[]` — each entry: unique `id`,
    `title`, `kcal`, `p/c/f`, `grams` (nullable), `time` ("HH:MM" 24 h, the
    moment it was logged). One section instead of four: header ("Еда"/"Food" +
    day total kcal + "Add" pill), rows sorted by time **ascending**
    (user decision: chronological, oldest on top), row sub-line
    "14:30 · 200 г · P 25 C 0 F 18" (unit word for catalogue foods, grams
    otherwise; entries without grams show no grams part). Same food may appear
    multiple times. "Add" is only available on **today** (user decision) —
    past days are view + edit/delete.
  - **Real dates** (user point 4): the 7-day window is generated from
    `new Date()` — last tab = today, the six before = previous six days; the
    header date line shows the real date. The profile circle with the "M"
    fallback letter (user: "букву М справа убираем") is removed entirely.
  - **No water, no insight** (user point 6): the Water card (8 glasses) and
    the "Ripe insight"/"Свежая подсказка" card are removed, with all related
    state (water litres, glasses, insight variants, yoghurt CTA).
  - **No "Burned"** (user point 7): the summary card shows Goal + Eaten +
    macro bars only; the ring's budget = `GOAL_KCAL` (2,100 constant — no user
    profile in the DB yet), remaining = goal − eaten.
  - **Manual add = name + grams** (user point 8): the add sheet gets a
    "food name" + "grams" form. The name field doubles as the list filter.
    Submit calls the new server AI endpoint; the AI returns kcal +
    protein/fat/carbs; the entry is created with `eatenAt` = now (time
    stamped in the list). No kcal/P/C/F inputs anywhere in the app's food
    forms. Quick-add rows (from the "recent" list) duplicate the stored
    values (+grams) of the last logged entry — no AI call.
  - **Inline edit** (final form; the popup edit block was rejected — see
    §G): tapping a row expands it in place. Catalogue entry — serving radio
    (unit ⇄ grams) + stepper, values from the catalogue, no meal picker
    (gone), name not editable (renaming would break catalogue matching);
    non-catalogue entry — name + grams inputs; on save: if grams changed → AI
    re-estimates values, if only the name changed → name update only. No
    P/C/F inputs.
  - **Toasts at the top** (user point 9): gluestack v5 toasts support
    `placement: "top"` (default is bottom) — the screen's `notify()` passes
    `placement: "top"`; safe-area offset from the status bar verified on
    device.
  - **Add-sheet cleanup** (user point 11): the "Scan a barcode" button is
    removed entirely (with its "coming soon" stub and the `onScan` action);
    the Recent/Frequent tab switcher is removed — the **Recent** list stays
    (most recently logged across the 7-day window, deduped); the list area
    fills the sheet to the bottom edge (no empty area below the list).
  - **`Data`/`Actions` contract**: the pattern stays a pure view — `data:
    { days, todayIndex }`, actions `onAdd` (name+grams → async AI),
    `onQuickAdd`, `onUpdate` (async where AI re-estimates), `onDelete`. The
    screen (route) owns data access; `SAMPLE` stays for standalone dev.

  **B. Data layer (mobile)**:
  - `apps/expo/src/app/(tabs)/food.tsx` wires the pattern: `useQuery` on
    `listFood(user.id)` (react-query, Home/tasks convention), mapped into
    `Data` (grouped by **local-timezone day** across the 7-day window, time
    from `eatenAt`, tile colour/icon from the local catalogue by title match
    with a neutral fallback tile for unknown titles); actions call
    `createFood/updateFood/deleteFood` from `@/data/local` (local DB +
    outbox → existing sync engine) and `qc.invalidateQueries()`. Refresh on
    sync pull is already covered by the global `onDataChanged →
    invalidateQueries()` in `(tabs)/_layout.tsx`.
  - `apps/expo/src/data/local.ts`: `createFood`/`updateFood` accept/pass the
    new nullable `grams`.
  - **DB migration (client)**: `drizzle-kit generate` in `apps/expo` for the
    new column (applied at app start from `migrations.gen.ts` — JS-only).
  - `apps/expo/src/api/client.ts`: `aiFoodEstimate(title, grams, token)`.
  - **Home tab one-liner**: `today()` in `(tabs)/index.tsx` uses
    `toISOString().slice(0, 10)` (UTC) — wrong "today" on UTC+3 devices
    before 03:00; switch to a local-time date so the Home kcal card matches
    the Food page's local-day grouping.

  **C. Tab bar icons** (user point 10): root cause — expo-router 58's bundled
  bottom tab bar renders `MissingIcon` (a "⏷" Text glyph, `expo-router/build
  /react-navigation/elements/MissingIcon.js`, wired in `BottomTabBar.js` via
  `options.tabBarIcon ?? <MissingIcon/>`) for screens without `tabBarIcon`;
  the device font has no such glyph → a crossed rectangle per tab. Fix: add
  lucide `tabBarIcon`s to all five tabs in `apps/expo/src/app/(tabs)/
  _layout.tsx` (Home / ListChecks / Wallet / Utensils / Settings), colours
  from the `({ color, size })` props.

  **D. Server + AI + shared schema** (enabled by user point 8):
  - `packages/db/src/schema.ts`: `foodEntries.grams: real("grams")`
    (nullable). `packages/db/src/schemas.ts`: `grams` picked into
    `foodCreateSchema`/`foodUpdateSchema`. `pnpm db:generate` in
    `packages/db` (server migration, auto-applied by `migrate()` on server
    start).
  - `apps/next/app/api/ai/food-estimate/route.ts` (new): `POST {title,
    grams}` → auth → `estimateFoodValues` → `{kcal, protein, fat, carbs}`;
    503 `ai_not_configured` / 502 `ai_error` per the existing ai-parse
    convention.
  - `packages/ai/src/index.ts`: `estimateFoodValues(title, grams, locale)` —
    structured output (zod + `Output.object`), prompt: estimate kcal +
    protein/fat/carbs (g) for the given food amount, realistic numbers.
  - **Chat/voice flow enhancement** (user point 8: "в чатике они сразу
    обсчитываются"): the parse rules' `food` action changes from
    "protein/fat/carbs only if mentioned" to **always** estimated by the
    model, and `grams` is captured when mentioned in the phrase
    (optional field added to the food action schema). The Home preview UI
    is otherwise unchanged.
  - `apps/next/app/api/sync/route.ts`: `foodRow` zod gets
    `grams: z.number().nullable()`. `apps/next/app/api/food/route.ts`:
    POST passes `grams` through.
  - Web client: untouched (the new column is nullable / backward compatible).

  **E. i18n** (`apps/expo/src/i18n/translations.ts`, ru + en): "Еда"/"Food"
  section title, "Add food" sheet header, name/grams field labels, "Add"
  (AI) button + busy state, AI error strings (reuse where present), time
  formatting (24 h — no AM/PM key needed), "Nothing logged" empty state for
  the single list, toast texts ("Добавлено · 14:30"), edit-sheet copy
  ("Пересчитать" flow), tab a11y labels. Now-unused stage-4 keys (meals,
  water, insight, hints) are left in place (harmless data) — removal is
  optional cleanup, not required.

  **F. Docs**: this stage folder (task/log/summary), registered in the
  `docs/README.md` index as `in progress`.

  **G. Follow-up rework — row interactions + INLINE editing (user points
  12–13, requested after the first device pass; the popup edit block was
  rejected — "не нравятся всплывающие блоки")**
  - **Tap = inline edit** (point 12): the old inline expanded state
    ("Изменить" / "Удалить" buttons) and the bottom-sheet edit block are both
    gone. Tapping a row **expands it in place**: the header (tile + title +
    `time · portion` + macros + kcal) stays, and the edit form appears
    **below** it inside the same row, with the footer buttons **Отмена** /
    **Сохранить** / **Удалить**. Only one row is expanded at a time
    (`editingId` state). The form content is the same as the old sheet
    (catalogue — serving radio unit ⇄ grams + stepper; non-catalogue — name
    + grams; Save re-estimates via AI only when grams changed; the Save
    button is plain "Сохранить" — no kcal in the label). No popup: the row
    grows downward within the list.
    **Animated** (user follow-up: "плавное разворачивание-сворачивание"):
    the form sits in a clip `Animated.View` whose height springs
    0 ⇄ the measured content height (content fades with it) — accordion
    style, Reanimated only (no new dependency; gluestack's `accordion` is
    a bare state/ARIA primitive with no animation, so the animation is
    ours). While closing, the form stays mounted until the spring lands,
    then unmounts (input state resets; it mounts fresh on every expand).
    The measured view is absolutely positioned inside the clip — a plain
    child of a `height: 0; overflow: hidden` box is measured at 0, which
    would pin the animation target at 0 (found on device).
  - **Delete in the form footer** (point 12, revised): the
    swipe-left-to-reveal that originally shipped was **removed at the user's
    request** (they prefer the in-form button over the swipe mode). The
    expanded form's footer is now three buttons — Отмена (neutral) ·
    Сохранить (brand) · Удалить (danger, rightmost) — and Удалить calls the
    same per-id delete as before (server delete by unique id + top toast, row
    collapses). No gesture state on the row: the collapsed row is a plain
    press target that expands (the `openRowId` state, pan gesture,
    `ROW_DELETE_W` and long-press reveal are all gone), so a collapsed row
    can no longer be swiped.
  - **Keyboard (point 13):** Android 15+ (we target SDK 36) enforces
    edge-to-edge, so the window is **not** resized by the IME — the
    manifest's `adjustResize` is silently ignored (verified on the A56 /
    Android 17: with the keyboard open the viewport keeps its full height).
    The list therefore sits in a `KeyboardAvoidingView` with behavior
    `"height"` on Android (`"padding"` on iOS) — **explicitly**, because in
    RN 0.88 a missing `behavior` falls into a default branch that renders
    a plain view and ignores the keyboard entirely (verified in source).
    The KAV's "height" math uses the event's `screenY` — the system's own
    report of the visible-window bottom, which **includes** the bottom
    system bar (the event's `height` field does not) — so with
    `keyboardVerticalOffset = 0` the shrunken viewport's bottom edge lands
    exactly on the real keyboard top. The KAV forwards its `onLayout`, so
    its live frame is tracked in `kavLiveRef`: while the keyboard is open
    that height *is* the "above the keyboard" line, no re-derivation. On
    top of that a focused inline field reports its window position
    (`measureInWindow` on a ref) and the page scrolls it to that line
    itself (RN's built-in auto-scroll did not fire here): the scroll waits
    until the KAV's shrunken frame has actually committed (its `onLayout`
    reports the reduced height) — otherwise `scrollTo` clamps to the old,
    smaller max scroll — then `scrollTo(tracked offset + delta)`; the
    new-arch `ScrollViewInstance` has no `scrollBy`, so the offset is
    tracked in `onScroll`. Switching fields with the keyboard already open
    scrolls immediately. `keyboardShouldPersistTaps="handled"` keeps the
    inline Cancel/Save/Delete tappable while a field is focused. The KAV
    wraps the list only — the add sheet keeps its own unchanged keyboard
    behaviour (its inputs sit at the sheet top). RN 0.88 on Android emits
    only `keyboardDidShow`/`DidHide` (from the IME insets, `duration = 0`,
    no `willShow`) — the height is recorded on `didShow`.
  - Add sheet: untouched (it is the "Добавить" flow with the recent list —
    not the rejected edit block). No new i18n keys (reuses `cancel`), no new
    dependencies, no server/data-layer changes (`Data`/`Actions` contract
    unchanged). `EditEntrySheet` and `MacroStat` (sheet-only) removed; the
    row header is extracted to a shared `RowHeader` used by both the collapsed
    and expanded row.

   **H. Round-2 fixes (user feedback on the inline form footer)**
   - **One-line footer labels** (user: "текст на кнопках не влазит в одну
     строку (Русский)"): "Отмена" and "Сохранить" become equal-width
     (`flex-1` / `flex-1` — previously `flex-1` / `flex-[2]`), so the
     longer Russian labels fit one line; "Удалить" stops being a text
     button entirely.
   - **Icon-only Delete** (user: make "Удалить" a very small square icon):
     the danger button is a 44×44 DIP square (`size="icon"`, `h-11 w-11`)
     carrying the lucide `Trash2` icon — no label text that can wrap.
   - **Delete confirmation** (user: "запись не должна удаляться сразу при
     нажатии на delete — нужно подтверждение удаления"): a trash tap does
     **not** delete — it arms a `confirmingDelete` state and the footer
     re-skins to Отмена (disarms) / "Удалить точно?" (confirms; the second
     tap runs the same per-id delete + top toast). The armed state disarms
     itself after 3 s. Inline re-skin, not a popup (the established
     no-popup design). New i18n key `food_delete_confirm` (ru + en).
   - **Stray "Changes saved" removed** (user: "видимо какой-то глюк"): the
     status line under the grams field rendered
     `{gramsChanged ? "Рассчитываем…" : t("food_toast_saved")}` — i.e.
     "Changes saved" (English, on the Russian UI) was visible **before**
     any save. The line now renders "Рассчитываем…" only while a grams
     re-estimate is in flight (`busy && gramsChanged`); success is the
     existing top toast ("Изменения сохранены").
   - **Save "does nothing" — root cause + fix** (user: "при нажатии на
     кнопку save ничего не происходит визуально; форма должна сворачиваться
     при успехе, и показываться тост"): the collapse + top toast were
     already in the code (`setEditingId(null)` + `notify(savedToast)`), but
     with the keyboard open the footer sat **under** the IME — only the
     focused field was scrolled up, so the Save tap hit the keyboard.
     Fix: on field focus the form reports the **footer's** window position
     (`footerRef` + `measureInWindow`) instead of the field's, and the
     page's existing scroll logic lifts the whole form (fields + buttons)
     above the keyboard. Device-verified: footer bottom 1298 px vs
     keyboard top 1332 px; the field refs (`nameRef`/`gramsRef`) that only
     existed for the old measurement are gone.
   - No server/data-layer changes; the `Data`/`Actions` contract is
     unchanged.

   **I. Round 3 (user feedback: grams only + add-sheet behaviour)**
   - **Grams are the only quantity** (user: "нужно отказаться от
     функционала порций, всегда должны быть только граммы — увидел, что у
     яблока показываются порции"):
     - Inline edit form: the catalogue branch loses the serving radios
       (unit ⇄ grams) and the piece stepper — **both** entry types show a
       single ГРАММЫ input seeded from `entry.grams`; the "N ккал на 100 г"
       line (the re-derivation basis) is shown when the name matches the
       catalogue.
      - **The name field is on EVERY form** (round-3 follow-up, user:
        "почему у яблока нет поля 'название еды', а у творога и банана
        есть? должно быть везде"): the old design hid it for catalogue
        entries (renaming would break the catalogue match); now every entry
        edits its title. The catalogue match follows the **live** name:
        "50 ккал на 100 г" appears/disappears while typing, and the save
        re-routes — a name that still matches re-derives values from grams
        (canonical kcal model), a renamed entry leaves the catalogue and
        becomes an AI-estimated one (re-estimates on a grams change).
     - Row sub-line is always "HH:MM · N г" — the portion text
       ("1 штука" / "2 pcs") is gone (`useUnitWord` and `catalogQty`
       deleted, along with the radio/stepper imports).
     - One save path for every entry: `{ title, grams }` — catalogue
       values re-derive from the grams (`k = grams / food.grams`, the same
       canonical kcal model the add flow uses); non-catalogue AI
       re-estimate on a grams change is unchanged. `FoodUpdatePatch.qty`
       deleted from the contract.
   - **Add sheet above the keyboard** (user: "всплывающий блок добавления
     оказывается под клавиатурой при нажатии на инпуты — должен занимать
     всё оставшееся место, чтобы можно было видеть автокомплит в инпуте
     'название еды' (который мы чуть позже приделаем)"): the page records
     the keyboard-top window y (`keyboardDidShow` `endCoordinates.screenY`
     — the same system source the KAV uses) in `kbTop` state; while the
     sheet is open and the keyboard is up it spans **exactly** the space
     the keyboard left — `height = keyboardTop` and lifted off the screen
     bottom by the keyboard height (`bottom = screenHeight − keyboardTop`),
     so its bottom edge sits ON the keyboard top: title, both inputs, the
     Add button and the recent list (which now actually scrolls — see
     decision 16) all stay visible; with the keyboard closed it falls back
     to the default 62 %.
   - **Recent rows prefill, they don't add** (user: "нажатие на еду из
     списка 'недавние' должно не сразу добавлять еду, а устанавливать
     значение инпута 'название еды'; для элементов показываем только
     иконку, название и калорийность на 100 грамм в правой плашке"): a row
     tap sets the sheet's name field (`query`) to that food's title — the
     sheet stays open, **no entry is created** (the user still types grams
     and taps Add). The `onQuickAdd` action, its screen wiring and the
     right-hand "+" quick-add pill are removed. Row layout: icon + name
     (one line) + right plate with **kcal per 100 g** (number in brand,
     "ккал на 100 г" muted) — derived from the entry's stored kcal/grams,
     else the catalogue portion, else the stored total kcal (legacy rows
     without grams).

   **J. Round 4 (user feedback: add-sheet layout compacting)**
   - **Header at a fixed distance from the top, cloud stretches** (user
     round 4: the block "сливается с тем что выводится слева и справа от
     камеры", then after the 140 px pad: "заголовок с кнопкой закрыть
     уехал слишком низко — он должен быть всегда на одном расстоянии от
     верха, тянуться должен блок с облаком тегов", then after the 24 pt
     offset: "заголовок опять уехал впритык к камере — сдвинуть немного
     вниз"): in top mode the grabber is hidden (new `hideGrabber` Sheet
     prop) and the header pads itself to just below the status bar /
     camera cutout — `paddingTop` = the safe-area top inset (new
     `topInset` prop, the page passes `insets.top`); fixed offsets were
     rejected twice (24 pt — "flush against the camera", 140 pt — "too
     low"). All the extra top-mode height goes to the tag-cloud block: it
     is `flex: 1` and fills everything down to the sheet bottom (the
     keyboard top in top mode).
   - **Two-row inputs** (user: "название еды, граммы и кнопка 'добавить' —
     попробуем сделать в одну строку для экономии места", then revised:
     "в первой строке на всю строку название еды, во второй строке
     кол-во в граммах и кнопка Добавить, которой надо вернуть плюс
     иконку, и сделать шириной fit-content" + "кнопка и инпут должны
     быть одинаковыми по высоте"): the header's three stacked controls
     become TWO rows — row 1 = the name input, full width; row 2 = grams
     input (fixed `width: 72`, 3 digits, centred) + the Add button with
     the `+` icon and explicit `h-10` — the same height as the GInput
     (the lg size variant is h-11, so the height is pinned in the class);
     revised twice more so the two fill the whole row: first the button
     became `flex-1`, then the user clarified "надо наоборот растянуть
     'граммы'" — final: the GRAMS input is `flex-1` (stretches) and the
     Add button is fit-content (`w-fit`). Saves one row of vertical
     space in both sheet modes.
   - **Recent as a tag cloud** (user: "оформим в виде облака тегов — каждый
     тег это название и число калорий на сто грамм на
     100 (без дополнительных подписей), прокрутка не нужна"): the recent
     list (full-width rows, ScrollView) is replaced by a wrapping row of
     pill tags (`flexWrap`); each tag = name (strong) + kcal-per-100 g
     number (brand; the same derivation/fallbacks as before, no caption
     text); a tag tap PREFILLS the name field as before; no scrolling —
     tags wrap (the 40-tag catalogue fallback still fits the sheet).


   **K. Round 5 (user feedback: row layout — time + grams as columns)**
   - **No icons; time takes the icon's place, highlighted** (user: "в
     списке трекнутой еды убираем иконки, на место иконок ставим время —
     переносим его туда, выделим шрифт у времени каким-то другим цветом,
     подходящим под гамму — салатовый, как у других элементов, или синий"):
     the food tile (coloured icon box) is removed from every row; the
     TIME moves into the left slot — a fixed-width column (42 px) in the
     **brand lime** (`pal.brand`, the accent used by the Add button, tag
     numbers and the progress arc) at 12.5/700 — and is dropped from the
     sub-line.
   - **Grams in their own column** (user: "граммы выносим в отдельную
     колонку"): the sub-line keeps only the macros (P/C/F); the grams
     ("N г") move to a right-hand column before the kcal value —
     right-aligned, fixed width (56 px) so the kcal column stays aligned;
     legacy rows without grams show a faint "–". The dead `FoodTile`
     component, the `Utensils` fallback import and the local `tint()`
     helper are removed with the tiles.
- Out (explicitly NOT doing in this stage):
  - A food **catalogue table** in the DB — the add-sheet list and tile
    colours/icons stay the local catalogue; DB rows match it by title.
  - Time **editing** (a time picker) — the time is stamped at add time.
  - Barcode scanning, profile behaviour, water tracking — removed/stubbed as
    above, no replacement.
  - The Money / Tasks / Settings tabs, the web client UI, auth flows.
  - Changing the goal (2,100 kcal) — still a constant (no user profile).
  - Storing portions for catalogue-independent entries beyond `grams`.

## 3. Plan

1. Stage docs from `_template`, register in `docs/README.md`.
2. Shared schema + zod + `db:generate` (packages/db); client
   `drizzle-kit generate` (apps/expo).
3. AI: `estimateFoodValues` in packages/ai + parse-rules enhancement
   (always P/C/F, optional grams); server route `/api/ai/food-estimate`;
   sync + food route zod/fields.
4. Expo: api client method, local data helpers (grams), tab bar icons,
   i18n keys.
5. Pattern rework: model (entries with id + time, real week, no meals /
   water / insight / burned / profile) → single section (row padding, time
   sub-line, delete by id, add-on-today only) → add sheet (name+grams AI
   form, recent list, no barcode/tabs, full-height list) → inline edit (row expands in place; no
   meal picker; catalogue qty vs name+grams AI re-estimate) → toasts top.
6. Route wiring (`food.tsx`): query → `Data` mapping (local-day grouping,
   catalogue tile match, fallback tile), actions → local data + AI +
   invalidate; Home `today()` local-time fix.
7. Verification (see 4): `tsc --noEmit`, `npx eslint`, server restart
   (migrations + new route), JS-only release APK (arm64), device pass on
   the Galaxy A56 via mobile-mcp — both themes, ru + en: tab bar icons,
   top toasts, real dates, single list + times, add via AI (values
   plausible, time stamped, Home card updates), quick-add, edit both entry
   types, delete-by-id with duplicate names (regression), add-sheet
   layout, sync round-trip (grams in server DB).
8. `summary.md`, index status → `done`.

## 4. Acceptance criteria

- [x] Mobile Food tab renders on real `food_entries` data (empty state for a
      fresh account; entries created via the AI chat on Home appear in the
      right day with their time).
- [x] Row padding: tile inset from the left edge, kcal inset from the right.
- [x] Single chronological list (oldest first) with "HH:MM" times; the same
      food can appear twice; deleting one removes exactly that row (regression
      for the stage-4 cross-section delete bug).
- [x] Add sheet: no barcode row, no Recent/Frequent switcher (recent list
      only), no empty area below the list; "name + grams" submit estimates
      values via the server AI and creates the entry with the current time
      (offline/AI failure → error toast, sheet stays open); quick-add rows
      duplicate stored values without an AI call.
- [x] Edit: catalogue entry — unit ⇄ grams stepper, no meal picker;
      non-catalogue entry — name + grams; changed grams → AI re-estimate;
      no kcal/P/C/F inputs anywhere.
- [x] Week strip: six previous days + today (real calendar dates, today last);
      header date line real; no profile circle / "M" on the right.
- [x] Summary card: Goal + Eaten + 3 macro bars (no "Burned"); ring
      remaining = goal − eaten; over-budget state intact.
- [x] No water card, no insight card.
- [x] Toasts appear at the top of the screen.
- [x] Bottom tab bar: five real icons (no crossed rectangles), correct
      active/inactive colours in light and dark.
- [x] Chat/voice food actions carry AI-estimated kcal + P/C/F (+grams when
      mentioned).
- [x] `grams` column: present in the server DB after restart, in the local
      DB after app start, synced both ways; web client unaffected.
- [x] Home "today kcal" uses the local-time day (matches the Food page).
- [x] `tsc --noEmit` clean in apps/expo and apps/next; `npx eslint` 0
      problems in both.
- [x] JS-only release APK (arm64) installs on the Galaxy A56; device pass:
      every item above in light + dark, ru + en, confirmed by the user.
- [x] (12) Tapping a row expands it **in place** (inline editing: header +
      form + Отмена/Сохранить/Удалить) — no popup edit block, no inline
      "Изменить"/"Удалить" buttons anywhere, and **no swipe gesture on
      collapsed rows** (removed at the user's request); only one row
      expanded at a time.
- [x] (12) The expanded form's footer has three buttons — Отмена · Сохранить
      (plain "Сохранить", no kcal in the label) · Удалить (danger, rightmost);
      Удалить deletes exactly that row (per-id, top toast) and collapses it;
      Сохранить re-estimates via AI when grams changed.
- [x] (12) Expansion/collapse is **animated** (accordion-style, Reanimated —
      no new dependency): the form's clip height springs 0 ⇄ its measured
      content height with a content fade; while closing the form stays
      mounted until the spring lands, then unmounts (state resets). No
      jank on the page scroll, keyboard logic untouched.
- [x] (13) Inline editing lives in the page `ScrollView`: with the keyboard
      open, the focused field is scrolled above it (fields remain visible —
      the user confirms on the A56, a11y coordinates as the objective
      check); Cancel/Save/Delete stay tappable
      (`keyboardShouldPersistTaps="handled"`). Both catalogue and
      non-catalogue variants render in the expanded row.
- [x] (round 2) Footer labels fit one line in Russian: "Отмена" /
      "Сохранить" equal width (flex-1/flex-1 — 368×124 vs 369×124 px on the
      A56), "Удалить" a 44×44 square icon-only button (lucide `Trash2`,
      `Trash2` re-added to the import list) — no wrapping in ru or en.
- [x] (round 2) The stray inline "Changes saved" line under the grams field
      is gone; the status line renders "Рассчитываем…" only while a grams
      re-estimate is in flight (`busy && gramsChanged`).
- [x] (round 2) With the keyboard open the whole form — including the
      footer — sits above the keyboard (footer bottom 1298 px < keyboard
      top 1332 px); Save tapped **with the keyboard open** works end-to-end:
      AI re-estimate → row value updates → form collapses → top toast
      "Изменения сохранены".
- [x] (round 2) Delete requires confirmation: the trash tap arms the footer
      ("Отмена" / "Удалить точно?", one line, no popup), the second tap
      deletes (per-id, top toast "Удалено: …", form collapses); "Отмена"
      disarms immediately, the armed state disarms itself after 3 s.
- [x] (round 3) No portion UI anywhere: the inline form shows only the
      name + grams inputs — no unit/grams radios, no piece stepper; the
      row sub-line reads "11:47 · 367 г" (never "1 штука"). The name
      field is on **every** entry's form (catalogue and non-catalogue
      alike): the Apple form shows "Apple" + grams "367" + "50 ккал на
      100 г" (the line follows the live name — rename away from the
      catalogue and it disappears).
- [x] (round 3) Saving a catalogue entry with new grams re-derives its
      values from the grams (no AI call): Apple 367 → 300 г → 150 ккал;
      row values + sub-line update, the server row syncs.
- [x] (round 3) Add sheet + keyboard: tapping the name (or grams)
      input re-anchors the sheet to span **exactly** the space above the
      keyboard (screen top → keyboard top, a11y coordinates): title, both
      inputs, the Add button and the recent list stay visible and tappable,
      and the recent list **scrolls** (a 6-title list: last row flush with
      the keyboard top after a swipe); with the keyboard closed the sheet
      is the usual 62 % bottom sheet.
- [x] (round 3) Recent rows: icon + name + right plate with kcal per 100 g
      (творог → 121, Apple → 50; a legacy row without grams shows its
      stored total kcal); tapping a row pre-fills the "название еды"
      field and keeps the sheet open — **no** entry is added; the "+"
      quick-add pill is gone.
- [x] (round 4) Top-mode header below the camera: with the keyboard up
      the title + "Закрыть" pad down to just below the status bar /
      punch-hole (paddingTop = safe-area top inset; grabber hidden) —
      neither flush against the camera (24 pt) nor pushed down (140 pt);
      the tag-cloud block stretches (flex: 1) down to the keyboard top.
- [x] (round 4) Two-row inputs: row 1 = name (full width); row 2 = grams
      input `flex-1` (stretches — the user's choice over stretching the
      button) + "Добавить" button with the "+" icon, fit-content width
      (`w-fit`), `h-10` = the same height as the inputs; the pair fills
      the whole row. The button stays disabled until name + grams.
- [x] (round 5) Row layout: no food icons; the time sits in the icon's
      left slot — fixed-width column, brand-lime color (12.5/700) — and is
      gone from the sub-line; the sub-line keeps only P/C/F; the grams
      ("N г") are their own right-hand column (right-aligned, 56 px)
      before the kcal value; rows without grams show "–".
- [x] (round 4) Recent = tag cloud: wrapping pill tags "name + kcal/100 g"
      (no captions/icons); a tag tap pre-fills the name field (no entry
      created); no scroll — tags wrap (all 6 current titles visible).

## 5. Decisions

1. **Single list, chronological ascending** (user choice) — matches the
   reference's breakfast→snacks reading order; the DB is
   `eatenAt desc` only for `listFood` ordering, the screen re-sorts by
   time per day.
2. **Add only on today** (user choice) — the time is "the moment it was
   added"; adding to a past day would group the entry on today (confusing),
   so the Add pill is hidden on non-today days.
3. **Full editing for non-catalogue entries, but no manual macros** (user
   choices combined): name + grams only; values always AI- or
   catalogue-derived. Catalogue entries keep the portion model (name
   fixed); non-catalogue entries re-estimate on grams change.
4. **`grams` nullable column on `food_entries`** — required for the
   name+grams model to round-trip (list display, quick-add, editing).
   Nullable so chat-created entries (no grams mentioned) and the web
   client stay valid.
5. **Tile for unknown titles**: neutral grey tile + generic food icon
   (lucide `Utensils`), palette `nested` colour — no per-title hash.
6. **Recent list wins over Frequent** (user: the tabs are "одно и то же") —
   re-adding what you logged recently is the common case; the switcher UI
   is gone entirely.
7. **The name field doubles as the list filter** — one input in the sheet:
   typing filters the recent list below and names a new food for the AI
   estimate.
8. **Home `today()` switched to local time** — pre-existing UTC-day bug
   (wrong before 03:00 at UTC+3); one line, keeps the two screens consistent.
9. **Row tap = inline edit, delete in the form footer** (user points 12–13,
    revised): tapping a row expands it in place (header + form + Cancel /
    Save / Delete) — no popup edit block (the user rejected it). The original
    swipe-left-to-reveal delete was replaced at the user's request by a
    danger "Удалить" button in the form footer (right of the plain
    "Сохранить"); collapsed rows are plain press targets — no swipe gesture,
    no long-press.
10. **Inline editing, not a sheet** (user point 13): the form renders
    inside the expanded row in the page `ScrollView` — no fixed-height
    sheet, no keyboard-follow animation. Keyboard handling: Android 15+
    enforces edge-to-edge (targetSdk 36), so `adjustResize` does nothing —
    a `KeyboardAvoidingView` with an **explicit** `behavior="height"`
    (RN 0.88's default branch is a no-op) shrinks the viewport for the
    keyboard using the event's `screenY` (the system's visible-window
    bottom, which includes the bottom system bar), and the page scrolls
    the focused field above it explicitly (RN auto-scroll did not fire).
11. **Accordion animation in Reanimated, not a library** (user follow-up):
    gluestack's `accordion` (present in `@gluestack-ui/core` v5) is only a
    state/ARIA primitive — no animation, and its Item/Trigger/Content
    structure + className theming don't fit our runtime-palette cards. So
    the row animates itself: a clip `Animated.View` (overflow hidden)
    whose height springs `0 ⇄ contentHeight` (content fades with it);
    the content view is **absolutely positioned** inside the clip so its
    `onLayout` measures the intrinsic height — a plain child of a
    `height: 0; overflow: hidden` parent is measured at 0, pinning the
    spring target at 0 (found via on-device logcat instrumentation).
    Closing keeps the form mounted until the spring lands (worklet
    callback → `runOnJS` unmount), so reopening mid-close just re-springs.
    Reanimated 3: `withSpring` returns the target value (not an animation
    object) — completion goes through the third-arg callback; and
    `runOnJS(console.log)` from a worklet **crashes** (the worklets
    runtime only accepts host-function references — `console.log` was
    bundled as a local) — use a `useRef`-held JS function instead.
12. **Delete confirmation re-skins the footer, no popup** (round 2, user:
    "нужно подтверждение удаления"): the established no-popup design
    extends to destructive actions — instead of `Alert.alert`, the footer
    swaps to Отмена / "Удалить точно?" (flex-1 / flex-[2], the confirm
    button reuses the danger styling); a 3 s auto-disarm bounds the armed
    window, and the form stays open either way (a cancelled delete does
    not collapse the row).
13. **The keyboard scroll target is the form's footer, not the focused
    field** (round 2 — root cause of "Save does nothing"): scrolling only
    the focused field left the footer under the IME, making Save/Cancel/
    Delete untappable and the designed success UX (collapse + top toast)
    unreachable. `focusField` now reports the footer's
    `measureInWindow` y + height; the page's existing KAV scroll math is
    unchanged (same "above-keyboard line" target, same wait-for-shrunk-
    frame logic).
14. **Grams are the only quantity** (round 3, user: "отказаться от
    функционала порций"): the portion model (unit ⇄ grams radios, piece
    stepper, "N штук" sub-lines, `FoodUpdatePatch.qty`) is removed
    entirely — catalogue entries are edited in grams and their values
    scale from the catalogue portion (`k = grams / food.grams`), the same
    canonical kcal model the add flow always used; `useUnitWord`,
    `catalogQty` and the radio/stepper imports go with it.
15. **Recent row = prefill, not add** (round 3): instant-adding from the
    "недавние" list is replaced by name-field prefill — the row is an
    input, the Add button stays the only creation path (grams must still
    be typed). The right plate shows kcal per 100 g (stored values →
    catalogue fallback → total-kcal fallback for legacy rows without
    grams); the `onQuickAdd` contract action is deleted.
16. **Sheet spans exactly the space above the keyboard** (round 3): instead of a second
    KAV around the sheet, the page reuses its existing keyboard event
    (`screenY` = keyboard-top line) and passes the y to the sheet, which
    takes `height = keyboardTop` and `bottom = screenHeight − keyboardTop`
    (the gluestack Overlay is full-screen absolute, so screen coordinates):
    the sheet's bottom edge sits ON the keyboard top. Two rejected
    iterations: `height = screenY` filled only a 324 px strip (324 = 2·screenY −
    screenHeight) leaving the lower inputs + list behind the IME; full
    screen height looked right but hid ~1000 px of the recent-list
    ScrollView behind the IME, so a 6-row list was judged "not
    scrollable" and its lower rows were unreachable (user report). The
    Sheet's close animation (live `onLayout` height) adapts to any
    height/bottom for free.
17. **The name field is on every entry's form** (round-3 follow-up, user:
     "почему у яблока нет поля 'название еды', а у творога и банана есть?
     должно быть везде"): the old catalogue branch hid the title field
     (renaming a catalogue entry would orphan it from its match). Now the
     form is fully unified — name + grams for every entry — and the
     catalogue match follows the *live* typed name (`matchCatalog(title)`
     in the form for the "N ккал на 100 г" line; re-matched on save in
     `food.tsx` / the sample `handleUpdate`). A rename out of the
     catalogue re-routes that entry to the AI-estimated path: values
     re-derive from grams while the name matches, an AI re-estimate (on a
     grams change) after a rename. Renaming never creates a new row — the
     entry keeps its id, only its title/values change.
18. **Compact add-sheet header (round 4):** vertical space above the IME is
     the scarce resource, so the header collapses from three stacked
     controls to TWO rows (row 1: name, full width; row 2: the grams
     input stretches (`flex-1`) + Add with the "+" icon fit-content
     (`w-fit`), both h-10 = input height — the user first asked for one
     row without the icon, then revised it three times) and "recent"
     becomes a wrapping tag cloud instead of a scrollable list — the
     block is short enough that nothing is ever hidden behind the
     keyboard and no scroll affordance is needed. Top mode: the grabber
     is hidden and the header pads to just below the status bar / camera
     cutout via the safe-area top inset (the `topInset` prop) — two fixed
     offsets were rejected (24 pt "flush against the camera", 140 pt "too
     low"), and the tag-cloud block stretches (`flex: 1`) down to the
     keyboard top so the header never moves.

19. **Row = time · name · macros · grams · kcal (round 5):** with the
     icons gone the row reads left-to-right as a small table — the time
     (the only colored text, brand lime — the user picked "salad like the
     other elements" over blue) anchors the left, the name + P/C/F fill
     the middle, and grams + kcal are two right-aligned fixed-width
     columns so values line up across rows. Fewer pixels per row and the
     two facts the user checks most (when, how much) no longer hide in a
     gray sub-line.
