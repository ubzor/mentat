# Stage 0010 — Execution Log

> Live log. Append while working: what was done, key decisions, gotchas.
> Keep it factual and reproducible: commands, file paths, versions, results.

## 2026-12-14

- Stage created (`task.md` above); registered in the index of `docs/README.md`
  as `in progress`.

### Directory rename + venv repair

- `mv /var/www/giagaam /var/www/gigaam`. Nothing in the mentat repo or in
  `~/.config` referenced the old path (verified by grep before moving); no
  processes had files open in the directory (`lsof +D`).
- The `.venv` carries absolute paths that had to be fixed by hand:
  - `site-packages/__editable___gigaam_1_0_0_finder.py` (PEP 660 editable
    finder pointing into the source tree) — `sed -i 's|/var/www/giagaam|/var/www/gigaam|g'`
  - shebangs of all console scripts in `.venv/bin/*` (pip, f2py, torchrun, …)
    — first-line `sed`
  - `VIRTUAL_ENV=` in `.venv/bin/activate{,.csh,.fish}` / `Activate.ps1`
- Verification: `.venv/bin/python -c "import gigaam; print(gigaam.__file__)"`
  → `/var/www/gigaam/gigaam/__init__.py`; `pip show gigaam` OK; leftover
  "giagaam" hits are only stale `.pyc` caches inside sympy (sources clean).
- Regression check: `run_asr.py example.wav` → correct Russian
  transcription (Lermontov), model falls back to CPU as before.

### ASR server (`/var/www/gigaam/asr_server.py`)

- New file. FastAPI + uvicorn (installed into the GigaAM venv:
  `pip install fastapi "uvicorn[standard]"` → fastapi 0.162.5, uvicorn
  0.54.0, websockets 16.1.1).
- Loads `v4_rnnt` via `gigaam.load_model("v4_rnnt", streaming=True,
  future_context_ms=160, device="cpu", fp16_encoder=False)` at startup
  (model ready in ~5 s; `fp16_encoder=False` on CPU).
- `WS /stream?token=<mentat session token>`: token verified by calling
  `GET {ASR_BACKEND_URL}/api/me` with the Bearer token (reuses the existing
  session-table auth, no new secret). Binary frames = PCM16 LE mono;
  converted to float32, fed to `stream.transcribe_partial()` (dual-head
  model → takes the `e2e` head). Newly published text deltas are
  accumulated; `{"type":"partial","text":…}` sent whenever the
  accumulated text changes. `{"type":"end"}` or client disconnect →
  `flush()` → `{"type":"final","text":…}`.
- One stream at a time (`SESSIONS` counter); concurrent caller gets
  `{"type":"error","message":"busy"}` and close code 4500. Unauthorized →
  close code 4401.
- Optional client message `{"type":"start","sampleRate":N}`: if N ≠ 16000
  a stateful `torchaudio.transforms.Resample` is attached to the session.
- `GET /health` → `{status, model, context_ms, device}`.
- Env knobs (defaults in the file): `ASR_HOST=0.0.0.0`, `ASR_PORT=8100`,
  `ASR_MODEL=v4_rnnt`, `ASR_CONTEXT_MS=160`, `ASR_BACKEND_URL=
  http://127.0.0.1:3000`, `ASR_MAX_SECONDS=600`.

### Server-level tests (WS client scripts in /tmp/opencode/)

- `asr_ws_test.py` (realtime pacing, 1 s PCM16 chunks): ready → 12
  progressive partials → final. Full text matches the known-good
  `run_asr.py` output for `example.wav` (11.3 s of Lermontov).
- `asr_bench.py` (all chunks sent at once): **inference RTF = 0.21** on CPU
  (8 cores) — 11.3 s of audio processed in 2.42 s. No fallback to
  640 ms context or `v4_ctc` needed; `v4_rnnt @ 160 ms` confirmed as the
  default.

### Startup integration (`packages/asr`)

