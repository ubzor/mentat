import { useAudioStream } from "expo-audio";
import { useEffect } from "react";
import { View } from "react-native";
import { AiChat } from "@/components/ai-chat";
import { attachVoiceStream, pushAudioBuffer } from "@/lib/voice-engine";
import { useSettings } from "@/store/settings";
import { useVoice } from "@/store/voice";

/**
 * Global voice input (stage 0010). Owns the expo-audio microphone
 * stream. The microphone button itself lives in the custom tab bar
 * ((tabs)/_layout.tsx) and calls `toggleVoice()` from the engine.
 * Failures (nothing recognized, no actions found, ASR down, busy, …)
 * are shown as top-of-screen toasts by <ToastBridge/> (see
 * src/lib/notify.ts) — the same style as the food add/edit toasts.
 *
 * With "Подтверждать действия" ON the session UI is the full-screen AI
 * chat screen (stage 0010 pt.4, see src/components/ai-chat.tsx): the
 * recognized text streams into the user's bubble while recording, and
 * the assistant's reply confirms the command with the parsed actions.
 * It replaces the old bottom popover.
 *
 * With the setting OFF the component renders nothing (no chat, no
 * preview form): the engine adds the LLM's actions automatically and
 * the tab-bar button itself carries the processing state (spinner +
 * cancel cross). The microphone stream must stay attached, so the hooks
 * run before the early return.
 */
export function VoiceInput() {
  const status = useVoice((s) => s.status);
  const voiceConfirm = useSettings((s) => s.voiceConfirm);

  // Real-time PCM capture: 16 kHz mono int16 — exactly what GigaAM's
  // preprocessor expects. onBuffer fires with each captured buffer.
  const { stream } = useAudioStream({
    sampleRate: 16000,
    channels: 1,
    encoding: "int16",
    onBuffer: pushAudioBuffer,
  });

  useEffect(() => {
    attachVoiceStream(stream);
  }, [stream]);

  if (!voiceConfirm || status === "idle") return null;

  // Full-screen above everything, including the custom tab bar.
  return (
    <View className="absolute inset-0" style={{ zIndex: 60 }}>
      <AiChat />
    </View>
  );
}
