/**
 * Imperative voice-input engine (stage 0010; stage 0016 pt.2:
 * non-streaming cloud ASR — temporary).
 *
 * Owns the pipeline:
 *   microphone PCM16 16 kHz frames (expo-audio `useAudioStream`, attached
 *   by <VoiceInput/>) → accumulated in memory → on stop the frames are
 *   assembled into a WAV (base64) → POST /api/ai/transcribe (the backend
 *   sends the file to the configured cloud ASR endpoint — polza.ai
 *   GigaAM v3, non-streaming) → final text → automatic LLM parse
 *   (POST /api/ai/parse) → ParsedAction preview.
 *
 * Unlike the stage-0010 WebSocket / local-GigaAM-v4 streaming path there
 * are NO live partials: the user bubble shows «Говорите…» while recording
 * and the transcript appears at once when the final text arrives.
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
/**
 * Session generation (stage 0016 pt.2): incremented by stopVoice() so a
 * `stream.start()` that resolves AFTER the user pressed stop / closed
 * the chat cannot flip the abandoned session back to "listening"
 * (the streaming era guarded the analogous WebSocket-handshake race the
 * same way).
 */
let sessionGen = 0;
/** Captured PCM16 chunks of the current session (reset on start). */
let pcmChunks: Uint8Array[] = [];
let pcmBytes = 0;
/**
 * Cap the capture at ~2 minutes (16 kHz mono 16-bit ≈ 3.84 MB raw →
 * ≈ 5.1 MB base64, inside the backend's 10 MB body limit). Phrases are
 * far shorter; the cap guards against a stuck "listening" session.
 */
const MAX_PCM_BYTES = 120 * 16000 * 2;

/** Binds the recorder created by <VoiceInput/>. */
export function attachVoiceStream(s: AudioStream): void {
  stream = s;
}

/** Accumulates one captured PCM buffer for the current session. */
export function pushAudioBuffer(buffer: AudioStreamBuffer): void {
  if (useVoice.getState().status !== "listening") return;
  const bytes = new Uint8Array(buffer.data);
  if (pcmBytes + bytes.length > MAX_PCM_BYTES) return;
  pcmChunks.push(bytes);
  pcmBytes += bytes.length;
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
 * Cancels the in-flight "processing" phase (transcription and/or the
 * LLM call may still be pending): the session goes straight back to idle
 * and any result that arrives afterwards is dropped by `onFinal`'s
 * status check.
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

  // "connecting" = microphone startup (permission prompt + stream.start).
  v.setStatus("connecting");
  v.setTranscript("");

  const gen = sessionGen;

  const perm = await requestRecordingPermissionsAsync().catch(() => null);
  if (!perm?.granted) {
    notify("mic_unavailable");
    if (gen === sessionGen) v.setStatus("idle");
    return;
  }
  // The chat was closed / the mic stopped while the permission prompt
  // was up — do not start capturing for an abandoned session.
  if (gen !== sessionGen) return;

  pcmChunks = [];
  pcmBytes = 0;

  try {
    await stream.start();
  } catch {
    notify("mic_unavailable");
    if (gen === sessionGen) v.setStatus("idle");
    return;
  }
  // stopVoice() ran while stream.start() was in flight: the session is
  // already gone — release the mic and do not flip back to "listening".
  if (gen !== sessionGen) {
    try {
      stream.stop();
    } catch {
      // ignore
    }
    return;
  }
  v.setStatus("listening");
}

/** Stops the mic and sends the recording for transcription
 *  (overlay stop button / tab-bar mic button). */
export async function stopVoice(): Promise<void> {
  const v = useVoice.getState();
  if (v.status !== "listening" && v.status !== "connecting") return;
  // Invalidate any in-flight start (a stream.start() that resolves later
  // must not begin capturing — see sessionGen).
  sessionGen++;
  v.setStatus("processing");
  try {
    stream?.stop();
  } catch {
    // ignore
  }

  const token = useAuth.getState().token;
  if (!token) {
    v.setStatus("idle");
    return;
  }

  // Nothing captured (e.g. stopped while the mic was still starting).
  // The check is deferred by one microtask so that closeChat()'s
  // cancelProcessing() — which runs synchronously right after this
  // function's synchronous prefix — can reset the session first; if it
  // did, the user cancelled and the empty toast is dropped silently
  // (stage-0010 behaviour).
  if (pcmBytes === 0) {
    void Promise.resolve().then(() => {
      const s = useVoice.getState();
      if (s.status === "idle") return; // cancelled by closeChat
      notify("voice_empty");
      s.setStatus("idle");
    });
    return;
  }

  const sampleRate = stream?.sampleRate || 16000;
  const chunks = pcmChunks;
  pcmChunks = [];
  pcmBytes = 0;

  try {
    const wav = buildWav(chunks, sampleRate);
    const { text } = await api.aiTranscribe(toBase64(wav), "audio/wav", token);
    await onFinal(text);
  } catch (e) {
    const notConfigured = e instanceof ApiError && e.status === 503;
    notify(notConfigured ? "ai_not_configured" : "ai_error");
    v.setStatus("idle");
  }
}

