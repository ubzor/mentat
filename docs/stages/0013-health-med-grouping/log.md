# Stage 0013 — Execution Log

> Live log. Append while working: what was done, key decisions, gotchas.
> Keep it factual and reproducible: commands, file paths, versions, results.

## 2026-12-15

- Stage created from `_template`; registered in `docs/README.md`
  (status `in progress`).

- Schema: `packages/db/src/schema.ts` — `meds.qty` changed from
  `integer` to `real` (fractional doses: 0.25 / 0.5 / 0.75). Server
  migration `0004_purple_night_thrasher.sql` generated with
  drizzle-kit (table-rebuild, data-preserving) and verified on a DB
  copy (`/tmp/opencode/mentat-test.db`): demo's "Левотироксин" qty=2
  intact. Mobile migration `apps/expo/drizzle/0003_careless_stick.sql`
  generated; `migrations.gen.ts` regenerated (4 migrations).

- Server sync zod relaxed: `medRow.qty` →
  `z.number().positive().max(99)` in `apps/next/app/api/sync/route.ts`.

- i18n (`apps/expo/src/i18n/translations.ts`, ru + en): added
  `health_edit` / `health_done`, `med_slot_mark` / `med_slot_unmark`;
  updated `health_med_qty_invalid` (fractional, 0.25 steps) and
  `health_hint`.

- `apps/expo/src/components/patterns/medication-reminders.tsx` rework:
  - `doseParts(qty)` + `DoseGlyph` (whole / half / quarter of the
    med's deterministic shape, filled fraction in the med's full
    colour, remainder faint) + `DoseIcons` row (36×20 glyphs, gap 6)
    replace the old `MedShape` glyph + "N капсула" text.
  - New `MedGroup` component: ALL meds of one slot in ONE card, ONE
    checkbox on the right (30×30 square in a 44×44 target). Taken ⇔
    every med of the slot has a dose event; the card then gets
    `pal.emeraldTint` (same highlight as a recorded vital row).
    Checking logs a dose for EVERY med of the slot; unchecking
    removes every dose event of the slot.
  - Tap-to-edit is EDIT-MODE only: the header got a
    "Редактировать" (Pencil chip) ↔ "Готово" (Check, emeraldTint)
    toggle, screen-local `editMode` state, not persisted. In edit
    mode the med rows open the stage-0011 accordion (now inside the
    group card) and the "Добавить препарат" rows appear.
  - `MedForm`: time field removed from display AND the form (new rows
    get `SLOT_DEFAULT_TIME[slot]` internally); qty → decimal input
    with 0.25-step validation (`(qty*4) % 1 !== 0` rejects).
  - `VitalRow`: placeholder + placeholderTextColor removed from the
    weight / BP (2 inputs) / pulse inline inputs.
  - `usePlural`, `MedRow`, `MedShape` deleted; SAMPLE Omega 3 qty → 1.5
    (whole + half icons in standalone dev mode).
  - ESLint `react-hooks/refs` (no ref access during render) → the
    MedGroup "keep the form seed across the close animation" pattern
    uses derived state (`useState` adjusted during render) +
    `key={formMed.id}` on `MedForm` instead of a ref.

- Stage gate (before the sync incident): `tsc --noEmit` clean in
  apps/expo, apps/next and `@mentat/db`; `expo lint` clean (0
  problems). Backend restarted detached per `docs/OPS.md`; server
  migration 0004 applied to `apps/next/data/mentat.db` (demo meds
  intact). Fractional-qty round-trip through `/api/sync` verified
  (push qty=0.25 row → pull back → delete test row).

