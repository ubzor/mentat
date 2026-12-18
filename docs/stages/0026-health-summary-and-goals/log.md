# Stage 0026 — Work Log

## Decisions (with the user, in the planning round)

- Goal weight = **75 kg** (the user's answer; the card starts with
  "Цель не задана" and the user sets it through the new edit form —
  this doubles as the device test of the editing path).
- BP "undesirable above" limits = **130/85** (the recommended
  clinical threshold), pulse = **80** bpm.
- BP / pulse summary shape = **mean + peak** (the user's choice over
  first→last); the STATUS chip compares the period MEAN against the
  limits (a single spike doesn't colour the whole period — the peak
  stays visible in the numbers).
- `user_goals.kcal_max` column is ADDED NOW (default 2100, the value
  the Food charts' dashed line draws from the hardcoded `GOAL_KCAL`)
  but NO UI reads it in this stage — the dynamic kcal-target stage
  later needs no extra migration.

## Work log

### 1. Schema + migrations (both lineages)

- `packages/db/src/schema.ts` — new `user_goals` table: `id`,
  `user_id` UNIQUE (one row per user, `ON DELETE cascade`),
  `target_weight_kg` REAL **nullable** (NULL = "no goal set yet"),
  `bp_sys_max` INTEGER NOT NULL DEFAULT 130, `bp_dia_max` DEFAULT 85,
  `pulse_max` DEFAULT 80, `kcal_max` INTEGER NOT NULL DEFAULT 2100,
  `created_at` / `updated_at`. Types `UserGoals` / `NewUserGoals`
  exported.
- Server migration: `packages/db/src/migrations/0009_medical_eddie_brock.sql`
  (`pnpm db:generate` in packages/db).
- App migration: `apps/expo/drizzle/0008_typical_shiva.sql`
  (`pnpm migrations` → `scripts/gen-migrations.mjs` →
  `migrations.gen.ts` now embeds 9 migrations).
- Gotcha #1: the first `pnpm migrations` run reported "No schema
  changes, nothing to migrate 😴" — `schema-client.ts` re-exports the
  shared tables EXPLICITLY by name (that is how drizzle-kit discovers
  them) and `userGoals` was missing from the destructuring list. Added
  it → the second run generated `0008_typical_shiva.sql`.
- The running `next dev` backend self-applied the server migration on
  hot-reload (`user_goals` present in `apps/next/data/mentat.db`,
  `__drizzle_migrations` row dated today) — no manual restart needed.

### 2. Two-way sync (the stage-0021 `foods` precedent, verbatim)

- `apps/expo/src/data/local.ts` — `TableName` union += `"goals"`;
  new section "User goals (stage 0026)": `getGoals(userId)` (row or
  null — the row is created LAZILY on the first saved edit, so no
  phantom rows) and `saveGoals(userId, patch)` (update-with-fresh-
  `updatedAt` when the row exists; insert with the schema-default
  constants for omitted limit fields when it doesn't; outbox op on
  every write).
- `apps/expo/src/data/sync.ts` — `goals` key in the push payload
  (upserts + deletes), outbox-op routing (`op.table === "goals"`),
  pull-replace: `tx.delete(userGoals).where(userId)` + insert
  `data.goals ?? []` inside the same transaction as every other table
  (the stage-0019 fresh-ops check above it already protects the
  not-yet-pushed local write).
- `apps/expo/src/api/client.ts` — `SyncData.goals: UserGoals[]`,
  `SyncPayload.upserts.goals` / `deletes.goals`.
- `apps/next/app/api/sync/route.ts` — `goalRow` zod schema
  (`targetWeightKg: z.number().nullable()`, the three limits
  `z.number().int()`, `kcalMax: z.number().int()`), Body defaults
  (`goals: []` keeps payloads from pre-0026 clients valid), LWW-by-
  `updatedAt` upsert loop + delete branch + `applied.goals` counter.
- `apps/next/app/api/sync/all/route.ts` — `goals` select in the
  full-state response.

### 3. UI — the real summary card (health-analytics.tsx)

- Deleted: `DEMO_PRODUCTS`, `DemoProductRow` (the reference's demo
  content + its share-bar springs), the demo i18n keys, the now-
  unused `withDelay` import and the four demo lucide icons.
- New `GoalsRow` / `GoalsSaveInput` types + `Actions.onSaveGoals`
  (the pattern stays self-contained — the thin screen maps the
  drizzle row and does the write).
- `GOALS_DEFAULTS` — the schema defaults shown while the user has
  never saved a goals row.
- Palette additions: `emerald` / `rose` + tint variants (the
  medication-reminders emeraldTint idiom, mirrored for rose).
- New sub-components:
  - `StatusChip` — the «в норме» / «выше нормы» pill (tinted
    background + coloured 11 px label);
  - `MetricIconChip` — the demo section's 42 dp tinted square, now
    tinted with the metric's own line colour (`Weight` /
    `HeartPulse` / `Gauge` lucide icons, verified present in the
    installed lucide-react-native 1.90.0);
  - `GoalEditForm` — the row-expand edit (the «Мои продукты» idiom,
    comma-tolerant `parseNum`): one numeric field for weight / pulse,
    two side-by-side for BP; «Сохранить» (accent) / «Отмена»; an
    EMPTY weight field saves NULL (clears the goal); invalid limit
    fields make the save a no-op (the app idiom);
  - `SummaryCard` — title "Сводка за период" + three rows separated
    by gridLine hairlines:
    - **Weight**: "89,6 → 88,6" (the period's first → last
      measurement) + Δ pill (loss = emerald, gain = rose, the app's
      down/up semantics) + the tappable goal line ("Цель: N кг · до
      цели M кг" / "Цель достигнута" / "Цель не задана");
    - **BP**: mean + peak ("ср. 125/81 · пик 133/87") + the tappable
      norm line ("Норма: ≤130 / ≤85") + the status chip against the
      MEAN;
    - **Pulse**: the same shape ("ср. 66 · пик 76" / "Норма: ≤80").
    All numbers are computed from the SAME `ChartsData` the chart
    draws (`data.periods[period]`) — zero extra queries; a metric
    without measurements in the period degrades gracefully ("—"
    value, no chip, the goal / norm line stays editable).
- Main component: `goals` prop + `editingGoal` state
  (`null | "weight" | "bp" | "pulse"`) + the save handler
  (`onSaveGoals` → collapse the form → the «Сохранено» toast, the
  food-library handleSave idiom with the existing
  `health_toast_saved` key).
- Thin screen `health/charts.tsx`: a `["goals", user.id]` react-query
  read + `onSaveGoals` wiring (`saveGoals` local-first write +
  `qc.invalidateQueries()`, the foods-screen idiom).

### 4. i18n (ru + en)

- +19 keys: `charts_summary_title`, `charts_sum_bp`, `charts_sum_avg`,
  `charts_sum_peak`, `charts_sum_in_norm`, `charts_sum_above_norm`,
  `charts_sum_norm`, `charts_sum_goal`, `charts_sum_to_goal`,
  `charts_sum_goal_reached`, `charts_sum_goal_unset`,
  `charts_sum_edit_weight`, `charts_sum_edit_sys`,
  `charts_sum_edit_dia`, `charts_sum_edit_pulse`,
  `charts_sum_edit_weight_a11y`, `charts_sum_edit_bp_a11y`,
  `charts_sum_edit_pulse_a11y` (+ the existing `health_kg` unit key
  reused instead of a new `charts_unit_kg`).
- −8 dead demo keys: `charts_top_products`, `charts_see_all`,
  `charts_see_all_a11y`, `charts_sold`, `charts_cat_shoes`,
  `charts_cat_bags`, `charts_cat_apparel`, `charts_cat_accessories`.

### 5. Stage gate (so far)

- `pnpm --filter mentat-mobile typecheck` — exit 0 (after one fix:
  `on.onSaveGoals?.()` → `on?.onSaveGoals?.()`, `on` is optional).
- `pnpm --filter @mentat/db typecheck` — exit 0.
- `tsc --noEmit` in apps/next — exit 0.
- `npx eslint` on the six changed expo src files — exit 0
  (`npx expo lint` remains a no-op on this machine's Node v22.12.0 —
  the stage-0017/0024 precedent).
- APK rebuild in progress (the standard release-APK command from
  docs/OPS.md).

## Expected summary values (the user's real data, Dec 15–18)

- **Weight** (7/30/90D all show the same 4 measurements): first
  89.6 (Dec 15) → last 88.6 (Dec 18), Δ = **−1,0 кг** (emerald).
- **BP** (6 measurements): sys [113, 117, 132, 126, 133, 127] →
  mean 124.67 → "ср. **125**"; dia [71, 78, 86, 79, 87, 83] → mean
  80.67 → "**81**"; peak **133/87**; vs 130/85 → **«в норме»**
  (emerald).
- **Pulse** (6 measurements: [67, 66, 64, 64, 76, 61]): mean 66.33 →
  "ср. **66**"; peak **76**; vs ≤80 → **«в норме»**.

## Device pass (Galaxy A56, `R5GL33BX2PZ`, dark theme)

Release APK rebuilt (BUILD SUCCESSFUL 1m 46s), installed with
`adb install -r`. The local embedded migration `0008_typical_shiva`
created the `user_goals` table at boot (no error toast / crash).

1. **Navigation** — Health tab → «График» header button → the
   «Сводка здоровья» page. The bottom section is now the summary card
   ("Топ товары" / "See all" are gone from the accessibility tree
   AND the source).
2. **Weight row** (7D, the user's real Dec-15..18 data): "89,6 →
   88,6" + the emerald "−1,0 кг" Δ pill + "Цель не задана" (no goals
   row yet — the schema-default state) ✓ all matching the hand
   computation.
3. **BP row**: "ср. 125/81 · пик 133/87 · Норма: ≤130 / ≤85" + the
   emerald «в норме» chip (mean 124.67/80.67 ≤ 130/85) ✓.
4. **Pulse row**: "ср. 66 · пик 76 · Норма: ≤80" + «в норме»
   (mean 66.33 ≤ 80) ✓.
5. **Weight-goal edit**: tap "Цель не задана" → the row expands into
   the inline form (empty field + «Отмена»/«Сохранить») → "75" →
   save → the form collapses, the «Сохранено» toast fires, and the
   row shows "Цель: 75 кг · до цели 13,6 кг" (88.6 − 75 = 13.6) ✓.
   Gotcha #2: the FIRST save tap landed on the NUMERIC KEYBOARD
   (it covered the button at that scroll position and typed an extra
   "6" — field read "756"). Recovery: `mobile_fill_text` set the
   field to exactly "75", then ONE `keyevent 4` dismissed the IME
   (verified via `dumpsys input_method mInputShown=false`) and the
   save tap hit the button. Gotcha #3 (mine): a SECOND BACK after the
   keyboard was already gone was consumed by React Navigation and
   popped the charts page — after every keyboard-dismiss the screen
   state must be re-read before the next tap.
6. **BP status flip**: tap the norm line → two fields (130/85) →
   systolic "120" → save → "Норма: ≤120 / ≤85" + the chip flips to
   the rose «выше нормы» (mean systolic 124.67 > 120) while pulse
   stays «в норме» ✓.
7. **Pulse status flip**: norm line → "60" → save → "Норма: ≤60" +
   rose «выше нормы» (mean 66.33 > 60) ✓.
8. **Server sync**: after the sync cycle `apps/next/data/mentat.db`
   carries exactly ONE `user_goals` row for the user
   (forubz@gmail.com) with the edited values (target 75, bp 120/85,
   pulse 60, kcal_max 2100) — created_at = the first save,
   updated_at = the last one (LWW progression visible) ✓.
9. **Restore**: systolic back to 130 → chip back to «в норме»
   IMMEDIATELY (local re-render, no sync round-trip); pulse back to
   80 → same ✓. Final server row: 75 / 130 / 85 / 80 / 2100 ✓.
10. **Period switch**: «30 дней» and «90 дней» re-select + recompute
    the card (same data span → same values) ✓; the forms reopen
    PRE-FILLED with the persisted values ✓.
11. **Restart resilience**: `am force-stop` + relaunch → the summary
    card shows all persisted goals (local DB row survives) ✓.
12. **logcat**: clean (no FATAL / ReactNativeJS errors).

## Revision round (user request, 2026-12-18): affordance + app identity

### R1. The user asked for a gear button → decided AGAINST a page

The user proposed a gear button in the «Сводка здоровья» header opening
a dedicated targets page (form + save). On seeing the proposal the user
realised the inline editing already existed ("а, вот оно что") and
decided NO new page is needed — instead the tappable goal/norm lines
must VISUALLY signal that they open the edit form: "рядом с целью и
нормой сделать кнопку 'редактировать' (хватит одной иконки)".

Implementation: the lucide `Pencil` icon (13 dp, `pal.muted`,
strokeWidth 2.2) at the end of each tappable line in the summary card
— the weight goal line (its `GPressable` became a row layout), the BP
norm line and the pulse norm line (their `GPressable`s were already
row layouts, `alignItems: "center"` added). The icon is part of the
existing tap target (not a separate button); the rows already carry
the "Изменить …" accessibility labels. No i18n, no server, no new
screen.

### R2. The proper app icon (user request)

The app still carried the Expo template icon (blue Expo logo). The
user provided the brand SVG ("Mentat with tablet" — a robed analyst
holding a tablet, 512 viewBox, black fill) and asked for it in green
on a dark background: "фон тёмный, типа как у нас в приложении
стандартный фон у тёмной схемы, а силуэт бери изумрудный".

Design decision: background `#000000` (the app's most common dark
`pageBg` — health-analytics / fitness-today / calendar-agenda /
transaction-history) + silhouette `#10B981` (the emerald already used
by the summary card's «в норме» chip).

Pipeline (Inkscape 1.1.2 headless render + ImageMagick compose;
`rsvg-convert`/cairosvg absent, `convert` + `inkscape` present):

- SVG variants generated from the source (Python): `emerald.svg`
  (silhouette only, full scale), `white.svg` (silhouette only, for
  the monochrome layer), `icon-bg-emerald.svg` (black square +
  silhouette at 80% about the canvas centre), `icon-source.svg`
  (= the last two, with title/desc → saved to the repo as
  `assets/images/icon.svg`, the reproducible source).
- Compositions (the silhouette content spans ~92% of the 512
  viewBox, so the scale factors account for that):
  - **legacy square** (`assets/images/icon.png` 1024² + mipmap
    `ic_launcher*.webp` 48/72/96/144/192): black + silhouette at
    80% (~74% of the canvas — safe under any launcher mask);
  - **adaptive foreground** (`android-icon-foreground.png` 1024² +
    mipmap layers 108/162/216/324/432): emerald silhouette at 66% of
    the 108dp canvas (the adaptive safe zone) on transparent;
  - **adaptive background**: solid `#000000` tiles;
  - **monochrome layer** (Android 13 themed icons): WHITE silhouette
    at 66% on transparent — the launcher tints it itself;
  - **favicon** 48²: the legacy composition.
- Verified by pixel sampling (PIL): icon.png = 82% black + 17%
  emerald, foreground = emerald on transparent, favicon readable at
  48 px.

Wiring: `app.json` → `android.adaptiveIcon.backgroundColor`
`#E6F4FE` → `#000000`; `android/app/src/main/res/values/colors.xml` →
`splashscreen_background` `#208AEF` → `#000000` (+ the dead
`iconBackground` color → `#000000` for consistency). The
`mipmap-anydpi-v26/ic_launcher*.xml` declarations were already wired
to the mipmap layers — untouched.

### R3. The splash (user request: "сплэш тоже надо модифицировать")

`drawable-{m,h,xh,xxh,xxxh}dpi/splashscreen_logo.png`
(288/432/576/864/1152²) replaced with the emerald silhouette on
transparent at the same sizes; `assets/images/splash-icon.png`
(Expo source) → the 512² version; `app.json` → `expo-splash-screen`
`backgroundColor` `#208AEF` → `#000000`. The pre-API-26 fallback
`drawable/ic_launcher_background.xml` references
`@color/splashscreen_background` + `@drawable/splashscreen_logo` —
picked up the new look automatically.

### R4. The auth pages' brand mark (user request)

The sign-in / sign-up pages carried the Expo template's "app mark":
a blue (#2563EB) rounded chip with a white 2×2-squares path
("M4 4h7v7H4z…" — the "крестик" the user saw). Replaced with the
Mentat mark: the same emerald-on-black composition as the launcher
icon, as a NEW shared component `src/components/mentat-mark.tsx`
(`MentatMark({ size })` — the single source of the 3.7KB path data;
the auth pair already duplicates the Apple/Google logo paths but a
4KB blob ×2 was the deciding argument).

- `sign-in.tsx`: the 56×56 brand chip → `backgroundColor: "#000000"`,
  `shadowColor: "#000000"` (was the blue ACCENT glow), top highlight
  kept (`tint(ON_ACCENT, 0.35)` = white 35% reads on black too),
  `<MentatMark size={38} />`.
- `sign-up.tsx`: the 36×36 top-bar chip → same treatment,
  `<MentatMark size={24} />`.
- The blue ACCENT stays on the submit buttons / links — only the
  brand mark changed.

## Device pass (revision)

Release APK rebuilt (BUILD SUCCESSFUL 1m 47s; `optimizeReleaseResources`
+ `lintVital` ran → the new res are in the package), installed with
`adb install -r` on the A56 (dark theme).

1. **Splash** — force-stop + `am start` + a fast screencap loop (8
   frames @400ms). Frame 1 = 94% black + the emerald figure in the
   centre band (20.6% emerald in the middle 60%×32% zone) = the new
   black + emerald splash; frames 2–8 = app content (the splash hides
   in ~0.4–0.8s once auth/theme are ready). The blue `#208AEF` + Expo
   logo are gone.
2. **Launcher icon** — two independent proofs:
   - APK contents: the new AGP stores res files under HASHED names
     (`res/-6.webp`…), so the icon files were identified by pixel
     signature instead — ALL 25 expected files present with the right
     composition: legacy `ic_launcher`/`round` (black 72–75% + emerald
     11–12%) at 96/144/192 (48/72 below the scan threshold but
     generated the same way), adaptive foreground (emerald 13–15% on
     transparent) at 108/162/216/324/432, solid-black background
     tiles at all five densities, white-on-transparent monochrome
     layers at all five densities.
   - Rendered icon: the SystemUI recents view reliably draws the
     launcher icon — the app card's icon (62×62px emerald figure on a
     black square, top-right of the screen) compared against our
     generated figure silhouette by mask IoU = **0.74** (a
     non-matching shape scores ~0.2–0.3 at this resolution).
3. **Session state (side observation)** — after the reinstall the app
   opened on the SIGN-IN page: the previous session token was dead
   (server `sessions` table still held the yesterday row, but the app
   side rejected it → the stage-0022 401→sign-in path). This gave a
   free end-to-end test of the auth pages (below). Re-login via
   "Sign up with Google" (the native Google account was auto-resolved
   on the device, no picker interaction needed) created session
   `01a28937` server-side at 12:54:38 and the app pulled ALL data
   back: home shows the user's real 4 tasks + 998 kcal, and the
   summary card shows "Цель: 75 кг · до цели 13,6 кг" — the
   server-side `user_goals` row (75/130/85/80/2100) survived and was
   restored by the sync pull.
4. **Sign-in page mark** — `SvgView label="Mentat" at=93,286
   size=107x107` in the element tree (our `MentatMark` a11y label);
   pixel check: 712 emerald px in a 94×94 cluster at the top-left
   (exactly where the 56dp chip sits) with IoU **0.76** vs our figure
   + 46% black in the chip region (the blue ACCENT chip is gone).
5. **Sign-up page mark** — top-bar chip `ImageView label="App logo"
   at=619,135 size=101x101` containing `SvgView label="Mentat"
   at=636,153 size=67x68` (24dp ✓); pixel check: 1074 emerald px in
   a 58×60 cluster inside a black chip (38% black in the region).
6. **Pencil affordance in the summary card** — the pencil is drawn in
   `pal.muted` (#8E8E93), so it was located by gray-pixel density in
   the zone right after each line's text (the control zone's gray
   density was 0.9%): the weight goal line's blob (34×33px fill 33%
   at x=741, right after "Цель: 75 кг · до цели 13,6 кг" ending at
   x=726), the BP norm line's blob (at x=975, right after "Норма:
   ≤130 / ≤85"), the pulse norm line's blob (33×34px fill 33% at
   x=736, right after "Норма: ≤80"). All three at their computed
   positions. The tap-to-expand behaviour is unchanged (the pressable
   targets are the same ones verified in the first device pass).