- New workspace package `@mentat/asr` (`packages/asr/package.json`,
  `scripts/start.sh`): resolves `GIGAAM_HOME` (default `/var/www/gigaam`)
  and `exec`s `$GIGAAM_HOME/.venv/bin/python $GIGAAM_HOME/asr_server.py`.
- Turbo picks it up automatically (`pnpm-workspace.yaml` globs `packages/*`;
  `dev` task is `persistent`). Verified: with everything stopped,
  `pnpm dev` at the repo root brings up Next.js (3000) **and** the ASR
  server (8100) — turbo log shows `@mentat/asr:dev` running the Python
  server; both endpoints answer within ~4 s.

### Backend (Next.js)

- New route `apps/next/app/api/ai/asr/route.ts`: authenticated
  `GET /api/ai/asr` → `{ url: ASR_PUBLIC_URL }`; probes
  `ASR_INTERNAL_URL/health` (2 s timeout) and returns `503
  asr_unavailable` while the ASR server is down, `503
  asr_not_configured` when the env var is missing.
- `.env.local` / `.env.example`: added `ASR_PUBLIC_URL=
  ws://10.93.0.89:8100`, `ASR_INTERNAL_URL=http://127.0.0.1:8100` (+
  documented Python-side knobs in `.env.example`).
- Verified live: no token → 401; demo token → `{"url":"ws://10.93.0.89:8100"}`.
- Decision: the app talks to the ASR server **directly** over WebSocket —
  this Next.js version's route handlers only support plain HTTP methods
  (no upgrade hijacking), and a Node WS proxy would just add latency.
  Auth is preserved: the app first fetches the URL from an authenticated
  backend endpoint and the ASR server verifies the session token via
  `/api/me`.

### App (Expo)

- `src/data/query-client.ts` — QueryClient singleton moved out of
  `app/_layout.tsx` (engine code needs `invalidateQueries()` outside of
  React); root layout now imports it.
- `src/data/actions.ts` — `applyActions(userId, actions)` extracted from
  `AiInput.confirm` (task/money/food local writes + outbox), shared by the
  text input and the voice flow.
- `src/store/voice.ts` — zustand store: `status`
  (idle/connecting/listening/processing/preview), `transcript`, `actions`,
  `errorKey`/`errorDetail` (i18n keys, rendered by React side).
- `src/lib/voice-engine.ts` — imperative controller (non-React):
  - `attachVoiceStream(stream)` binds the recorder created by
    `<VoiceInput/>`;
  - `pushAudioBuffer(buffer)` forwards each PCM16 buffer as a binary WS
    frame while `status === "listening"`;
  - `toggleVoice()` (tab-bar button handler): idle → start,
    connecting/listening → stop;
  - start: mic permission → `api.aiAsrUrl(token)` →
    `new WebSocket("<url>/stream?token=…")` → on open:
    `stream.start()` (16 kHz mono int16) + `{"type":"start","sampleRate":…}`
    → `listening`;
  - server messages: `partial` → store, `final` → close socket →
    auto `api.aiParse(text, token)` (the LLM step) → `preview` (or
    `ai_empty`), `error` → busy/generic;
  - `confirmVoiceActions(edited)` → `applyActions` + query invalidation +
    reset; `cancelVoice()` → reset.
- `src/components/voice-input.tsx` — owns
  `useAudioStream({sampleRate:16000, channels:1, encoding:"int16",
  onBuffer: pushAudioBuffer})` (expo-audio SDK 58 real-time PCM capture)
  and renders the overlay above the tab bar (absolute,
  `bottom: 57 + insets.bottom`): connecting text / live transcript + stop
  button / "processing" / final text + actions preview; plus a red error
  banner when `status === "idle"` and `errorKey` is set.
- `src/components/actions-preview.tsx` — editable actions preview +
  confirm/cancel extracted from `ai-input.tsx` (keeps edited values in
  local state, passes them to `onConfirm`).