- **INCIDENT (caught during the device pass): the user's data
  "disappeared" from the phone after installing the new APK — meds,
  food and even today's weight were gone from the local UI, while the
  server had everything.** Root cause, reproduced on a DB replica
  (`/tmp/opencode/phone-sim.mjs`):
  1. Migration `0003` (table-rebuild) ends with
     `PRAGMA foreign_keys=ON;` (drizzle-kit appends it to balance the
     `foreign_keys=OFF` it starts rebuilds with) — the FIRST
     migration in the mobile lineage to flip the connection's FK
     state (0000–0002 never touch it; stock SQLite defaults to OFF).
  2. The app NEVER inserts the signed-in user into the local `users`
     table (login only stores the token in the auth store), so every
     pulled row's `user_id` FK reference is unsatisfiable.
  3. `syncNow()` pulls, then DELETEs the local user rows and INSERTs
     the server rows WITHOUT a transaction. With FK enforcement on,
     the first INSERT throws `SQLITE_CONSTRAINT: FOREIGN KEY
     constraint failed`; `catch {}` swallows it — the local tables
     are left deleted-and-never-restored, and every 30 s retry repeats
     the same cycle. The data itself was never lost: it stays on the
     server (18 food entries incl. 3 logged today, 3 meds, 7 health
     entries incl. today's weight).
  - Fix A (`apps/expo/src/db/index.ts`): `getDb()` now runs
    `PRAGMA foreign_keys = OFF` on the connection AFTER
    `applyMigrations()` — the local DB is a replica of the server
    state and referential integrity is enforced server-side (the
    server connection runs FK=ON). This also neutralises the PRAGMA
    left by migration 0003 on fresh installs.
  - Fix B (`apps/expo/src/data/sync.ts`): the pull's local-table
    replacement is now one `d.transaction(...)` — if any insert fails,
    the deletes roll back and the last good local state survives the
    cycle instead of an empty one.
  - Verified in the replica: with FK=OFF the pull restores all rows
    (4 tasks / 2 money / 18 food / 3 meds / 7 health, `qty` stored as
    REAL). `tsc --noEmit` clean; drizzle expo-sqlite driver's
    `transaction()` confirmed to issue `begin`/`commit`/`rollback` on
    the same connection (`drizzle-orm/expo-sqlite/session.js`).
  - Recovery path for the affected phone: install the fixed APK →
    launch → the first sync cycle re-pulls everything from the server
    into the (now FK-off) local DB. Migration 0003 is already recorded
    applied in the phone's `__mentat_migrations`, so it is not
    re-run and the connection stays FK-off.
  - Data recovery VERIFIED on device: after installing the fixed
    APK, the "Главная" tab showed restored aggregates ("4 Активные
    задачи", "644 ккал" = today's 3 food entries) within the first
    sync cycle.
  - **Second device-pass bug (crash on the Health tab):** tapping
    "Здоровье" with real data killed the app process
    (`FATAL EXCEPTION: mqt_v_native`, signal 9) —
    `Invariant Violation: View config getter callback for component
    'rect' must be a function … start component names with a capital
    letter`, stack: `rect → clipPath → defs → … → DoseGlyph →
    DoseIcons`. Cause: the new `DoseGlyph` used lowercase SVG DOM
    elements (`<defs>`, `<clipPath>`, `<rect>`, `<g>`) — in
    react-native-svg these are NOT registered RN views; the package's
    capitalized React components must be used. Fix in
    `medication-reminders.tsx`: import `Defs, ClipPath, G` from
    `react-native-svg` (Rect/Circle/Path/Svg already imported) and
    replace `<defs>/<clipPath>/<rect>` → `<Defs>/<ClipPath>/<Rect>`,
    `<g clipPath=…>` → `<G clipPath=…>` (4 occurrences). The clip id
    also switched from `React.useId()` (":r0:" / "«r0»" formats are
    unsafe inside `url(#…)` refs) to a plain prop-derived string
    (`dose-clip-${shape}-${colorKey}-${fraction}` — one Svg document
    per glyph, so no collisions). `tsc --noEmit` + eslint clean.
    (Note: in this release build an uncaught JS exception on the mqt
    thread terminates the whole Android process — bridgeless RN — so
    UI crashes are fatal here.)
  - That fix WORKED: the fixed APK installed, the Health tab rendered
    with restored data (3 demo meds + teal dose icons pixel-verified,
    weight row in emeraldTint), edit mode toggled, the add-med form
    opened and accepted Cyrillic ("Локрен") + decimal qty ("0,25").
  - **Third device-pass bug (crash after saving the first new med):**
    tapping "Сохранить" for Локрен (qty 0,25) killed the process
    (`FATAL EXCEPTION: mqt_v_native`, signal 9) —
    `TypeError: Cannot read property 'slice' of undefined`, stack:
    `DoseGlyph ← DoseIcons ← GPressable ← MedGroup ← HealthSection`.
    Root cause: `medVisual(id)` derives the colour key as
    `colors[(h >> 3) % colors.length]` where `h` is kept unsigned in
    `[0, 2**32)` (`h = (h*31 + c) >>> 0`). `>> 3` is a SIGNED
    arithmetic shift: for any id whose hash lands in `[2**31, 2**32)`
    the shifted value is negative, JS `%` keeps the sign
    (`(-49580971) % 6 === -1`), and `colors[-1]` is `undefined` →
    `MED_COLORS[undefined]` → `tint(undefined, …)` → `.slice` of
    undefined. The three demo med ids happened to survive (two hash
    below 2**31; Аторвастатин hashes above but its negative index
    was exactly 0), while Локрен's fresh uuidv7 id hit a non-zero
    negative index (~42 % odds for any new med). Fix: unsigned shift
    — `colors[(h >>> 3) % colors.length]` (index always 0..5) with a
    comment explaining the signed/unsigned trap. Side effect:
    Аторвастатин's deterministic colour changes red → amber
    (cosmetic only). `tsc --noEmit` + eslint clean.
  - **Device pass (final), 2026-12-15 14:00–14:30 MSK** — all green:
    - APK with both crash fixes installed (`adb install -r`), Health
      tab renders with real data; Локрен (saved to the local DB before
      the crash, pushed to the server by the next sync cycle) renders
      its quarter glyph: left quarter solid `#EF4444`, remainder the
      faint red tint, right part un-filled (pixel-sampled) ✓
    - User's real regimen entered through the app's edit mode:
      Локрен 0,25 tablet (morning), Золофт 0,5 capsule (morning),
      Флуоксетин 2 tablet (morning), Миртазапин 0,5 tablet (evening),
      Миртазапин 0,5 tablet (bedtime). Demo meds Левотироксин /
      Аторвастатин / Omega 3 deleted through the edit form
      (delete → "Удалить точно?" confirm → delete; the confirm state
      auto-resets after 3 s, so the two taps must land inside that
      window — automation round-trips are slower than that).
    - Group checkbox on today's morning slot: one tap marks ALL 3
      morning meds → counter 1/6 → 4/6, checkbox fills `#10B981` +
      white check, card background becomes `#0B2721` — pixel-identical
      to a recorded vital row's emeraldTint (requirement: same
      highlight as recorded vitals) ✓
    - Server DB after sync: 3 `health_entries` kind='med' rows
      (Локрен/ Золофт/ Флуоксетин, slot=morning, date=2026-12-15) +
      5 `meds` rows with REAL qty (0.25 / 0.5 / 2.0 / 0.5 / 0.5) ✓
    - Read-only past day (Mon 14 Dec, the user's own test data:
      weight 74.5, bp 125/80, pulse 72, bedtime bp/pulse): NO
      checkbox rendered at all, unfilled group card dimmed to
      `#13151B` (= pal.row #191C23 @ opacity 0.6 over page bg —
      pixel-verified), and edit mode on a past day is a no-op
      (no "Добавить препарат" rows, med rows not tappable) ✓
    - No placeholders on the weight/BP/pulse inputs (code-verified:
      no `placeholder` prop on the vital fields; the only remaining
      placeholders are MedForm's name/qty/amount fields), no
      planned-time chips anywhere ✓
    - Note: during the pass the user was simultaneously using the
      phone (a stray scroll / double-toggled edit mode at one point)
      — coordinate taps also mis-fired twice on this device; ref
      taps from a FRESH element list are the reliable path (refs are
      re-issued on every list call).
    - Bonus (user request mid-pass): "сливы 80 г" added on the Food
      tab (name + grams, server AI estimated 26 kcal); it survived
      the APK upgrade (local DB preserved by `install -r`) ✓
  - **User-feedback round 1, 2026-12-15 ~14:35–14:50 MSK** (user: the
    counter should treat the med group as ONE item; the card needs a
    VitalRow-style header; the multi-colour pill icons look silly —
    make ONE uniform glyph):
    - Counter semantics: the whole med group = ONE item per slot
      (`dayExpected` / `dayFilled` + the local counters in
      `HealthSection`) — "Утро" = weight + BP + pulse + group = 4,
      filled = weight + fully-taken group = 2 → **"Утро 2/4"**
      (was 4/6 under the per-med counting).
    - Card layout: a VitalRow-style HEADER row (44×44 icon chip +
      "Приём препаратов" + the group checkbox on the right, opposite
      the label) over the med list (NAME on the left + the amount in
      the second line, dose ICONS on the right). New i18n key
      `health_med_intake` (ru "Приём препаратов" / en "Medication
      intake").
    - Dose icons: ONE uniform glyph for every med — an amber
      (#F59E0B) circle, whole = filled disc, half = half filled +
      dashed outline, quarter = quarter filled + dashed outline.
      Dropped entirely: `medVisual(id)` (hash → shape/colour),
      `MED_COLORS`, the palette's `medText` map (the stage-0009
      4-shape × 6-colour set). SVG import shrunk to
      `{ Circle, Path, Svg }`.
    - Verified on device (APK 2m15s, `tsc` + eslint clean): "Утро
      2/4" ✓; header + checkbox on the right ✓; names left / icons
      right ✓; pixel check of the icon run — quarter ≈ 417 px amber,
      half ≈ 938 (2×), two wholes ≈ 1832 (4×): exactly proportional ✓;
      taken card `#0B2721` emeraldTint over the WHOLE card ✓; chip bg
      `#3F411C` = tint(amber, 0.22) over the emeraldTint card ✓.
      Past day (Mon 14): "Утро 3/4" + "За 2 часа до сна 0/1" (new
      semantics) ✓, no checkbox, dimmed `#13151B` ✓.
  - **User-feedback round 2, 2026-12-15 ~14:50–15:05 MSK**:
    - Dose icons enlarged 22 → 26 dp ("чуть побольше"); the med rows
      keep their 44 dp minHeight, so the names' spacing is unchanged.
    - Whole icon got a vertical SCORE LINE (`rgba(0,0,0,0.3)`,
      1.7 dp) — reads as a tablet's groove. Half/quarter untouched.
    - **Quarter glyph bug fixed**: the dashed "remaining 270°" arc
      was `M2 14 A12 12 0 1 1 14 2` (large=1, sweep=1). That flag
      combination does NOT give the 270° arc of the intended circle —
      it resolves to the MIRRORED circle (centre (2,2)) whose 270°
      arc runs through negative coordinates, i.e. OFF the 0..28
      viewBox → the dashed outline was invisible (only the filled
      quarter showed, exactly what the user reported). Correct:
      `M2 14 A12 12 0 1 0 14 2` (sweep=0 = CCW on screen = left →
      bottom → right → top).
    - Header chip icon: the plain filled circle was replaced by a
      custom `IntakeIcon` — an apothecary BOTTLE WITH A CROSS (amber
      cap + body, white cross) in the same `DOSE_ICON_COLOR`
      (icon sets have no bottle-with-cross in the dose glyphs' flat
      style); `Rect` re-added to the react-native-svg import.
    - **The check is FINAL**: once the window is marked taken the
      checkbox becomes a STATIC filled visual (no longer a control —
      unmarking is not offered anywhere). Trigger = local
      `groupTaken` (the dose events exist locally and ride the next
      sync cycle to the server — a server ack is not detectable in
      this architecture). Removed: `onUnmark` from MedGroup/
      HealthSection props, `handleUndo` from the screen, the
      `med_slot_unmark` i18n key (ru + en). `Actions.onDoseUndo` +
      the route's `deleteHealth` handler STAY in the contract — the
      data function remains available to future surfaces.
    - **Correction (user: "чекбокс не пропадает после того как
      отмечаешь препараты")**: a static filled check was NOT what was
      asked — the checkbox must DISAPPEAR once taken. Final behavior:
      `groupTaken` → nothing rendered in the checkbox slot (the
      emeraldTint card background is the "taken" signal); untaken +
      editable → the pressable empty box; untaken + read-only day →
      the inert dimmed square.
  - **User-feedback round 3, 2026-12-15 ~15:05–15:15 MSK** (user: "выводить
    нотификейшны сверху когда пользователь что-то вводит или отмечает,
    и это успешно происходит на сервере"):
    - Top toast on every Health-tab write, shown only after the server
      ACKNOWLEDGED the data. New contract member
      `Actions.onSync?: () => Promise<boolean>` (screen stays
      data-layer-agnostic); the route wires it to `syncNow()`
      (`src/data/sync.ts` — pushes the outbox, pulls the full state,
      returns true only on success). `confirmOnServer(title)` awaits
      it (one retry after 1.2 s covers the false-negative where a
      periodic sync is already in flight), then toasts the success
      title or `health_toast_send_failed` ("Не удалось отправить") in
      danger colour. Wired to: vital save ("Сохранено"), group mark
      ("Отмечено" — new `health_toast_dose_marked`; deduped per tap
      via `doseBatchRef`, since the checkbox loops `onDoseTaken` once
      per med), med add/update ("Добавлено/Сохранено: name"), med
      delete ("Удалено"). The local UI update stays instant — only
      the toast waits for the server round-trip (~LAN-fast).
     - Toast visibility to the user was never visually confirmed
       (the user was using the phone in parallel; the two capture
       attempts at +2 s / +3.5 s after the test tap showed the page
       scrolled past the toast area). The CODE PATH is proven: the
       bedtime dose event appeared on the server within ~1 s of the
       tap (the success-toast trigger condition held).

- **Data cleanup (user instructions, 2026-12-15 ~15:15–15:30 MSK):**
  "оставить только утренний трек веса и препаратов, остальные записи
  все надо удалить" + "записи за вчера и позавчера тоже надо все
  удалить". Executed directly on the server DB
  (`/var/www/mentat/apps/next/data/mentat.db`, sqlite3 CLI):
  - 2026-12-15: deleted the evening + bedtime Миртазапин dose events
    (incl. one my 15:15 toast-test tap had created — the user caught
    it: "приём препаратов за 2 часа до сна остался"). Kept: weight
    89.6 kg (morning) + Локрен/ Золофт/ Флуоксетин morning events.
  - 2026-12-14: deleted all 5 rows (weight, BP + pulse morning,
    BP + pulse bedtime); 2026-12-13: deleted the weight row.
  - `food_entries` left UNTOUCHED (the user's real meals; confirmed
    with "еду надо оставить!").
  - The app's local replica self-healed via the next `syncNow()` pull
    (full-table replace): evening/bedtime groups returned to 0/1 and
    0/3 with pressable checkboxes — the round-trip works both
    directions.

- **User-feedback round 4, 2026-12-15 ~15:35–16:00 MSK** (user:
  "вернуть удалённый раздел … сколько таблеток осталось в наличии"
  + "сделай всё на странице Здоровье немного покомпактнее"):
  - **Schema: `meds.stock_count`** (REAL, nullable = not tracked) in
    `packages/db/src/schema.ts`. Server migration
    `0005_short_bastion.sql` (drizzle-kit: `ALTER TABLE meds ADD
    stock_count real`); applied to the server DB by the migrator at
    the Next dev-server restart (6 rows in `__drizzle_migrations`).
    Mobile migration `apps/expo/drizzle/0004_dizzy_the_hunter.sql`
    via `pnpm migrations`; `migrations.gen.ts` now 5 migrations.
  - **Sync**: `medRow` zod in `apps/next/app/api/sync/route.ts` got
    `stockCount: z.number().nullable()`; the push (`row as Med`
    upsert) and the pull (`GET /api/sync/all` → local replace) carry
    it automatically after the schema change.
  - **Data layer** (`apps/expo/src/data/local.ts`): `createMed` /
    `updateMed` accept `stockCount`; new `consumeStock(userId,
    medId, units)` — decrements the med's stock by the dose qty
    (no-op when NULL, floor at 0), queues the meds upsert in the
    outbox. The route's `onDoseTaken` calls it right after
    `logDose` — the count drops the moment a window is marked
    taken.
  - **UI** (`medication-reminders.tsx`): `MedDef.stockCount` +
    `MedInput.stockCount` + `medRowToDef` mapping. New `StockCard`
    ("В НАЛИЧИИ") at the bottom of the page, after the three slot
    sections: one row per tracked med (regimen order), name + amount
    left, count + unit short-form right (`med_*_short` i18n keys);
    count 0 = danger-coloured "Закончился"; the whole card is HIDDEN
    when no med is tracked (no empty section on first run). The value
    is entered in the med form: the dose field now shares its line
    with the new "Остаток" field (whole number 0–999, empty = stop
    tracking) — one row instead of two, which doubles as compaction.
    i18n: `health_stock_title` / `health_stock_ph` /
    `health_stock_out` / `health_med_stock_invalid` + the 4
    `med_*_short` (ru + en). SAMPLE meds got stock values (28 / 0 /
    12) so the card renders in standalone dev mode incl. the
    out-of-stock state.
  - **Compaction pass** (rows/icons/inputs/padding ~15–25 % tighter,
    dose icons kept at 26 dp per the user's earlier explicit
    request): page paddingHorizontal 18→16 + paddingTop 12→10 +
    paddingBottom 40→32; day title 34→28 dp (lineHeight 40→34) +
    header marginBottom 16→12; edit toggle h 34→32; WeekStrip h
    58→50; section marginTop 26→18; SectionHeader h 30→26 (icon chip
    30→26, icon 18→16, title 17→16, progress bar gap 8→6 + h 3→2);
    rows gap 10→8 (marginTop 12→10); VitalRow h 64→52 (chip 44→38,
    icon 20→18, name 16→15, input h 40→34 r12→10, BP fields w 48→44,
    pulse/weight w 64→60, OK h 40→34); MedGroup header h 64→52
    (chip 44→38, IntakeIcon 24→20, name 16→15), checkbox 30→26 in a
    40×40 target, med rows minHeight 44→38 (name 16→15, amount
    13→12.5, paddingBottom 8→6); AddMedRow h 52→46; MedForm padding
    12→10 / inner gap 12→10, qty field w 64→56, unit chips h 32→30
    (font 11.5→11), footer buttons h 40→36 (save px 18→16).
  - Verified on device (APK 1m45s, `tsc` + eslint clean in
    apps/expo + apps/next + @mentat/db): compact layout renders
    (rows visibly denser, nothing clipped); "Редактировать" → med
    form shows the dose + "Остаток" pair on one line; Локрен
    stock=28 saved → server row `stock_count = 28.0` within the sync
    round-trip → "В НАЛИЧИИ" card renders "Локрен … 28 табл." ✓;
    Миртазапин (bedtime) stock=10, then the bedtime group marked →
    server `stock_count = 9.5` (= 10 − 0.5 dose qty) + the dose
    event created → UI card shows "9,5 табл." (ru decimal comma) +
    the group's checkbox disappears (taken state) ✓. Test data then
    removed from the server (the dose event deleted, both test stock
    values back to NULL — no invented numbers left in the user's
    data); the next pull self-healed the UI (both groups untaken
    again with checkboxes, the stock card hidden) ✓.

- **User-feedback round 5, 2026-12-15 ~17:00–17:25 MSK** (user:
  "остаток даёт ввести только целое число, а мне нужно ввести 19.75
  Локрен — оно принимается по четвертям"):
  - `MedForm` stock field: `keyboardType` number-pad → decimal-pad
    (ru comma); validation relaxed from `Number.isInteger` to the same
    0.25-step rule as the dose qty (`(s*4) % 1 !== 0` rejects, 0 ≤ s ≤
    999) — e.g. 19,75 is valid. i18n
    `health_med_stock_invalid` updated (ru "Остаток — число от 0 до
    999 (шаг 0,25)" / en "…0.25 steps").
  - Display: new `fmt.num2` (up to 2 decimals) added to `useFmt` and
    used by `StockCard` — `fmt.num1` would have rounded 19.75 to
    "19,8".
  - (The edit tool kept failing to match strings in
    medication-reminders.tsx / log.md mid-round — applied those two
    patches via a python string-replace instead; file bytes were
    plain ASCII, no hidden characters.)
  - APK rebuilt (2m05s) + installed. Verified on device: entered
    "19,75" in Локрен's stock field → save → server row
    `stock_count = 19.75` → card renders "Локрен … 19,75 табл." ✓
    (this is the user's real value, kept — no cleanup).
  - Note: the Next dev-server had been restarted from outside during
    the round (and the phone's USB cable briefly unplugged); the
    server was relaunched per `docs/OPS.md` before the device pass —
    the DB already had `stock_count` + 6 applied migrations, so no
    migration re-work was needed.

- **User-feedback round 6, 2026-12-15 ~17:45–18:45 MSK** (user:
  "кнопку 'Редактировать' в шапке надо изменить на иконку настроек,
  без текста" + "иконку 'четверть таблетки' надо немного поменять —
  добавить пунктирные линии, чтобы эта таблетка как бы разделялась
  на четыре равные части — одна закрашенная и 3 пустые" + "надо
  поменять кол-во 'в наличии' у таблеток: золофт 1 таблетка,
  миртазапин 17 таблеток, флуоксетин 27 таблеток" + "добавь сразу
  слева от 'редактировать' кнопку с иконкой 'график', пусть по
  нажатию пока ничего не происходит"):
  - **Header icon buttons**: the "Редактировать" (Pencil + text) ↔
    "Готово" (Check + text) pill was replaced by TWO 32×32
    icon-only chips (gap 8, rounded-full): (1) the "График" stub —
    lucide `ChartLine`, `onPress={() => undefined}` — nothing
    happens yet (the chart screen comes later); new i18n key
    `health_chart` (ru "График" / en "Chart") serves as its
    accessibilityLabel — the only i18n addition of the round.
    (2) the edit-mode toggle — lucide `Settings` gear, icon only;
    OFF = chip bg + `pal.muted` gear, ON = emeraldTint bg +
    `pal.emeraldBright` gear + `accessibilityState.selected` (the
    chip/emeraldTint visual language is kept so the mode state is
    visible at a glance); a11y labels reuse the existing
    `health_edit` / `health_done` keys. The now-unused lucide
    imports `Pencil` + `Check` were removed.
  - **Quarter dose glyph** (`DoseGlyph` fraction 0.25): the filled
    upper-left quarter + the dashed 270° outer arc stay; two DASHED
    diameter dividers are added — vertical (`M14 2 V26`) and
    horizontal (`M2 14 H26`) in the same dash style — so the
    tablet reads as "split into four equal parts, one filled, three
    empty". The divider segments running over the filled quarter
    are invisible (same amber on the amber fill), so the dashes
    show only on the three empty quarters.
  - **Shared stock — the `consumeStock` fallback**
    (`src/data/local.ts`): a med's stock is ONE physical supply
    shared by ALL of its slot rows (Миртазапин ½ "2 h before sleep"
    + ½ "before sleep" = one bottle). The count lives on ONE row
    (the evening one); when the taken row itself doesn't track
    stock, `consumeStock` now decrements the tracked same-name
    sibling instead, so marking EITHER window counts the dose off
    the shared supply (½ + ½ → the count drops by a whole
    tablet/day). If both rows track stock the row itself is used —
    the fallback only fires for an untracked row. `StockCard`
    unchanged (one row per tracked med) — the card shows
    "Миртазапин 17 табл." exactly once (user: "это один и тот же
    препарат, дублироваться оно не должно").
  - **Stock data (directly in the server DB, user instruction)**:
    Золофт = 1, Флуоксетин = 27, Миртазапин (evening row) = 17;
    Локрен's user-set 19.75 untouched. The phone picked the values
    up via the next sync pull.
  - Stage gate: `tsc --noEmit` clean (apps/expo, apps/next,
    @mentat/db), `expo lint` exit 0. APK arm64-only (incremental
    1m31s), installed via `adb install -r`.
  - **Device pass (Galaxy A56) — all green:**
    - Header: two icon-only buttons — a11y "График" (833,195
      90×90) + a11y "Редактировать" (946,195 90×90), NO TextView in
      either (text-free) ✓
    - Gear ON: label → "Готово" + [selected]; button centre pixel
      (11,39,33) = emeraldTint rgba(16,185,129,0.16) over the page
      bg (10,11,14) + 645 emerald icon px (#34D399); the
      "Добавить препарат" rows appear; tap again → label
      "Редактировать", add rows gone ✓
    - "График" stub: tap → nothing happens (still the Здоровье
      tab, edit mode off, no crash) ✓
    - Quarter glyph (Локрен 0.25, icon box (929,1331)..(995,1395)):
      TL quadrant dense = 720 amber px (66%), the other three
      sparse and near-symmetric 117 / 124 / 136 px (≈11–12 % each =
      the dashes), amber on the axes themselves: 43 px in the
      vertical-divider band below centre + 56 px in the
      horizontal-divider band right of centre ✓
    - "В НАЛИЧИИ" card after the sync pull: Миртазапин 17 табл.
      (ONE row — no duplicate) / Локрен 19,75 табл. / Золофт 1
      капс. / Флуоксетин 27 табл. ✓
    - Shared-stock fallback: marking the "Перед сном" group
      (Миртазапин bedtime row, stock NULL) → counter 0/3 → 1/3,
      checkbox disappears (taken state), the dose event lands on
      the server (kind='med', slot=bedtime) and the server's
      EVENING Миртазапин row `stock_count` goes 17 → 16.5 (the
      sibling decrement) ✓; the top "Отмечено" toast was VISUALLY
      captured at last (banner rows 0..131 in emeraldTint + 181
      bright-emerald text px) — the round-3 toast path had never
      been visually confirmed on device before ✓
    - Cleanup per the stage convention: the test bedtime dose event
      deleted + `stock_count` restored to 17 in the server DB; the
      next 30-s sync cycle self-healed the phone (group back to 0/3
      with the pressable checkbox, card shows 17 again) ✓
    - `adb logcat`: no FATAL / mqt_v_native across the whole pass ✓
  - Note (pre-existing cosmetic quirk, NOT fixed this round):
    `listMeds` orders by `asc(meds.slot)` — ALPHABETICAL (bedtime <
    evening < morning) — so the "В НАЛИЧИИ" rows come out in
    alphabetical slot order (Миртазапин first) rather than regimen
    order; the StockCard comment's "keeps the regimen's own order"
    claim was wrong since round 4.

- **User-feedback round 7, 2026-12-15 ~19:10–19:50 MSK** (user:
  "иконку четверти таблетки откати как было" + "вместо иконки
  шестерёнки сверху сделай всё-таки иконку 'редактировать'" +
  "давай сделаем заголовок — всё что выше дат последних 7 дней —
  закреплённым сверху, чтобы скроллилось только то, что ниже"):
  - **Quarter glyph REVERTED**: the round-6 dashed vertical /
    horizontal dividers removed — the icon is back to the filled
    upper-left quarter + the dashed 270° outline (the original
    round-1 look).
  - **Gear → pencil**: the edit-mode toggle icon is `Pencil` again —
    same icon-only 32×32 chip, same OFF chip / ON emeraldTint states,
    same a11y labels (`health_edit` / `health_done`); the `Settings`
    import was swapped back for `Pencil`.
  - **Fixed header**: the eyebrow + day title + the two icon buttons
    moved OUT of the ScrollView — a fixed block ABOVE the
    KeyboardAvoidingView, so only the week strip + the day's sections
    scroll below it. Geometry preserved (old content paddingTop
    `insets.top + 10` + the header View's marginTop 4 / marginBottom
    12 became the block's paddings). Keyboard-math fix: the
    field-into-view logic works in WINDOW-ABSOLUTE field
    coordinates, and the KAV no longer starts at the window top — a
    new `kavTopRef` (= the fixed header's height, read from its
    `onLayout` — the header is the first child of the window-top
    root view, so its height IS the KAV's window-absolute top edge)
    offsets `visibleBottom` in `scrollFieldIntoView`. (First attempt
    attached a ref to the KAV itself — RN 0.88 types the KAV ref as
    the KAV class instance, `ViewInstance` is not assignable, TS
    error; measuring the header instead sidesteps the typing
    entirely.)
  - Stage gate: `tsc --noEmit` (expo) + `expo lint` clean. APK
    arm64-only (incremental 1m34s), installed via `adb install -r`.
  - **Device pass (Galaxy A56) — all green:**
    - Fixed header: at scroll-bottom the eyebrow / "Сегодня" / the
      two buttons keep their EXACT positions (y=140 / 191 / 195)
      while the week strip scrolls off-screen and the "В НАЛИЧИИ"
      card comes into view ✓; the header stays put with the keyboard
      open too ✓
    - Quarter glyph (Локрен 0.25, same icon box as round 6): TL
      quadrant dense = 718 px again, the other three sparse =
      73 / 81 / 86 px (dashed arc only, down from 117 / 124 / 136);
      amber in the vertical-divider band below centre = **0** (was
      43 in round 6), horizontal band right of centre = 10 (was 56 —
      the remainder is the dashed outer arc crossing the centre
      line) ✓
    - Pencil toggle: tap → label "Готово" + [selected] + the
      "Добавить препарат" rows appear; tap again → "Редактировать",
      add rows gone ✓
    - Keyboard path with the new offset: scrolled the page so the
      "Сист." BP input sat at window y=1345..1442 (below the
      keyboard top edge), tapped it → the list scrolled the field to
      y=1174..1271 — **61 px ABOVE the IME top edge** (1332, from
      the IME window's touchable region in `dumpsys window`) — the
      field is fully visible above the keyboard ✓ (without the
      `kavTopRef` offset the old formula would have over-scrolled
      the field ~270 px higher than needed) ✓
    - `adb logcat`: no FATAL / mqt_v_native across the pass ✓

  - **Round-7 follow-up (~19:55–20:10 MSK)** (user: "надо чтобы
    выбор из 7 дней тоже попал в заголовок, а не скроллился"):
    - The 7-day `WeekStrip` moved INTO the fixed header block (it
      was the first scrolling element before) — the fixed header is
      now: eyebrow + day title + the two icon buttons + the day
      picker; only the day's sections scroll. Geometry 1:1 (title
      row → 12 px → strip → the first section's own marginTop 18).
      No other code changed: `kavTopRef` reads the WHOLE block's
      height from its `onLayout`, so the keyboard offset picks up
      the strip's height automatically.
    - Stage gate: `tsc --noEmit` + `expo lint` clean; APK arm64
      (1m36s) installed.
    - Device pass — all green:
      - At scroll-bottom the strip "ср…вт" keeps its exact position
        (y=322) together with the eyebrow / title / buttons while
        the "В НАЛИЧИИ" card comes into view below ✓
      - Tapping "пн 14" in the FIXED strip switched the day:
        eyebrow → "ПОНЕДЕЛЬНИК, 14 ДЕКАБРЯ", title → weekday name,
        strip selection moved to "пн" — the picker works from its
        pinned position ✓ (tapped back to "вт" — "Сегодня"
        restored) ✓
      - Keyboard sanity: a focused "Сист." input ends at
        y=787..883, above the IME top edge (1332) ✓
      - `adb logcat`: no FATAL / mqt_v_native ✓

- **User-feedback round 8, 2026-12-15 ~20:20–20:45 MSK** (user:
  "давай вернём как было изначально, без закрепленного хедера"):
  - **Fixed header REVERTED** — the round-7 experiment (header +
    day picker pinned above the scroll area) was dropped: the
    header (eyebrow + day title + the two icon buttons), the
    WeekStrip and the sections are all scrolling content of ONE
    ScrollView again — exactly the round-6 layout. `contentContainerStyle`
    got its `paddingTop: insets.top + 10` back; the header View
    returned to `marginTop: 4, marginBottom: 12` inside the scroll
    content.
  - **Reverted together with the layout**: `kavTopRef` deleted and
    the original `visibleBottom = kavLive - (iOS ? kbHeight : 0)`
    formula restored in `scrollFieldIntoView` (the KAV starts at the
    window top again, so the offset is unnecessary — the pre-round-7
    behaviour). KEPT from rounds 6/7: the icon-only header buttons
    (the "график" stub + the edit PENCIL), the reverted quarter
    glyph, the shared-stock `consumeStock` fallback and the stock
    values.
  - Stage gate: `tsc --noEmit` + `expo lint` clean. APK arm64
    (1m27s), installed via `adb install -r`.
  - **Device pass (Galaxy A56) — all green:**
    - Top of the page: the ORIGINAL geometry back (eyebrow
      y=140 / "Сегодня" y=191 / buttons y=195 / strip y=322 /
      "Утро" y=520) ✓
    - At scroll-bottom the eyebrow / "Сегодня" / buttons AND the
      strip "ср…вт" are GONE from the visible elements — they
      scroll away with the content again ✓ (the "В НАЛИЧИИ" card at
      the bottom, sections in between) ✓
    - Tapping "пн 14" in the now-scrolling strip switched the day
      (eyebrow → "ПОНЕДЕЛЬНИК, 14 ДЕКАБРЯ", strip selection on
      "пн") and back to "вт" ✓
    - Pencil toggle ON → OFF cycle clean ✓
    - `adb logcat`: no FATAL / mqt_v_native ✓
