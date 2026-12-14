import * as SecureStore from "expo-secure-store";
import { create } from "zustand";

const VOICE_CONFIRM_KEY = "mentat_voice_confirm";

/**
 * User settings (stage 0010 pt.3). Persisted like the theme mode
 * (`src/store/theme.ts`): SecureStore, read once at startup via
 * `loadSettings()`.
 */
interface SettingsState {
  /** true once the persisted setting has been read. */
  ready: boolean;
  /**
   * Confirm voice-recognized actions (default: true).
   * ON  — live transcription popover + the actions-preview form, the user
   *       confirms before anything is written (current behavior).
   * OFF — no popover, no preview: actions from the LLM are written
   *       automatically as soon as they arrive.
   */
  voiceConfirm: boolean;
  setVoiceConfirm: (on: boolean) => void;
}

export const useSettings = create<SettingsState>((set) => ({
  ready: false,
  voiceConfirm: true,
  setVoiceConfirm: (voiceConfirm) => {
    set({ voiceConfirm });
    SecureStore.setItemAsync(
      VOICE_CONFIRM_KEY,
      voiceConfirm ? "1" : "0",
    ).catch(() => {});
  },
}));

/** Reads the persisted setting at app startup (default: confirm on). */
export async function loadSettings(): Promise<void> {
  let saved: string | null = null;
  try {
    saved = await SecureStore.getItemAsync(VOICE_CONFIRM_KEY);
  } catch {
    saved = null;
  }
  // Only an explicit "0" disables confirmation; anything else keeps the
  // default (first launch, storage error).
  useSettings.setState({ voiceConfirm: saved !== "0", ready: true });
}