- `src/components/ai-input.tsx` — mic button, recorder and
  `stopAndTranscribe` removed (global mic replaces them); now text field +
  parse + shared `ActionsPreview` + `applyActions`.
- `src/app/(tabs)/_layout.tsx` — custom tab bar via the `tabBar` **navigator
  prop** (expo-router 58 API: `tabBar` is not a screen option; items are
  switched with `navigateToTab(route.key)`; safe-area insets arrive in the
  props; the bar reports its height through
  `BottomTabBarHeightCallbackContext` so scenes reserve space). Layout: the
  six standard tabs + a round microphone button at the **right edge**
  (lucide `Mic`, 46 dp, accent-blue background `#2563EB` light / `#5182EF`
  dark, red `#DC2626` while a voice session is live). `<VoiceInput/>`
  rendered as a sibling of `<Tabs/>`.
- `src/api/client.ts` — `aiAsrUrl(token)` → `GET /api/ai/asr`.
- `src/i18n/translations.ts` — removed unused `listen`/`recording`; added
  `voice_mic`, `voice_connecting`, `voice_listening`, `voice_wait`,
  `voice_processing`, `voice_empty`, `asr_unavailable`,
  `asr_not_configured`, `ai_busy` (ru + en).

### Verification

- `npx tsc --noEmit` (expo) → clean; `npx expo lint` → clean (after
  removing an unused `View` import); `npx tsc --noEmit` (next) → clean.
- Release APK (arm64-only, `EXPO_PUBLIC_SERVER_URL=http://10.93.0.89:3000`
  `./gradlew assembleRelease -PreactNativeArchitectures=arm64-v8a`) built in
  1 m 46 s; installed on the Galaxy A56 (`adb install -r`).
- Device E2E (mobile-mcp, accessibility tree):
  - home tab shows the text input **without** the old "Голос" button;
  - tab bar shows all six tabs + `label="voice input"` at the right edge
    (x≈939..1069 of 1080);
  - tap mic → system permission dialog ("Allow Mentat to record audio?") →
    "While using the app" → overlay with "Слушаю…" + "Говорите…" + "Стоп"
    (banner bottom y=2101 vs tab bar top y=2152 — no overlap);
  - server log: `WebSocket /stream?token=…` from the phone's LAN IP
    (10.93.0.77) accepted, token verified against the backend
    (`GET /api/me 200`), `session started`;
  - the user then spoke into the phone for ~11.6 s and toggled the mic
    button to stop; server: `session finished (11.6 s audio): 'Так. Алло,
    алло, алло? Ага, супер. Да, вижу.'` — real-speech recognition works;
  - `POST /api/ai/parse 200 in 8.1s` (qwen3.8-27b) — the LLM step ran;
    phrase contained no actions → app shows "Не удалось найти действия в
    фразе" banner (correct `ai_empty` behavior).

### User feedback round 2 (2026-12-14 afternoon)

