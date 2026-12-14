/**
 * Imperative voice-input engine (stage 0010).
 *
 * Owns the streaming pipeline:
 *   microphone PCM16 16 kHz frames (expo-audio `useAudioStream`, attached
 *   by <VoiceInput/>) → binary WebSocket frames → the local GigaAM ASR
 *   server (base URL from the backend's authenticated GET /api/ai/asr)
 *   → live partial transcription → on stop: final text → automatic LLM
 *   parse (POST /api/ai/parse) → ParsedAction preview.
 *
 * Safe to call from non-React code (the tab-bar mic button handler);
 * React-visible state lives in the `useVoice` store.
 */
import type { ParsedAction } from "@mentat/ai";
import type { AudioStream, AudioStreamBuffer } from "expo-audio";
import { requestRecordingPermissionsAsync } from "expo-audio";
import { api, ApiError } from "@/api/client";
import { applyActions } from "@/data/actions";
import { queryClient } from "@/data/query-client";
import { notify } from "@/lib/notify";
import { useAuth } from "@/store/auth";
import { useSettings } from "@/store/settings";
import { useVoice } from "@/store/voice";

let stream: AudioStream | null = null;
let socket: WebSocket | null = null;
/**
 * Session generation (stage 0010 pt.2). Incremented by stopVoice() so a
 * WebSocket whose handshake completes AFTER the user pressed stop cannot
 * start the stream — that race left a live session the app could not
 * stop (the server kept receiving silence forever).
 */
let sessionGen = 0;

/** Binds the recorder created by <VoiceInput/>. */
export function attachVoiceStream(s: AudioStream): void {
  stream = s;
}

/** Forwards one captured PCM buffer to the ASR server. */
export function pushAudioBuffer(buffer: AudioStreamBuffer): void {
  const v = useVoice.getState();
  if (v.status !== "listening" || !socket || socket.readyState !== WebSocket.OPEN) {
    return;
  }
  socket.send(new Uint8Array(buffer.data));
}

/** Mic button handler: idle → start; connecting/listening → stop;
 *  processing → cancel (the button then shows the spinner + cross). */
export async function toggleVoice(): Promise<void> {
  const { status } = useVoice.getState();
  if (status === "idle") await startVoice();
  else if (status === "connecting" || status === "listening") await stopVoice();
  else if (status === "processing") cancelProcessing();
  // "preview": taps are ignored — the overlay has its own
  // confirm/cancel buttons.
}

/**
 * Cancels the in-flight "processing" phase (the LLM call may still be
 * pending): the session goes straight back to idle and any actions that
 * arrive afterwards are dropped by `onFinal`'s status check.
 */
export function cancelProcessing(): void {
  const v = useVoice.getState();
  if (v.status !== "processing") return;
  v.reset();
}

/**
 * Closes the AI chat screen (stage 0010 pt.4) from whatever state the
 * session is in: back button / "Отмена". A live recording is stopped
 * first (stopVoice flips the status to "processing" synchronously), then
 * the processing phase is cancelled, or the preview is dismissed —
 * nothing gets written to the database.
 */
export function closeChat(): void {
  const v = useVoice.getState();
  if (v.status === "connecting" || v.status === "listening") {
    void stopVoice();
  }
  const s = useVoice.getState();
  if (s.status === "processing") cancelProcessing();
  else if (s.status === "preview") cancelVoice();
}

