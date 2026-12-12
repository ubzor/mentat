import { useQueryClient } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import {
  requestRecordingPermissionsAsync,
  RecordingPresets,
  useAudioRecorder,
} from "expo-audio";
import {
  EncodingType,
  readAsStringAsync,
} from "expo-file-system/legacy";
import { Pressable, Text as RNText, TextInput, View } from "react-native";
import { api, ApiError, type ParsedAction } from "@/api/client";
import { createFood, createMoney, createTask } from "@/data/local";
import { useLocale } from "@/i18n";
import { useAuth } from "@/store/auth";
import { Card } from "./ui-kit";

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

/**
 * AI phrase input: text field + voice recording (expo-audio -> server
 * Whisper transcription), parsing via the server AI router, editable
 * preview, one-tap confirm (writes locally + queues sync).
 */
export function AiInput() {
  const { t } = useLocale();
  const { user, token } = useAuth();
  const qc = useQueryClient();

  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ParsedAction[] | null>(null);
  const [recording, setRecording] = useState(false);

  const recorder = useAudioRecorder(RecordingPresets.HIGH_QUALITY);

  const parse = async () => {
    if (!text.trim() || !token || busy) return;
    setBusy(true);
    setError(null);
    try {
      const { actions } = await api.aiParse(text.trim(), token);
      if (actions.length === 0) setError(t("ai_empty"));
      else setPreview(actions);
    } catch (e) {
      const isConfig = e instanceof ApiError && e.status === 503;
      setError(isConfig ? t("ai_not_configured") : t("ai_error"));
    } finally {
      setBusy(false);
    }
  };

  const stopAndTranscribe = async () => {
    setRecording(false);
    await recorder.stop();
    const uri = recorder.uri;
    if (!uri || !token) return;
    try {
      const base64 = await readAsStringAsync(uri, {
        encoding: EncodingType.Base64,
      });
      const { text: recognized } = await api.aiTranscribe(
        base64,
        "audio/m4a",
        token,
      );
      if (recognized) {
        setText((prev) => (prev ? `${prev} ` : "") + recognized);
      }
    } catch {
      setError(t("ai_error"));
    }
  };

  const toggleMic = async () => {
    if (!token) return;
    setError(null);
    if (recording) {
      await stopAndTranscribe();
      return;
    }
    const perm = await requestRecordingPermissionsAsync().catch(() => null);
    if (!perm?.granted) {
      setError(t("mic_unavailable"));
      return;
    }
    recorder.record();
    setRecording(true);
  };

  const updatePreview = (index: number, key: string, value: unknown) => {
    setPreview((prev) =>
      prev
        ? prev.map((a, i) =>
            i === index ? ({ ...a, [key]: value } as ParsedAction) : a,
          )
        : prev,
    );
  };

  const confirm = () => {
    if (!preview || !user) return;
    for (const action of preview) {
      try {
        if (action.type === "task") {
          createTask(user.id, {
            title: action.title,
            note: action.note,
            date: action.date,
          });
        } else if (action.type === "money") {
          createMoney(user.id, {
            title: action.title,
            amountCents: action.amountCents,
            type: action.entryType,
            date: action.date ?? today(),
          });
        } else {
          createFood(user.id, {
            title: action.title,
            kcal: action.kcal,
            protein: action.protein,
            fat: action.fat,
            carbs: action.carbs,
            grams: action.grams,
          });
        }
      } catch {
        // keep going; individual failures are surfaced by the sync retry
      }
    }
    qc.invalidateQueries();
    setPreview(null);
    setText("");
  };

  const inputStyle = useMemo(
    () => "rounded-xl border border-gray-300 bg-white px-3 py-2 text-gray-900",
    [],
  );

  return (
    <Card>
      <TextInput
        className={inputStyle}
        placeholder={t("ai_hint")}
        placeholderTextColor="#9ca3af"
        value={text}
        onChangeText={setText}
        multiline
      />
      <View className="mt-2 flex-row gap-2">
        <Pressable
          onPress={toggleMic}
          className={`flex-row items-center justify-center rounded-xl px-4 py-2 ${
            recording ? "bg-red-600" : "bg-gray-100"
          }`}
        >
          <RNText className={`font-medium ${recording ? "text-white" : "text-gray-800"}`}>
            {recording ? `● ${t("stop")}` : `🎙 ${t("listen")}`}
          </RNText>
        </Pressable>
        <Pressable
          onPress={parse}
          disabled={busy || !text.trim()}
          className={`flex-1 flex-row items-center justify-center rounded-xl bg-blue-600 px-4 py-2 ${
            busy || !text.trim() ? "opacity-50" : ""
          }`}
        >
          <RNText className="font-semibold text-white">
            {busy ? t("parsing") : t("parse")}
          </RNText>
        </Pressable>
      </View>
      {recording && (
        <RNText className="mt-1 text-sm text-gray-500">{t("recording")}</RNText>
      )}
      {error && (
        <RNText className="mt-1 text-sm text-red-600">{error}</RNText>
      )}
      {preview && (
        <View className="mt-3 rounded-xl bg-gray-50 p-3">
          <RNText className="mb-2 text-sm font-semibold text-gray-800">
            {t("ai_preview")}
          </RNText>
          {preview.map((action, i) => (
            <View key={i} className="mb-2 flex-row flex-wrap gap-2">
              <RNText className="w-16 text-xs text-gray-500">{action.type}</RNText>
              <TextInput
                className={`flex-1 min-w-[120px] ${inputStyle}`}
                value={action.title}
                onChangeText={(v) => updatePreview(i, "title", v)}
              />
              {action.type === "task" && (
                <>
                  <TextInput
                    className={`w-32 ${inputStyle}`}
                    placeholder={t("note")}
                    placeholderTextColor="#9ca3af"
                    value={action.note ?? ""}
                    onChangeText={(v) => updatePreview(i, "note", v || undefined)}
                  />
                  <TextInput
                    className={`w-32 ${inputStyle}`}
                    placeholder={t("date")}
                    placeholderTextColor="#9ca3af"
                    value={action.date ?? ""}
                    onChangeText={(v) => updatePreview(i, "date", v || undefined)}
                  />
                </>
              )}
              {action.type === "money" && (
                <>
                  <TextInput
                    className={`w-24 ${inputStyle}`}
                    placeholder={t("amount")}
                    placeholderTextColor="#9ca3af"
                    keyboardType="numeric"
                    value={String(action.amountCents / 100)}
                    onChangeText={(v) =>
                      updatePreview(i, "amountCents", Math.round(Number(v || 0) * 100))
                    }
                  />
                  <TextInput
                    className={`w-32 ${inputStyle}`}
                    placeholder={t("date")}
                    placeholderTextColor="#9ca3af"
                    value={action.date ?? ""}
                    onChangeText={(v) => updatePreview(i, "date", v || undefined)}
                  />
                </>
              )}
              {action.type === "food" && (
                <>
                  <TextInput
                    className={`w-20 ${inputStyle}`}
                    placeholder={t("kcal")}
                    placeholderTextColor="#9ca3af"
                    keyboardType="numeric"
                    value={String(action.kcal)}
                    onChangeText={(v) =>
                      updatePreview(i, "kcal", Number(v || 0))
                    }
                  />
                  <TextInput
                    className={`w-20 ${inputStyle}`}
                    placeholder={`${t("protein")}, ${t("grams")}`}
                    placeholderTextColor="#9ca3af"
                    keyboardType="numeric"
                    value={action.protein != null ? String(action.protein) : ""}
                    onChangeText={(v) =>
                      updatePreview(
                        i,
                        "protein",
                        v === "" ? undefined : Number(v),
                      )
                    }
                  />
                  <TextInput
                    className={`w-20 ${inputStyle}`}
                    placeholder={`${t("fat")}, ${t("grams")}`}
                    placeholderTextColor="#9ca3af"
                    keyboardType="numeric"
                    value={action.fat != null ? String(action.fat) : ""}
                    onChangeText={(v) =>
                      updatePreview(i, "fat", v === "" ? undefined : Number(v))
                    }
                  />
                  <TextInput
                    className={`w-20 ${inputStyle}`}
                    placeholder={`${t("carbs")}, ${t("grams")}`}
                    placeholderTextColor="#9ca3af"
                    keyboardType="numeric"
                    value={action.carbs != null ? String(action.carbs) : ""}
                    onChangeText={(v) =>
                      updatePreview(
                        i,
                        "carbs",
                        v === "" ? undefined : Number(v),
                      )
                    }
                  />
                </>
              )}
            </View>
          ))}
          <View className="mt-2 flex-row gap-2">
            <Pressable
              onPress={confirm}
              className="flex-1 flex-row items-center justify-center rounded-xl bg-blue-600 px-4 py-2"
            >
              <RNText className="font-semibold text-white">{t("ai_confirm")}</RNText>
            </Pressable>
            <Pressable
              onPress={() => setPreview(null)}
              className="flex-row items-center justify-center rounded-xl border border-gray-300 px-4 py-2"
            >
              <RNText className="text-gray-700">{t("cancel")}</RNText>
            </Pressable>
          </View>
        </View>
      )}
    </Card>
  );
}