User confirmed streaming recognition works well ("стриминговое распознавание
голоса работает отлично") and requested three things: (1) failures
("nothing recognized", "no actions found in the text") must surface as
top-of-screen notifications — the same style as the food add/edit toasts;
(2) the food estimate treats entered amounts as DRY food (300 g гречка came
back as 1140 kcal ≈ dry groats) — everything the user enters is **cooked,
ready-to-eat** food; (3) no commits until asked.

**Top-of-screen toast bus (non-React code → gluestack toast):**

- `src/lib/notify.ts` — tiny zustand bus: `notify(key, detail?)` posts a
  request (i18n key, not localized text — the renderer localizes).
- `src/components/toast-bridge.tsx` — `<ToastBridge/>` subscribes to the bus
  and calls gluestack's `useGToast().show({ placement: "top", duration:
  3200, … })` with the same card style as the food pattern's
  `toastCard` (surface background, hairline border, `marginTop:
  insets.top + 4` to clear the status bar). Mounted once in the root
  layout inside `GluestackUIProvider` (which wraps `ToastProvider`).
- `src/lib/voice-engine.ts` — every failure path now calls `notify(…)`:
  `mic_unavailable` (permission denied / stream.start() threw),
  `asr_not_configured` / `asr_unavailable` (URL fetch failed, WS error,
  server gone mid-stream), `ai_busy` / `ai_error` (server `error` message),
  `voice_empty` (final text blank), `ai_empty` (LLM found no actions),
  `ai_not_configured` / `ai_error` (parse failed). The voice store
  (`src/store/voice.ts`) dropped `errorKey`/`errorDetail`/`setError`
  entirely (no longer needed); `src/components/voice-input.tsx` lost the
  inline red banner and now renders only while `status !== "idle"`.
- `src/components/ai-input.tsx` — the text-input path's inline red error
  line replaced with the same top toasts (`ai_empty`, `ai_error`,
  `ai_not_configured`).

**Cooked-food prompt fix (`packages/ai/src/index.ts`):**

- `ESTIMATE_RU/EN` (manual food add, `POST /api/ai/food-estimate`): added
  an explicit "the amount is the weight of the food in its COOKED,
  ready-to-eat state, NOT dry/raw ingredients" instruction plus
  ready-state reference values (cooked buckwheat 110 kcal/100 g vs 343
  dry; cooked rice 130 vs 350 dry; cooked chicken breast 165).
- `RULES_RU/EN` (phrase parsing, `POST /api/ai/parse`): food actions now
  must be estimated for the WHOLE eaten portion in its ready state, with
  the same ready-state anchors (the parse prompt previously had none —
  which made the model flip between per-100 g values and dry-ingredient
  values depending on the phrasing). Also: `title` must be the food name
  without the amount, phrased in the user's language (the model started
  returning English titles like "buckwheat" for Russian phrases).
- Verified live: `гречка, 300 г` via food-estimate → **309 kcal**
  (was 1140 before the fix); phrase "Добавь еду 300 г гречки и 100 г
  куриная котлета" → гречка **330 kcal** (≈110/100 g cooked) + котлета
  210 kcal, Russian titles, stable across 3 runs.

**Stop-while-connecting race (found during device testing):**

- Symptom: pressing the mic button to stop while the session was still
  `connecting` (WebSocket handshake in flight) left a live session the
  app could not stop — `stopVoice()` nulled the socket variable, but the
  already-created WebSocket's `onopen` fired afterwards and started the
  mic stream anyway; the server received silence for minutes
  (`session finished (64.5 s audio): ''`).
- Fix in `src/lib/voice-engine.ts`: a `sessionGen` counter. `startVoice()`
  captures the current generation when creating the socket; `stopVoice()`
  increments it (and now actually `close()`s an un-open socket so the
  server-side session releases). A late `onopen` sees the stale generation
  and drops the socket instead of starting the stream.
- Verified on device: start → stop after 0.4 s → server log
  `session finished (0.1 s audio): ''` (session released immediately).

**Re-verification (device E2E, mobile-mcp):**

- Text path: phrase with no actions ("Просто тестовый текст без
  действий") → top toast "Не удалось найти действия в фразе" at
  (200,249), gone after ~3.2 s (caught by 1.5 s-interval snapshots).
- Voice path: mic on → 4 s of silence → mic off → top toast "Ничего не
  удалось распознать" at (250,249), visible in two consecutive 1 s
  snapshots.
- `npx tsc --noEmit` (expo + next) clean, `npx expo lint` clean.
- Release APK rebuilt (1 m 54 s) and installed; user re-spoke the
  buckwheat phrase into the phone ("Добавь еду 300 г гречки и 100 г
  куриная котлета.") — recognized (8.2 s session), LLM parse executed
  (200 in 233 ms).

### pt.3 — «Подтверждать действия» setting + mic-button processing state

**Settings toggle:**

- New `src/store/settings.ts`: zustand store `{ready, voiceConfirm,
  setVoiceConfirm}` persisted in SecureStore under `mentat_voice_confirm`
  (default ON; explicit "0" disables). `loadSettings()` runs in the root
  layout's startup effect; first render is gated on `settingsReady`
  (mirrors the theme `ready` pattern — race-safe).
- `src/components/patterns/settings.tsx`: `SwitchRow` gained an optional
  `hint` line under the label; new first row in «Параметры» —
  «Подтверждать действия» (AudioLines icon, accent tint) wired to the
  store. Label/hint in `translations.ts` (ru/en).
- `src/app/(tabs)/settings.tsx` passes `voiceConfirm` +
  `setVoiceConfirm` from the store into the pattern.

**Auto mode (setting OFF), `src/lib/voice-engine.ts` `onFinal`:**

- When `voiceConfirm` is off the parsed actions are written immediately
  (`applyActions` + `invalidateQueries`) and the top toast `voice_added`
  («Добавлено: …») lists the action titles; status goes straight to
  idle. No overlay is rendered at all (`voice-input.tsx` early-returns
  when the setting is off). The text-input path is untouched.

**Mic button processing state (tab bar, `src/app/(tabs)/_layout.tsx`):**

- While `useVoice.status === "processing"` the mic button switches from
  the red "live" face to an accent-blue circle with a rotating spinner
  ring (34 px, 3 px white border, one transparent arc) and a centered
  lucide `X` (~13 px). `onPress` during processing cancels
  (`toggleVoice()` → `cancelProcessing()`); an LLM response arriving
  afterwards is dropped by the existing "superseded" check in
  `onFinal` — no extra flag needed.
- The spinner is Reanimated, not RN core `Animated`:
  `withRepeat(withTiming(360, {duration: 900, easing: Easing.linear}), -1)`
  on a shared value → `useAnimatedStyle`. Two gotchas: (1) reanimated v4
  types reject `easing: "linear"` (string) — use reanimated's own
  exported `Easing`; (2) RN core's `useRef(new Animated.Value(0)).current`
  trips the new `react-hooks/refs` lint rule (false positive for
  non-React refs) — another reason to stay on Reanimated (already used
  across the app).

**Verified (device, mobile-mcp, A56):**

- Toggle row visible in «Параметры» with the hint, default checked (ON).
- Flipped to OFF → app restarted (terminate + relaunch) → switch still
  unchecked: SecureStore persistence works.
- Mode OFF: mic tap → **no overlay** (only the red button in the tab
  bar); stop → session released cleanly. User's own live test in OFF
  mode («Добавь 10 огурцов») produced the top toast «Не удалось найти
  действия в фразе» without any popover — the LLM returned 0 actions for
  that short phrase (known qwen flakiness on borderline phrases), which
  is exactly the intended auto-mode behaviour.
- Mode ON regression: overlay «Слушаю…» + «Стоп» works in the new build;
  the user's confirmed voice preview wrote гречка **314 kcal / 305 g** +
  куриная котлета **230 kcal / 100 g** to the server (cooked-food
  values — the prompt fix holds end-to-end).
- Pixel check of the tab-bar button right after stopping a silence
  session: blue (#5182EF) with the white idle mic glyph — the
  processing window of a pure-silence session is under ~400 ms, so the
  spinner face was not captured on device; left to the final user voice
  test.

### pt.4 — AI chat screen (gluestack "ai-chat") instead of the confirm popover

**Source restoration:**

- The pattern is Pro-only on gluestack.io (`get_pattern` refused on the
  Hobby account; nothing published on GitHub). The preview page
  (`/preview/ai-chat`) is an Expo Web app; the screen component lives in
  a lazy-loaded JS chunk (`/preview/_expo/static/js/web/index-*.js`),
  fetched from inside the rendered page (headless Chrome, the site is
  too slow for a plain curl from this network) and de-minified — it is
  the full component source: the `theme()` palette for both schemes,
  the orb SVG (linear gradient `#3B82F6 → #06B6D4 @0.55 → #34D399` +
  radial white gloss), all StyleSheet metrics, the Reanimated
  animations (9 s orb rotation, 1.08 pulse, 38 ms/word typewriter,
  blinking caret 8×17, bouncing dots 7 px @260 ms, press springs
  damping 15 / stiffness 220 / mass 0.6) and the demo conversation.
  Saved to `/tmp/opencode/index-chunk.js`. All palette hex values,
  metrics and animation parameters used in the port are the source's,
  verbatim (accent `#1064FF` included).

