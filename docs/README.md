# Mentat — Project Documentation

Mentat is a personal life-tracker (MVP Lite): tasks, money, food, with AI-assisted
text/voice input. Two clients (web + Android) share one backend and one schema.

All documentation is written in **English**.

## Repository layout

```
mentat/
├── apps/
│   ├── next/          # Next.js: web UI + Hono API (auth, CRUD, AI, sync)
│   └── expo/          # Expo / React Native: Android app (offline-first)
├── packages/
│   ├── db/            # shared Drizzle/SQLite schema, Zod schemas, UUIDv7
│   ├── ai/            # Vercel AI SDK: phrase parsing, transcription
│   └── tsconfig/      # shared TypeScript config
└── docs/              # this folder
```

## Stage-based workflow

All work is tracked as **stages** in `docs/stages/`. One folder per stage,
named `NNNN-short-slug` (zero-padded 4-digit number, English slug):

```
docs/stages/
├── _template/          # copy this folder to create a new stage
│   ├── task.md         # 1. goal, scope, plan — written BEFORE starting
│   ├── log.md          # 2. live execution log — updated while working
│   └── summary.md      # 3. final report — how exactly what was done
└── 0001-mvp-lite/
```

The cycle:

1. **Plan** — copy `_template` → `NNNN-slug`, fill in `task.md` (goal / scope /
   plan / acceptance criteria). Register the stage in the index below with
   status `in progress`.
2. **Execute** — work the stage. Keep `log.md` current: what was done, key
   decisions, gotchas. Factual and reproducible: commands, file paths, versions.
3. **Report** — write `summary.md` (what was done and how, verification,
   hand-offs). Set the stage status to `done` in the index.

`OPS.md` (next to this file) is the **living operations runbook**: how to run
the backend, rebuild the APK, environment variables, toolchain locations.
Update it whenever something operational changes.

## Stage index

