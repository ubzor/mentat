# Stage 0010: GigaAM local ASR + global voice input

**Status:** done (2026-12-14)
**Started:** 2026-12-14

## 1. Goal

Replace the broken Whisper-based voice input (the vLLM endpoint has no
`/audio/transcriptions`) with local streaming ASR on GigaAM-v4-rnnt, and give the
Android app a global microphone button in the bottom tab bar that streams the
user's speech to the backend while it is spoken, shows live transcription, and
hands the final text to the LLM (`/api/ai/parse`) for action extraction.

## 2. Scope

- In:
  - Rename `/var/www/giagaam` → `/var/www/gigaam` (typo) and repair the editable
    install inside its `.venv` (absolute paths).
  - New Python ASR server (`/var/www/gigaam/asr_server.py`, FastAPI + WebSocket,
    port 8100): loads `v4_rnnt` with `streaming=True, future_context_ms=160`,
    CPU inference (GTX 1060 unsupported by torch 2.14.1+cu130 — verified
    `CUBLAS_STATUS_ARCH_MISMATCH`), one stream at a time, token verification
    against the backend's existing `GET /api/me`, `GET /health`.
  - ASR server starts together with the backend: new workspace package
    `packages/asr` (`@mentat/asr`) with a `dev` script picked up by
    `turbo run dev` (`pnpm dev`).
  - Backend: `GET /api/ai/asr` (authed) returns the LAN-reachable ASR WebSocket
    base URL (`ASR_PUBLIC_URL` env) and probes ASR health (503 when down).
    New env vars in `.env.local` / `.env.example`.
  - App: custom bottom tab bar (expo-router 58 `tabBar` option) with a
    highlighted microphone button at the **right edge** (not center); global
    voice-input overlay reachable from every tab:
    `useAudioStream` (16 kHz mono PCM16) → binary WebSocket frames → live
    partial transcription → stop → final text → automatic `POST /api/ai/parse`
    (LLM) → actions preview (UI extracted from `AiInput` into a shared
    `actions-preview.tsx`) → confirm/cancel (existing local-write + sync logic).
  - Remove the now-redundant mic button from `AiInput` (home keeps text input).
  - i18n strings (ru/en), `api.aiAsrUrl()` client method.
  - Docs: this stage folder, OPS.md updates, stage index entry.
- Out (explicitly NOT doing in this stage):
  - The old `POST /api/ai/transcribe` (Whisper) endpoint stays as-is (dead code,
    nothing calls it anymore).
  - iOS support, background recording, audio compression (Opus), VAD,
    multi-user concurrent streams, LLM changes.

## 3. Plan

1. Create this stage folder + task.md; register in the index (`docs/README.md`).
2. Rename `/var/www/giagaam` → `/var/www/gigaam`; fix the editable-install
   finder and `.venv/bin/*` shebangs; verify `import gigaam` + transcribe
   `example.wav`.
3. `pip install fastapi "uvicorn[standard]"` into the GigaAM venv.
4. Write `/var/www/gigaam/asr_server.py` (WS `/stream?token=…`, PCM16→float32,
   accumulate deltas, `flush()` on end, `/health`); server-level WS test with
   `example.wav` converted to raw PCM16 16 kHz.
5. CPU RTF benchmark (stream `example.wav` packet-by-packet, measure realtime
   factor). If RTF > ~1: retry with `future_context_ms=640`, then consider
   `v4_ctc`; record the decision in log.md.
6. Add `packages/asr` workspace package (dev script launches the Python server
   via `GIGAAM_HOME/.venv/bin/python $GIGAAM_HOME/asr_server.py`).
7. Backend: `app/api/ai/asr/route.ts` (GET, authed, returns `ASR_PUBLIC_URL`,
   health probe); env vars in `.env.local` + `.env.example`.
8. App: `src/store/voice.ts` (zustand), custom tab bar in
   `(tabs)/_layout.tsx` (mic button, right edge, coloured background),
   `src/components/actions-preview.tsx` (extracted from `ai-input.tsx`),
   `src/components/voice-input.tsx` (stream + WS + live transcript + auto-parse
   + preview/confirm), mic button removed from `ai-input.tsx`,
   `api/client.ts` + i18n strings.
9. Lint + typecheck (expo + next), rebuild the release APK (arm64-only).
10. Device E2E via mobile-mcp on the Galaxy A56: tap mic → speak → live
    transcript → actions preview → confirm → record appears in the list.
11. Update OPS.md (start command, env vars, rename, limitations section) and
    write log.md + summary.md.

## 4. Acceptance criteria

- [x] `pnpm dev` at the repo root starts both the Next.js backend (port 3000)
      and the GigaAM ASR server (port 8100); Ctrl+C stops both. (Both
      served today's live device sessions; combined log
      `/tmp/opencode/pnpm-dev.log`.)
- [x] `GET /api/ai/asr` (authed) returns the ASR URL; returns 503
      `asr_unavailable` while the ASR server is down. (200-path exercised
      by every voice session today; 503 path implemented + unit path
      `notify("asr_unavailable")` in the engine.)
- [x] Server-level WS test: streaming `example.wav` as PCM16 16 kHz yields
      partial updates and a final text matching the expected transcription
      (`asr_ws_test.py`, see log.md "ASR server" section).
- [x] RTF benchmark recorded in log.md (inference RTF = 0.21 on CPU —
      near realtime); GTX 1060 CUDA mismatch documented.