**Port (`src/components/ai-chat.tsx`, ~780 lines):**

- `Orb({size, busy})` — react-native-svg (Svg/Defs/LinearGradient/Stop/
  RadialGradient/Circle); rotation
  `withRepeat(withTiming(360, {duration: 9000, easing: Easing.linear}), -1)`,
  busy pulse
  `withRepeat(withSequence(withTiming(1.08,{600}), withTiming(1,{600})), -1)`.
- `PressScale` / `ScaledContent` — the source's press-down scale wrapper
  (spring, `to` default 0.9), split into two components because the new
  `react-hooks/immutability` lint rule rejects mutating a shared value
  that is captured in a `useAnimatedStyle` closure of the **same**
  component (reproduced with a scratch file to isolate the trigger):
  the write stays in the Pressable's handler, the read moves to a child
  — the same split `settings.tsx` already uses.
- `UserBubble` — right-aligned, max-width 84 %, radius 22/6, white 16 px
  text, FadeInDown 380; carries the live partials with a blinking caret
  while listening.
- `TypingDots` — three bouncing dots (7 px, translateY −5↔0 @260 ms,
  140 ms stagger) while the LLM works.
- `useTypewriter` + `PreviewReply` — the assistant's confirmation line
  («Команда распознана:») is revealed word by word (38 ms/word, caret
  until done) and only then do the rich blocks appear — the card,
  «Разбор занял N с» and the Confirm/Cancel pills — exactly like the
  pattern gates its plan card behind the streamed answer. Keyed by the
  transcript so every session remounts it with fresh typewriter state
  (this also sidesteps `react-hooks/set-state-in-effect` — no
  effect-driven setState anywhere).
