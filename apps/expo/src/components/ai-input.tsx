import { useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { Pressable, Text as RNText, TextInput } from "react-native";
import { api, ApiError, type ParsedAction } from "@/api/client";
import { applyActions } from "@/data/actions";
import { notify } from "@/lib/notify";
import { useLocale } from "@/i18n";
import { useAuth } from "@/store/auth";
import { ActionsPreview } from "./actions-preview";
import { Card } from "./ui-kit";

/**
 * AI phrase input: text field, parsing via the server AI router,
 * editable preview, one-tap confirm (writes locally + queues sync).
 * Voice input is global now — the microphone button in the bottom tab
 * bar (stage 0010) replaces the old inline mic button. Failures
 * ("no actions found", parse errors) surface as top-of-screen toasts
 * (same style as the food add/edit toasts) via <ToastBridge/>.
 */
export function AiInput() {
  const { t } = useLocale();
  const { user, token } = useAuth();
  const qc = useQueryClient();

  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [preview, setPreview] = useState<ParsedAction[] | null>(null);

  const parse = async () => {
    if (!text.trim() || !token || busy) return;
    setBusy(true);
    try {
      const { actions } = await api.aiParse(text.trim(), token);
      if (actions.length === 0) notify("ai_empty");
      else setPreview(actions);
    } catch (e) {
      const isConfig = e instanceof ApiError && e.status === 503;
      notify(isConfig ? "ai_not_configured" : "ai_error");
    } finally {
      setBusy(false);
    }
  };

  const confirm = (actions: ParsedAction[]) => {
    if (!user) return;
    const result = applyActions(user.id, actions);
    qc.invalidateQueries();
    // Stage 0016: out-of-range vitals are rejected, not written —
    // surface the same validation toast the manual vital form shows.
    if (result.errors.length > 0) notify(result.errors[0]);
    setPreview(null);
    setText("");
  };

  const inputStyle = "rounded-xl border border-gray-300 bg-white px-3 py-2 text-gray-900";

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
      <Pressable
        onPress={parse}
        disabled={busy || !text.trim()}
        className={`mt-2 flex-row items-center justify-center rounded-xl bg-blue-600 px-4 py-2 ${
          busy || !text.trim() ? "opacity-50" : ""
        }`}
      >
        <RNText className="font-semibold text-white">
          {busy ? t("parsing") : t("parse")}
        </RNText>
      </Pressable>
      {preview && (
        <ActionsPreview
          actions={preview}
          onConfirm={(actions) => confirm(actions)}
          onCancel={() => setPreview(null)}
        />
      )}
    </Card>
  );
}