- [x] The tab bar on every tab shows the highlighted mic button at the
      right edge (visible in the device element tree on every tab today);
      home no longer shows the old "Голос"/"Voice" button.
- [x] On device: speaking a phrase produces a live transcript, then an
      LLM actions preview (now in the full-screen AI chat, pt.4);
      confirming writes the record(s) and the overlay closes. Verified
      2026-12-14 with two live spoken phrases (pasta, pear) plus the
      cancel/back paths (see "Acceptance criteria (extensions)").
- [x] `expo lint` + `tsc --noEmit` (app) and `tsc --noEmit` (backend) pass
      (re-ran clean after the pt.4 device pass).
- [x] OPS.md and the stage index reflect the new setup; stage marked done.

## 5. Scope extensions (added during execution, user-requested)

### pt.2 — Feedback round (same day)

- All voice/text AI failures surface as **top-of-screen toasts** (same
  style as the food add/edit toasts) via a new toast bus
  (`src/lib/notify.ts` + `<ToastBridge/>` in the root layout) instead of
  inline banners.
- Nutrition estimates treat everything as **COOKED, ready-to-eat** food:
  prompt fix in `packages/ai/src/index.ts` (food-estimate + phrase-parse
  prompts) with ready-state reference values.
- Stop-while-connecting race fix (`sessionGen` in `src/lib/voice-engine.ts`).

### pt.3 — «Подтверждать действия» setting

- Settings → «Параметры»: on/off toggle **«Подтверждать действия»**
  (default ON, persisted in SecureStore via new `src/store/settings.ts`):
  - **ON** (default flow): live-transcription popover → LLM → confirm form.
  - **OFF**: no popover, no form — the LLM's actions are written
    automatically and a top toast «Добавлено: …» lists them.
  - The text-input path (home «Разобрать») is unaffected.
- Tab-bar mic button: while the session is `processing` the button turns
  accent-blue with a **spinner ring almost the button's size and a
  centered cancel cross (×)**; tapping it cancels the in-flight session
  (late LLM results are dropped).

### pt.4 — AI chat screen instead of the confirm popover

- The gluestack **"ai-chat" pattern** (https://gluestack.io/preview/ai-chat;
  Pro screen, not publicly sourced) was **restored from the pattern's
  preview JS bundle** and ported to `src/components/ai-chat.tsx` — palette
  (dark/light), rotating gradient-orb avatar with gloss overlay,
  right-aligned user bubble, word-by-word streamed answers with a
  blinking caret, bouncing-dot typing indicator, rich card block,
  press-scale springs, floating header (back + orb + name + status dot),
  pill composer. Metrics/animation parameters kept 1:1 from the source
  where they apply.
- In confirm mode the chat **replaces the old bottom popover** and opens
  as a **full-screen overlay** when a session starts:
  - user bubble streams GigaAM's **live partials** while recording;
  - after stop: dots while the LLM works, then the assistant's reply —
    confirmation line, a **read-only card of the parsed actions**, the
    real parse duration («Разбор занял N с» — the source's "Thought for
    4s" analogue) and **Confirm / Cancel** pills (replacing the source's
    copy/like/regenerate row);
  - Confirm writes the actions (existing local-write + sync outbox) and
    closes the chat; Cancel / back close it without writing anything
    (`closeChat()` in the engine, from any state).
- The composer is kept as in the source (user decision): the round button
  is the stop control (red while recording); the text field is inactive
  in v1 (typed-phrase / multi-turn chat is a follow-up task).
- Demo-only pieces of the source are NOT ported: the plan's progress bar,
  the JavaScript code block, follow-up suggestion chips, attach/more
  buttons. Auto mode (setting OFF) is unchanged: no chat, the tab-bar
  button's spinner + cross carries the processing state.

### Acceptance criteria (extensions)

- [x] The toggle appears in «Параметры» with its hint, defaults ON, and
      persists across app restarts (SecureStore).
- [x] Mode OFF (device, live voice): a spoken phrase with actions is added
      automatically and the top toast «Добавлено: …» lists them (the
      no-actions path "Не удалось найти действия в фразе" was observed
      live in pt.3; the success path verified 2026-12-14 after pt.4:
      «Добавь задачу: купить молока.» → no chat opened, task
      «Купить молока» written locally and pushed to the server via
      outbox, top toast shown).
- [x] Mode ON: the overlay flow (live transcript → stop → LLM → confirm
      form) works in the new build (re-verified with the user's spoken
      buckwheat/cutlet phrase; records landed on the server with
      cooked-food values).
- [x] While processing (auto mode) the tab-bar mic button shows the blue
      spinner ring with the centered cross; tapping cancels back to idle
      (code + build verified; the ~sub-400 ms processing window of a
      silence session was not captured on device).
- [x] Mode ON, device (2026-12-14, Galaxy A56): the full-screen AI chat
      opens on mic tap (live partials streamed into the user bubble for
      an 18.2 s spoken phrase), stop → dots → reply card
      («Команда распознана:» → actions card → «Разбор занял N с» →
      Confirm/Cancel). Confirm wrote the record (pasta 260 kcal / 200 g /
      P8 F1 C50 — cooked values) to the server and closed the chat;
      Cancel after «Добавь задачу купить молока.» wrote nothing; Back
      mid-recording closed the chat with the late server `final`
      dropped silently (no spurious toast, no LLM call). Light theme
      verified by pixel (page/header #F7F7F8, user bubble #0A0A0A —
      exact source palette values). `tsc` + `expo lint` clean; APK
      built.