- `ActionsCard` — the source's rich card ("Your week" block) adapted to
  parsed actions: same container (radius 20, 1 px line border, card
  background) and row geometry (46 px label column, title 15/600 +
  detail 13 muted, 26 px round element on the right, 1 px separators).
  Row = type label (еда/задача/деньги) + title + detail line (food:
  kcal · g · Б/Ж/У; money: amount · date; task: note · date) + type icon
  (Utensils/CheckSquare/Wallet). **Read-only** (user decision).
- `Composer` — source metrics 1:1 (radius-26 container, 38 px round
  buttons). Kept per user decision («композер пока оставь»): the round
  button is the stop control (red `#DC2626` + filled Square glyph while
  recording); the text field is `editable={false}` in v1 (typed-phrase /
  multi-turn chat = follow-up task).
- `ChatHeader` — absolute over the safe-area inset, header background
  `rgba(0,0,0,0.95)` / `rgba(247,247,248,0.96)`, 56 px bar: back
  (ChevronLeft 24), 32 px orb (pulses while busy), "Mentat" 16/700 +
  status line (6 px dot: amber `#F59E0B` while listening/thinking, green
  `#22C55E` when ready; 12 px muted label).
- Screen assembly: theme from the app's `useAppScheme()` (not the raw OS
  setting, so in-app light/dark switching is respected),
  KeyboardAvoidingView, ScrollView thread (paddingH 18, gap 22,
  paddingTop = insets.top + 74, scrollToEnd on content growth), centered
  timestamp («СЕГОДНЯ ЧЧ:ММ», captured at chat open ≈ session start).
