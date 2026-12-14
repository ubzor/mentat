# Stage 0010 — Final Report

**Completed:** 2026-12-14

## 1. What was done

**Local streaming ASR on GigaAM replaces the dead Whisper path, and the
Android app gets a global microphone button in the bottom tab bar.**

- **`/var/www/giagaam` → `/var/www/gigaam`** (typo). The editable install
  inside the repo's `.venv` carries absolute paths, so the rename required
  patching the PEP 660 finder file, all `.venv/bin/*` shebangs and the
  `activate*` scripts; verified with `import gigaam` + a full
  transcription.
- **ASR server** — `/var/www/gigaam/asr_server.py` (FastAPI + uvicorn, port
  8100): loads `v4_rnnt` with `streaming=True, future_context_ms=160`
  (CPU — the GTX 1060 is unsupported by torch 2.14.1+cu130). WebSocket
  `/stream?token=<session token>`: token verified against the backend's
  `GET /api/me`; binary frames are PCM16 mono 16 kHz; the server accumulates
  the RNNT decoder's text deltas and emits `{"type":"partial","text":…}`,
  then `{"type":"final","text":…}` after `flush()`. One stream at a time
  (`busy` for concurrent callers). `GET /health` for the backend probe.
- **Started together with the backend** — new turbo workspace package
  `@mentat/asr` (`packages/asr`, `scripts/start.sh` →
  `GIGAAM_HOME/.venv/bin/python GIGAAM_HOME/asr_server.py`). `pnpm dev` at
  the repo root now starts Next.js **and** the ASR server in parallel;
  Ctrl+C stops both.
- **Backend** — `GET /api/ai/asr` (authed) returns the LAN-reachable
  `ASR_PUBLIC_URL` and probes ASR health (503 `asr_unavailable` while down).
  The app talks to the ASR server directly over WS because this Next.js
  version's route handlers cannot hijack WebSocket upgrades; auth is
  preserved (URL comes from an authenticated endpoint, token re-verified by
  the ASR server). New env vars: `ASR_PUBLIC_URL`, `ASR_INTERNAL_URL`
  (+ documented Python-side knobs).
- **App** —
  - Custom bottom tab bar (expo-router 58 `tabBar` navigator prop) with a
    highlighted round mic button at the **right edge** (accent blue, red
    while a session is live).
  - Global voice overlay reachable from every tab: tap mic → permission →
    `GET /api/ai/asr` → WS open → `useAudioStream` (16 kHz mono PCM16,
    expo-audio SDK 58) streams binary frames in real time → live
    transcription shown above the tab bar → tap stop → `flush` → final text
    → **automatic** `POST /api/ai/parse` (LLM, qwen3.8-27b) → editable
    actions preview → confirm writes records locally + sync outbox.
  - `AiInput` on home lost its mic button (global one replaces it); the
    actions-preview UI was extracted into a shared
    `components/actions-preview.tsx` and the confirm logic into
    `data/actions.ts`.
  - New `src/store/voice.ts` (zustand) + `src/lib/voice-engine.ts`
    (imperative WS/mic controller callable from the tab bar without
    React).
- **Docs** — OPS.md updated (start command now covers both services, env
  vars, rename, limitations), this stage folder, stage index.

## 2. Verification

- Server-level WS test (`/tmp/opencode/asr_ws_test.py`): streaming
  `example.wav` as PCM16 16 kHz at realtime pacing produced 12 progressive
  partials and a final text identical to the known-good `run_asr.py`
  output.
- Inference benchmark (`asr_bench.py`): **RTF 0.21 on CPU** (8 cores) —
  11.3 s of audio in 2.42 s; `v4_rnnt @ 160 ms` confirmed, no fallback
  needed.
- Startup: with all services stopped, `pnpm dev` brings up both Next.js
  (3000) and ASR (8100) in ~4 s.
- Backend endpoint live-checked (401 without token, correct URL with).
- `tsc --noEmit` clean on both apps; `expo lint` clean.
- Release APK (arm64-only) built and installed on the Galaxy A56;
  device E2E via mobile-mcp: permission flow, overlay states, WS
  connection from the phone (token verified against the backend), **real
  human speech** ("Так. Алло, алло, алло? Ага, супер. Да, вижу.")
  transcribed correctly (11.6 s session), LLM parse executed
  (`POST /api/ai/parse 200 in 8.1s`), no-actions phrase correctly shows
  "Не удалось найти действия в фразе".

## 3. Gotchas worth remembering

- **Renaming a directory containing a Python venv** breaks it silently:
  the editable-install finder (`__editable__*__finder.py`), console-script
  shebangs and `activate` scripts embed absolute paths. Grep-fix after the
  `mv`, then verify `import` + a real run.
- **This Next.js has no WebSocket in route handlers** (HTTP methods only) —
  streaming media must go to a separate process; keep auth by verifying the
  app's session token from that process against an existing backend
  endpoint instead of inventing a new secret.
- **expo-router 58 tab bar API differs from react-navigation**: `tabBar`
  is a *navigator* prop (not a screen option), navigation goes through
  `navigateToTab(route.key)` (key, not name), insets arrive in props, and a
  custom bar must report its height via
  `BottomTabBarHeightCallbackContext` or the scenes won't reserve space.
  Import from `expo-router/tabs` (the main entry's `Tabs` is deprecated).
- **expo-audio SDK 58 `useAudioStream`** is the real-time PCM path
  (file-based `useAudioRecorder` can't stream). Request 16 kHz mono int16;
  the *actual* delivered rate can differ (hence the `start.sampleRate`
  message + server-side resampler).
- The v4_rnnt streaming API publishes **deltas** (`result.text` is only the
  newly finalized piece) — the server must accumulate.
- uvicorn logs the full WS URL — the session token currently appears in
  the ASR access log (see hand-offs).

## 4. Hand-offs

- **Final user check pending:** speak a phrase that contains an action
  (e.g. «купил хлеб за 50 рублей») through the mic button to confirm the
  voice → LLM → actions-preview → confirm → record path end to end
  (recognition + LLM step already verified with real speech; the preview UI
  itself was extensively verified in stages 0006–0009 via the text input).
- Session token in the WS query string → visible in the ASR access log.
  RN's WebSocket supports custom handshake headers
  (`new WebSocket(url, protocols, { headers })`) — move the token to
  `Authorization` later.
- The old Whisper path (`POST /api/ai/transcribe`, `WHISPER_MODEL`,
  `transcribe()` in `@mentat/ai`) is dead code — remove in a cleanup
  stage.
- One concurrent stream only (`busy`); no VAD; no background recording;
  web client has no voice input yet (the mic button lives in the Android
  tab bar).
- If a future machine has a supported GPU (sm_75+), `pick_device()` in
  `asr_server.py` already picks CUDA automatically.