/** Everything after the transcript is known: LLM parse → preview or
 *  auto-apply (stage 0010 body, minus the WebSocket final message). */
async function onFinal(text: string): Promise<void> {
  const v = useVoice.getState();

  // The chat was closed (back / cancel) while the transcription / parse
  // was still in flight: cancelProcessing reset the status to "idle"
  // before the result arrived. Nothing to confirm and no LLM call worth
  // making — drop silently instead of toasting "nothing recognized".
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
      const result = applyActions(user.id, actions);
      queryClient.invalidateQueries();
      // Stage 0016: out-of-range vitals are rejected by applyActions —
      // the error toast wins over the "added" toast (one at a time).
      if (result.errors.length > 0) {
        notify(result.errors[0]);
      } else {
        notify("voice_added", actions.map((a) => a.title).join(", "));
      }
      v.setStatus("idle");
    }
  } catch (e) {
    const notConfigured = e instanceof ApiError && e.status === 503;
    notify(notConfigured ? "ai_not_configured" : "ai_error");
    v.setStatus("idle");
  }
}

/** Confirms the actions preview: writes records locally + sync outbox. */
export function confirmVoiceActions(edited: ParsedAction[]): void {
  const v = useVoice.getState();
  const { user } = useAuth.getState();
  if (v.status !== "preview" || !user) return;
  const result = applyActions(user.id, edited);
  queryClient.invalidateQueries();
  // Stage 0016: rejected (out-of-range) vitals surface as a toast; a
  // fully successful confirm stays silent like task/money/food always did.
  if (result.errors.length > 0) {
    notify(result.errors[0]);
  }
  v.reset();
}

/** Closes the overlay without writing anything. */
export function cancelVoice(): void {
  useVoice.getState().reset();
}

// ── WAV assembly + base64 (pure JS — Hermes-safe) ────────────────────────

/**
 * Assembles the captured PCM16 mono chunks into a canonical
 * 44-byte-header WAV (RIFF/WAVE, PCM format 1, little-endian).
 */
function buildWav(chunks: Uint8Array[], sampleRate: number): Uint8Array {
  let total = 0;
  for (const c of chunks) total += c.length;
  const out = new Uint8Array(44 + total);
  const dv = new DataView(out.buffer);
  out.set([0x52, 0x49, 0x46, 0x46], 0); // "RIFF"
  dv.setUint32(4, 36 + total, true); // RIFF chunk size
  out.set([0x57, 0x41, 0x56, 0x45], 8); // "WAVE"
  out.set([0x66, 0x6d, 0x74, 0x20], 12); // "fmt "
  dv.setUint32(16, 16, true); // fmt chunk size
  dv.setUint16(20, 1, true); // PCM format
  dv.setUint16(22, 1, true); // mono
  dv.setUint32(24, sampleRate, true);
  dv.setUint32(28, sampleRate * 2, true); // byte rate (16-bit mono)
  dv.setUint16(32, 2, true); // block align
  dv.setUint16(34, 16, true); // bits per sample
  out.set([0x64, 0x61, 0x74, 0x61], 36); // "data"
  dv.setUint32(40, total, true);
  let off = 44;
  for (const c of chunks) {
    out.set(c, off);
    off += c.length;
  }
  return out;
}

const B64 = "ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/";

/** base64-encodes raw bytes (no atob/btoa dependency). */
function toBase64(bytes: Uint8Array): string {
  let result = "";
  let i = 0;
  for (; i + 2 < bytes.length; i += 3) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8) | bytes[i + 2];
    result +=
      B64[(n >> 18) & 63] +
      B64[(n >> 12) & 63] +
      B64[(n >> 6) & 63] +
      B64[n & 63];
  }
  const rem = bytes.length - i;
  if (rem === 1) {
    const n = bytes[i] << 16;
    result += B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + "==";
  } else if (rem === 2) {
    const n = (bytes[i] << 16) | (bytes[i + 1] << 8);
    result +=
      B64[(n >> 18) & 63] + B64[(n >> 12) & 63] + B64[(n >> 6) & 63] + "=";
  }
  return result;
}