- Reanimated v4 type gotchas hit: `Animated` is a **default** export;
  `useAnimatedStyle` returns an `AnimatedStyleHandle` that only
  `Animated.View` accepts (a plain RN `View` fails tsc — verified
  empirically with a scratch file before changing the Orb's layers);
  `ScrollView` refs type as `ScrollViewInstance` in RN 0.88.

**Wiring:**

- `src/components/voice-input.tsx`: still owns the mic stream
  (`useAudioStream` + `attachVoiceStream`); when `voiceConfirm` is on
  and `status !== "idle"` it renders `<AiChat/>` in a full-screen
  `absolute inset-0` overlay (zIndex 60, above the custom tab bar)
  instead of the old popover. Auto mode still renders nothing.
- `src/lib/voice-engine.ts`:
  - new `closeChat()` — back button / «Отмена» from any state: stop a
    live recording first (`stopVoice` flips the status to "processing"
    synchronously), then cancel the processing phase or dismiss the
    preview; nothing gets written.
  - `onFinal` now returns silently when the status is already "idle"
    (the chat was closed before the server's final message arrived) —
    prevents the spurious «Ничего не удалось распознать» toast and a
    wasted LLM call after closing the chat mid-recording.
  - `onFinal` measures the parse duration around `api.aiParse`
    (`setParseMs`) before switching to "preview".
- `src/store/voice.ts`: new `parseMs: number | null` (+ setter, cleared
  by `reset()`).
- i18n (ru/en): `chat_status_ready/listening/thinking`,
  `chat_timestamp_today`, `chat_reply_intro`, `chat_actions_title`,
  `chat_parse_time`, `chat_composer_placeholder`,
  `chat_action_food/task/money`. Confirm/Cancel reuse the existing
  `ai_confirm` / `cancel` keys.

**Status:** `npx tsc --noEmit` + `npx expo lint` clean (both re-ran
after the lint fixes above). Release APK rebuilt (2 m 20 s,
`app-release.apk` 43 MB) and installed on the A56. **Device
verification done (2026-12-14):**

- Chat opened full-screen immediately on mic tap; the user's 18.2 s
  phrase («…добавить еды… макарон 200 г варёных») streamed into the
  user bubble, then the reply appeared: «Команда распознана:» →
  card «Распознанные действия / 1 действие» → row «еда | макароны |
  260 ккал · 200 г · Белки 8 · Жиры 1 · Углеводы 50» (cooked values —
  the prompt fix holds) → «Разбор занял 1 с» → Confirm/Cancel.
- **Confirm** → record landed on the server (`макароны`,
  `eatenAt 13:42:25Z`), chat closed. The user then deleted it from the
  Food tab and added a pear — both ops synced correctly (outbox
  DELETE + upsert).
- The user's second spoken phrase («Добавь груша 130 г.») went through
  the chat a second time: LLM-estimated macros (P0.4 C22.4 F0.1, 98
  kcal) confirmed → record on the server.
- **Cancel** after «Добавь задачу купить молока.»: the task was NOT
  created (server unchanged) — nothing written, chat closed.
- **Back mid-recording**: chat closed, nothing written; the server's
  late `final` (1.0 s of ambient noise → GigaAM hallucination
  «Дети.») was dropped silently by the new idle-guard — no LLM call,
  no toast (verified in the ASR + Next.js logs).
- **OFF mode regression**: no chat opened on mic tap; «Добавь задачу:
  купить молока.» → task «Купить молока» auto-written and pushed to
  the server (outbox flush seen in the logs).
- **Light theme** verified by pixel sampling (`adb exec-out
  screencap`): page/header (247,247,248) = `#F7F7F8`, user bubble
  (10,10,10) = `#0A0A0A`, composer white — exact source palette.
  Theme + toggle restored to their previous state after the tests
  (dark, confirm ON).
- Note: a mobile-mcp ref-based click on the chat's Back button
  "missed" once (the session kept running); a coordinate click at the
  same spot worked — treated as a test-harness artifact, not an app
  bug (the Back handler is a plain `onPress={() => closeChat()}`).
