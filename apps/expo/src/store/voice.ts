import { create } from "zustand";
import type { ParsedAction } from "@mentat/ai";

/**
 * Global voice-input state (stage 0010). Shared between the microphone
 * button in the bottom tab bar and the voice overlay so neither renders
 * the other; the imperative pipeline (WebSocket + mic stream) lives in
 * `src/lib/voice-engine.ts`.
 */
export type VoiceStatus =
  | "idle"
  | "connecting" // ASR URL fetched / WebSocket opening / mic starting
  | "listening" // mic on, streaming, live partials arriving
  | "processing" // stopped, waiting for the final text + LLM parse
  | "preview"; // parsed actions awaiting confirmation

interface VoiceState {
  status: VoiceStatus;
  /** Accumulated transcription (live partials, then the final text). */
  transcript: string;
  /** Parsed actions awaiting confirmation (status === "preview"). */
  actions: ParsedAction[] | null;
  /**
   * Wall-clock duration of the LLM parse (stage 0010 pt.4): shown in the
   * AI chat screen as "Разбор занял N с" — the analogue of the pattern's
   * "Thought for 4s" line. Null until the first parse completes.
   */
  parseMs: number | null;
  setStatus: (status: VoiceStatus) => void;
  setTranscript: (transcript: string) => void;
  setActions: (actions: ParsedAction[] | null) => void;
  setParseMs: (parseMs: number) => void;
  reset: () => void;
}

export const useVoice = create<VoiceState>((set) => ({
  status: "idle",
  transcript: "",
  actions: null,
  parseMs: null,
  setStatus: (status) => set({ status }),
  setTranscript: (transcript) => set({ transcript }),
  setActions: (actions) => set({ actions }),
  setParseMs: (parseMs) => set({ parseMs }),
  reset: () =>
    set({
      status: "idle",
      transcript: "",
      actions: null,
      parseMs: null,
    }),
}));