7. **logcat** — clean (no FATAL / ReactNativeJS errors).

## Stage gate (final, incl. revision)

- `pnpm --filter mentat-mobile typecheck` — exit 0.
- `pnpm --filter @mentat/db typecheck` — exit 0 (unchanged).
- `tsc --noEmit` in apps/next — exit 0 (unchanged).
- `npx eslint` on the changed/added expo src files
  (`health-analytics.tsx`, `sign-in.tsx`, `sign-up.tsx`,
  `mentat-mark.tsx`, the stage-1 six) — exit 0.
- Device pass — all green (both passes) → all acceptance criteria in
  task.md pass → status `done`.

## Revision round 2 (user request, 2026-12-18)

"давай иконку у приложения оставим, она в целом рабоче выглядит. а
вот на страницах где она вставляется — вообще её уберём. плюс немного
увеличим отступ сверху у выбора языка и темы на страницах
авторизации":

- The launcher icon / splash / icon assets are KEPT as-is.
- `sign-in.tsx` — the whole brand chip block (56×56 black chip +
  `MentatMark`) deleted; the login title + tagline become the first
  element (`enter(0)`, no `marginTop: 28`); the remaining `enter(i)`
  stagger indices renumbered down by one (0..6).
- `sign-up.tsx` — the top-bar chip (36×36 + `MentatMark`) deleted;
  the `{header}` slot (which carries `<AuthControls/>` from
  `register.tsx`) now sits directly in the top-bar row next to the
  Back button.