| Stage | Title | Status | Completed |
|---|---|---|---|
| [0001-mvp-lite](stages/0001-mvp-lite/task.md) | MVP Lite PoC: monorepo, backend, web UI, Android app on a real device | done | 2026-12-11 |
| [0002-theming-auth-patterns](stages/0002-theming-auth-patterns/task.md) | Light/dark theming (both clients), gluestack pattern auth screens, forgot-password flow | done | 2026-12-11 |
| [0003-settings-pattern-auth-header](stages/0003-settings-pattern-auth-header/task.md) | gluestack Settings pattern (mobile), language/theme header on auth screens (web + mobile) | done | 2026-12-11 |
| [0004-food-nutrition-pattern](stages/0004-food-nutrition-pattern/task.md) | Food tab rebuilt on the gluestack "Nutrition log" reference (reconstructed from the live preview; sample data; old CRUD removed) | done | 2026-12-11 |
| [0005-money-transaction-pattern](stages/0005-money-transaction-pattern/task.md) | Money tab rebuilt on the gluestack "Transaction history" reference (reconstructed from the live preview; sample data; old CRUD removed) | done | 2026-12-12 |
| [0006-food-real-data](stages/0006-food-real-data/task.md) | Food page on real data: name + grams with AI-estimated values, offline-first sync; keyboard-aware add sheet with tag-cloud recents; tap = animated inline row edit | done | 2026-12-12 |
| [0007-tasks-calendar-health](stages/0007-tasks-calendar-health/task.md) | Tasks tab rebuilt on the gluestack "Calendar agenda" reference + new Health tab (between Money and Food) on the "Fitness today" reference; both reconstructed from live previews (Pro, no code); sample data; web untouched | done | 2026-12-12 |
| [0008-food-estimate-quality](stages/0008-food-estimate-quality/task.md) | AI food estimate fix: step-by-step decomposition prompt (per-100 g table anchors + Atwater check) + consistency guard; "Бутерброд с паштетом" 40 g no longer over-estimates (131 → ~88–96 kcal); user's stored row corrected; **optimistic add** — the add sheet closes instantly, a pending row (spinner + "P – C – F –") shows until the estimate lands; **optimistic edit** — the inline form closes instantly, name/grams update at once, kcal spins until the re-estimate lands ("Обновлено" toast; rollback + error toast on failure; a non-catalogue rename now re-estimates) (both device-verified incl. double-submit guard fixes) | done | 2026-12-13 |
| [0009-health-medication-reminders](stages/0009-health-medication-reminders/task.md) | Health tab rebuilt on the gluestack "Medication reminders" reference (Pro screen, reconstructed from the live preview in both themes; hero card with progress ring + week bars, out-of-stock banner, next-dose card, 3 time-of-day sections with taken/skipped/pending rows, Refills, This week; mark-as-taken stateful like the reference; unwired actions → "coming soon"); sample data; fitness-today.tsx kept but unused; web untouched | done | 2026-12-14 |
| [0010-gigaam-voice-input](stages/0010-gigaam-voice-input/task.md) | Local streaming ASR on GigaAM-v4-rnnt (renamed `/var/www/giagaam` → `/var/www/gigaam`); Python ASR server (WS, port 8100) started together with the backend via a new `@mentat/asr` turbo package; global mic button at the right edge of the bottom tab bar streams PCM16 16 kHz to the server, live transcript streams into the user bubble of the full-screen AI chat screen (gluestack "ai-chat" pattern, restored from the preview bundle) with the LLM's confirm reply (actions card + Confirm/Cancel); "Подтверждать действия" setting (ON = chat confirm flow, OFF = auto-apply + top toast); old home "Голос" button removed | done | 2026-12-14 |
| [0011-health-real-data](stages/0011-health-real-data/task.md) | Health tab on real data: BP (sys/dia) + pulse morning and before sleep, weight morning, user-managed medication regimen (add/edit/delete, slot + planned time) with taken/not-taken dose tracking; Food-style 7-day strip; "late evening" rule (before 06:00 local the previous day's evening + bedtime stay editable); new `meds` + `health_entries` tables synced both ways; final vitals UI after 3 rounds of user feedback (one-line inline forms; a saved row shows the plain value on the greenish tint and is final — taps do nothing, no green border; weight delta vs. the previous measurement, red ▲ / green ▼); stage-0009 screen reworked in place; web UI untouched (sync API only) | done | 2026-12-15 |
| [0012-day-rollover](stages/0012-day-rollover/task.md) | Midnight day rollover: the app's "today" (Home "Сегодня" card, Health + Food 7-day windows) flips to the new local day at 00:00 without a restart — new `useToday()` hook (timeout to the next local midnight + `AppState → active` re-check for frozen background timers) wired into Home/Health/Food as the window anchor + memo dep; Home kcal filter now local-day based (was UTC `slice(0,10)`); live-flip device-verified via a temporary test build | done | 2026-12-15 |
| [0013-health-med-grouping](stages/0013-health-med-grouping/task.md) | Health tab medication rework: all meds of one time window in ONE card with ONE checkbox (group taken = every med of the slot has a dose event; checking logs one event per med, unchecking removes all) on the recorded-vital emeraldTint when taken; dose icons instead of "N capsules" text (multiple icons for multiple units, half / quarter icons for fractions — `meds.qty` integer → real, data-preserving migrations both lineages, server zod relaxed); "Добавить препарат" + tap-to-edit moved behind a page-level edit mode (header "Редактировать" ↔ "Готово"); planned-time chips + the form's time field dropped (slot defaults auto-assigned); vital-input placeholders removed; row padding / icon size aligned with the vital rows; device pass incl. user's real fractional regimen + group-checkbox marking + sync verification | done | 2026-12-15 |
| [0014-money-real-data](stages/0014-money-real-data/task.md) | Money tab on real data: category-aware transaction list on real `money_entries` (month stats + category chips + search + tabs + day groups, all computed from rows), add flow ("+" → sheet: name / amount / expense-income / category / note, local-first; date = today, backdating via voice), edit + delete (two-tap confirm) from the expanded row card; `money_entries` gains `category` (5-value enum, default 'other') + `note` (nullable) with migrations in both lineages + sync/web-API defaults for pre-0014 payloads; LLM phrase parser classifies money categories (shown on the AI confirm card); ru/en × dark/light device pass incl. full add/edit/delete cycle on the Galaxy A56 + server-DB sync verification; web UI untouched | done | 2026-12-15 |
| [0015-settings-pickers](stages/0015-settings-pickers/task.md) | Settings pickers: new "Валюта/Currency" row (₽/€/$, display-only — symbol + formatting, no FX conversion) below the Language row; both language and currency now chosen from a reusable list-based bottom sheet (SelectionSheet on the app's Overlay+spring+pan-to-dismiss idiom) instead of the tap-to-toggle; device-local SecureStore currency (usd default, same convention as locale/theme); Money tab + Home "Сегодня" card format amounts in the selected currency; device pass on the Galaxy A56 (formatting matrix en/ru × $/€/₽, persistence after restart) | done | 2026-12-15 |
| [0016-ai-health-vitals](stages/0016-ai-health-vitals/task.md) | AI health vitals (voice + text): fixes the 2026-12-15 incident where «запиши давление 113 на 71 и пульс 67» spoken to the mic came back as «Не удалось найти действия в фразе» — the stage-0010 parser schema only knew task/money/food, so the LLM had no action type for vitals and returned `{"actions":[]}`. New `health` ParsedAction member (kind bp/pulse/weight + numeric fields + optional morning/bedtime slot + decorative title) with rules in both locales; `applyActions` validates with the manual form's ranges and writes via the existing `logVital` (local + outbox → sync); out-of-range values rejected with the same validation toast as the manual form; voice confirm card (icon + "113/71 мм рт. ст. · Перед сном" detail line) + editable numeric fields in the text-input preview; default date+slot from wall-clock windows mirroring the Health tab's editing rules (06:00–14:59 → today's morning, 15:00–23:59 → today's bedtime, 00:00–05:59 → yesterday's bedtime — the "late evening" editable window), "вечером" → bedtime (the evening section has no vital rows); web AI input: health action reports a visible failure (no web Health tab/endpoint yet); LLM-verified through the live parse endpoint in both locales incl. the exact incident phrase; device E2E on the A56: today's vitals deleted from the server DB (local replica self-healed via the pull), APK rebuilt, the user re-spoke the same values → 3 health actions confirmed → rows in the Health tab «Утро» 4/4 (Вес 89,8 кг ▲0,2 / Давление 117/78 / Пульс 64) + server DB (note: GigaAM heard «89,8» as «89 и 8» — the LLM still resolved 89.8 kg); round 2 (same stage): the "В наличии" block rebuilt on the stage-0009 Refills card design — ALL tracked meds listed (the subtitle still counts the 3-week ones), supply bar as status (red empty = 0 left, amber = under a week, green full = a week or more, «Хватит до {date}» pill), the "Пополнить" button switches the block into inline editing (every row's count becomes an editable field, "Отмена"/"Сохранить" at the block's bottom; shared-supply write per med + one sync toast; green rows show "Хватит до {date}" right-side like the amber ones' "Заказать до {date}"), and a new `stock` ParsedAction for voice/text refills («Пополни Золофт на 28 таблеток» → add onto the supply, «Установи количество таблеток у Золофт равное 29» → set) with ASR-tolerant name matching against the regimen (`setMedStockByName` local-first write); LLM-verified both scenarios through the live parse endpoint on the production RULES_EN path | in progress | 2026-12-16 |
| [0017-health-charts](stages/0017-health-charts/task.md) | Health charts page: the ChartLine button in the Health tab header opens a new screen reconstructed from the gluestack "Analytics dashboard" reference (live preview + its Metro JS bundle, as in stages 0004/0005/0007/0009/0010) on real `health_entries` data — hand-drawn react-native-svg charts (smooth line + per-metric gradient area, multi-line drag-to-inspect tooltip), spring segmented control labeled «7 дней / 30 дней / 90 дней», a single row of four coloured legend chips (weight / systolic / diastolic / pulse) MULTI-selecting metrics onto a shared date axis with the values labelled on the chart, all original animations; no new dependencies. User-feedback rounds: the page lives inside the Health tab's nested Stack so the attached bottom tab bar stays visible (tapping «Здоровье» returns to the Health tab's main page via explicit `useSegments()` + `router.dismissTo()` handling in the custom tab bar — React Navigation's tab re-tap is a no-op), the header got a back arrow + «Сводка здоровья» title (eyebrow, live badge and bell removed), and the headline number / delta badge / dashed previous-period line were removed in favour of on-chart value labels | done | 2026-12-16 |