async function startVoice(): Promise<void> {
  const { token } = useAuth.getState();
  const v = useVoice.getState();
  if (!token || !stream || v.status !== "idle") return;

  v.setStatus("connecting");
  v.setTranscript("");

  const perm = await requestRecordingPermissionsAsync().catch(() => null);
  if (!perm?.granted) {
    notify("mic_unavailable");
    v.setStatus("idle");
    return;
  }

  let asrUrl: string;
  try {
    ({ url: asrUrl } = await api.aiAsrUrl(token));
  } catch (e) {
    const body = e instanceof ApiError ? ((e.body as { error?: string }) ?? {}) : {};
    notify(body.error === "asr_not_configured" ? "asr_not_configured" : "asr_unavailable");
    v.setStatus("idle");
    return;
  }

  const ws = new WebSocket(
    `${asrUrl.replace(/\/+$/, "")}/stream?token=${encodeURIComponent(token)}`,
  );
  socket = ws;
  const gen = sessionGen;

  const bail = (errorKey: string, detail?: string) => {
    const s = useVoice.getState();
    // Ignore late errors after the session legitimately finished.
    if (s.status !== "connecting" && s.status !== "listening") return;
    if (socket === ws) socket = null;
    try {
      ws.close();
    } catch {
      // already closed
    }
    notify(errorKey, detail ?? null);
    s.setStatus("idle");
  };

  ws.onopen = () => {
    if (gen !== sessionGen) {
      // The session was stopped while the handshake was in flight —
      // drop the socket instead of starting the mic stream.
      try {
        ws.close();
      } catch {
        // already closed
      }
      return;
    }
    void (async () => {
      try {
        await stream!.start();
        ws.send(
          JSON.stringify({ type: "start", sampleRate: stream!.sampleRate || 16000 }),
        );
        useVoice.getState().setStatus("listening");
      } catch {
        bail("mic_unavailable");
      }
    })();
  };
  ws.onerror = () => bail("asr_unavailable");
  ws.onclose = () => {
    if (socket !== ws) return;
    socket = null;
    const s = useVoice.getState();
    if (s.status === "connecting" || s.status === "listening") {
      // The server went away mid-stream.
      try {
        stream?.stop();
      } catch {
        // ignore
      }
      notify("asr_unavailable");
      s.setStatus("idle");
    }
  };
  ws.onmessage = (evt) => {
    let msg: { type?: string; text?: string; message?: string };
    try {
      msg = JSON.parse(String(evt.data));
    } catch {
      return;
    }
    if (msg.type === "partial" && typeof msg.text === "string") {
      useVoice.getState().setTranscript(msg.text);
    } else if (msg.type === "final") {
      void onFinal(msg.text ?? "");
    } else if (msg.type === "error") {
      bail(msg.message === "busy" ? "ai_busy" : "ai_error", msg.message ?? undefined);
    }
  };
}

/** Stops the mic and asks the server to finalize (overlay stop button). */
export async function stopVoice(): Promise<void> {
  const v = useVoice.getState();
  if (v.status !== "listening" && v.status !== "connecting") return;
  // Invalidate any in-flight start (a WebSocket that opens later must not
  // begin streaming — see sessionGen).
  sessionGen++;
  v.setStatus("processing");
  try {
    stream?.stop();
  } catch {
    // ignore
  }
  if (socket && socket.readyState === WebSocket.OPEN) {
    socket.send(JSON.stringify({ type: "end" }));
  } else {
    // The socket never became ready (or the server is gone): there is
    // nothing to finalize — close it so the server-side session releases.
    if (socket) {
      try {
        socket.close();
      } catch {
        // already closed
      }
      socket = null;
    }
    v.setStatus("idle");
  }
}

async function onFinal(text: string): Promise<void> {
  const v = useVoice.getState();
  closeSocket();

  // The chat was closed (back / cancel) while the recording was still
  // in flight: stopVoice flipped the status to "processing" and the
  // cancel reset it to "idle" before the server's final message
  // arrived. Nothing to confirm and no LLM call worth making — drop
  // silently instead of toasting "nothing recognized".
  if (v.status === "idle") return;

  v.setTranscript(text);

  if (!text.trim()) {
    notify("voice_empty");
    v.setStatus("idle");
    return;
  }

  const { token, user } = useAuth.getState();
  if (!token || !user) {
    v.setStatus("idle");
    return;
  }

  try {
    const t0 = Date.now();
    const { actions } = await api.aiParse(text, token);
    // A cancel tap ("processing" → idle) supersedes the result.
    if (useVoice.getState().status !== "processing") return;
    if (actions.length === 0) {
      notify("ai_empty");
      v.setStatus("idle");
    } else if (useSettings.getState().voiceConfirm) {
      // Confirm mode (default): the AI chat screen shows the recognized
      // text and the actions for confirmation.
      v.setParseMs(Date.now() - t0);
      v.setActions(actions);
      v.setStatus("preview");
    } else {
      // Auto mode ("Подтверждать действия" off): write immediately and
      // surface what was added via the top-of-screen toast.
      applyActions(user.id, actions);
      queryClient.invalidateQueries();
      notify("voice_added", actions.map((a) => a.title).join(", "));
      v.setStatus("idle");
    }
  } catch (e) {
    const notConfigured = e instanceof ApiError && e.status === 503;
    notify(notConfigured ? "ai_not_configured" : "ai_error");
    v.setStatus("idle");
  }
}

function closeSocket(): void {
  if (!socket) return;
  socket.onopen = socket.onmessage = socket.onclose = socket.onerror = null;
  try {
    socket.close();
  } catch {
    // ignore
  }
  socket = null;
}

/** Confirms the actions preview: writes records locally + sync outbox. */
export function confirmVoiceActions(edited: ParsedAction[]): void {
  const v = useVoice.getState();
  const { user } = useAuth.getState();
  if (v.status !== "preview" || !user) return;
  applyActions(user.id, edited);
  queryClient.invalidateQueries();
  v.reset();
}

/** Closes the overlay without writing anything. */
export function cancelVoice(): void {
  useVoice.getState().reset();
}