- `src/components/mentat-mark.tsx` — deleted (no references left).
- The auth pages' language/theme controls get +12 dp of breathing
  room under the status bar: `AuthHeader` (login + forgot-password)
  `paddingTop: insets.top` → `insets.top + 12`; sign-up's top bar
  moves down by the same amount via its ScrollView padding
  (`insets.top + 8` → `insets.top + 20`). Forgot-password checked:
  its back button is top-LEFT and the pills top-RIGHT — no overlap
  at the new offset.

### Gate (revision 2)

- `pnpm --filter mentat-mobile typecheck` — exit 0.
- `npx eslint` on `sign-in.tsx`, `sign-up.tsx`, `auth-header.tsx` —
  exit 0.

### Device pass (revision 2)

Release APK rebuilt (BUILD SUCCESSFUL 1m 33s, JS-only change),
installed with `adb install -r` on the A56.

Side observation first: after this reinstall the app again opened on
the SIGN-IN page. Server forensics: the Google session from the
revision-1 device pass (`01a28937`, created 12:54:38) was GONE from
the `sessions` table — deleted by explicit-revocation semantics
(`revokeSession` via `POST /api/auth/logout`, which the app calls
only from the Settings «Выйти» button → the user evidently logged out
themselves after the device pass, presumably to look at the auth
pages). The app-side state (sign-in screen, no local token) is
consistent with that; nothing is broken. (The morning incident was
different: the local SecureStore token was simply absent after the
reinstall while the server session row survived — no logout call had
happened.)

1. **Sign-in** — `Вход в Ментат` is the FIRST element (y=259) with NO
   `SvgView "Mentat"` / chip in the accessibility tree; pixel check of
   the old chip zone (x80–220, y280–400): **0 emerald px** (was ~712
   with the mark) — the mark is gone, and the template cross was NOT
   restored either. The language/theme pills moved from y=101 to
   y=135 = the +12 dp breathing room under the status bar ✓.
2. **Sign-up** — the top bar has NO `App logo` chip / `SvgView
   "Mentat"`; the Back button (y=130→163) and the language/theme
   controls (y=141→174) both moved down by exactly +12 dp, the «Имя»
   field with them (y=562→595) ✓.
3. **Re-login** — «Sign up with Google» auto-resolved the device's
   Google account again (no picker interaction) → home restored with
   the user's real data; the summary card shows "Цель: 75 кг · до
   цели 13,6 кг" (the server-side goals row pulled back) ✓.
4. **logcat** — clean (no FATAL / ReactNativeJS errors).
