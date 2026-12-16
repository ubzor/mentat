"use client";

import { useRef, useState } from "react";
import type { ParsedAction } from "@mentat/ai";
import { useLocale } from "./locale-provider";
import { apiFetch, ApiError } from "@/lib/api";
import type { MoneyType } from "@mentat/db";

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] ?? "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });
}

export function AiInput({ onSaved }: { onSaved: () => void }) {
  const { t, locale } = useLocale();
  const [text, setText] = useState("");
  const [busy, setBusy] = useState(false);
  const [listening, setListening] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ParsedAction[] | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);

  const parse = async () => {
    if (!text.trim() || busy) return;
    setBusy(true);
    setError(null);
    try {
      const { actions } = await apiFetch<{ actions: ParsedAction[] }>(
        "/api/ai/parse",
        { method: "POST", body: JSON.stringify({ text }) },
      );
      if (!actions.length) setError(t("ai_empty"));
      else setPreview(actions);
    } catch (err) {
      const isConfig = err instanceof ApiError && err.status === 503;
      setError(isConfig ? t("ai_not_configured") : t("ai_error"));
    } finally {
      setBusy(false);
    }
  };

  const toggleVoice = async () => {
    if (listening) {
      recorderRef.current?.stop();
      return;
    }
    if (
      typeof MediaRecorder === "undefined" ||
      !navigator.mediaDevices?.getUserMedia
    ) {
      setError(t("mic_unavailable"));
      return;
    }
    setError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      const chunks: Blob[] = [];
      rec.ondataavailable = (e) => {
        if (e.data.size > 0) chunks.push(e.data);
      };
      rec.onstop = async () => {
        stream.getTracks().forEach((tr) => tr.stop());
        setListening(false);
        const blob = new Blob(chunks, { type: rec.mimeType || "audio/webm" });
        if (!blob.size) return;
        const b64 = await blobToBase64(blob);
        try {
          const { text: recognized } = await apiFetch<{ text: string }>(
            "/api/ai/transcribe",
            {
              method: "POST",
              body: JSON.stringify({ audio: b64, mimeType: blob.type }),
            },
          );
          if (recognized) {
            setText((prev) => (prev ? `${prev} ` : "") + recognized);
          }
        } catch (err) {
          setError(err instanceof Error ? err.message : t("ai_error"));
        }
      };
      rec.start();
      recorderRef.current = rec;
      setListening(true);
    } catch {
      setError(t("mic_unavailable"));
    }
  };

  const updatePreview = (index: number, key: string, value: unknown) => {
    setPreview((prev) =>
      prev
        ? prev.map((a, i) => (i === index ? ({ ...a, [key]: value } as ParsedAction) : a))
        : prev,
    );
  };

  const saveAction = async (action: ParsedAction): Promise<boolean> => {
    try {
      if (action.type === "task") {
        await apiFetch("/api/tasks", {
          method: "POST",
          body: JSON.stringify({
            title: action.title,
            note: action.note,
            date: action.date,
          }),
        });
      } else if (action.type === "money") {
        await apiFetch("/api/money", {
          method: "POST",
          body: JSON.stringify({
            title: action.title,
            amount: action.amountCents / 100,
            type: action.entryType,
            date: action.date,
          }),
        });
      } else if (action.type === "food") {
        await apiFetch("/api/food", {
          method: "POST",
          body: JSON.stringify({
            title: action.title,
            kcal: action.kcal,
            protein: action.protein,
            fat: action.fat,
            carbs: action.carbs,
          }),
        });
      } else {
        // Stage 0016: the parser can now emit `health` and `stock`
        // actions, but the web has no Health tab / REST endpoint for
        // them — report the failure instead of pretending the action
        // was saved.
        return false;
      }
      return true;
    } catch {
      return false;
    }
  };

  const confirm = async () => {
    if (!preview || busy) return;
    setBusy(true);
    setError(null);
    const results = await Promise.all(preview.map((a) => saveAction(a)));
    setBusy(false);
    if (results.every(Boolean)) {
      setPreview(null);
      setText("");
      onSaved();
    } else {
      setError(t("ai_error"));
    }
  };

  return (
    <>
      <textarea
        value={text}
        placeholder={t("ai_hint")}
        onChange={(e) => setText(e.target.value)}
      />
      <div className="ai-actions">
        <button
          className={listening ? "mic-btn recording" : "mic-btn"}
          onClick={toggleVoice}
        >
          {listening ? `● ${t("stop")}` : `🎙 ${t("listen")}`}
        </button>
        <button className="primary" onClick={parse} disabled={busy || !text.trim()}>
          {busy ? t("parsing") : t("parse")}
        </button>
        {listening && <span className="muted">{t("parsing")}</span>}
      </div>
      {error && <div className="ai-error">{error}</div>}
      {preview && (
        <div className="ai-preview">
          <h4>{t("ai_preview")}</h4>
          {preview.map((action, i) => (
            <div className="preview-item" key={i}>
              <span className="preview-type">{action.type}</span>
              <input
                value={action.title}
                onChange={(e) => updatePreview(i, "title", e.target.value)}
              />
              {action.type === "task" && (
                <>
                  <input
                    className="small"
                    placeholder={t("note")}
                    value={action.note ?? ""}
                    onChange={(e) =>
                      updatePreview(i, "note", e.target.value || undefined)
                    }
                  />
                  <input
                    type="date"
                    className="small"
                    value={action.date ?? ""}
                    onChange={(e) =>
                      updatePreview(i, "date", e.target.value || undefined)
                    }
                  />
                </>
              )}
              {action.type === "money" && (
                <>
                  <input
                    type="number"
                    className="small"
                    placeholder={t("amount")}
                    value={action.amountCents / 100}
                    onChange={(e) =>
                      updatePreview(
                        i,
                        "amountCents",
                        Math.round(Number(e.target.value || 0) * 100),
                      )
                    }
                  />
                  <select
                    className="small"
                    value={action.entryType}
                    onChange={(e) =>
                      updatePreview(i, "entryType", e.target.value as MoneyType)
                    }
                  >
                    <option value="expense">{t("expense")}</option>
                    <option value="purchase">{t("purchase")}</option>
                    <option value="income">{t("income")}</option>
                  </select>
                  <input
                    type="date"
                    className="small"
                    value={action.date ?? ""}
                    onChange={(e) =>
                      updatePreview(i, "date", e.target.value || undefined)
                    }
                  />
                </>
              )}
              {action.type === "food" && (
                <>
                  <input
                    type="number"
                    className="small"
                    placeholder={t("kcal")}
                    value={action.kcal}
                    onChange={(e) =>
                      updatePreview(i, "kcal", Number(e.target.value || 0))
                    }
                  />
                  <input
                    type="number"
                    className="small"
                    placeholder={`${t("protein")} ${t("grams")}`}
                    value={action.protein ?? ""}
                    onChange={(e) =>
                      updatePreview(
                        i,
                        "protein",
                        e.target.value === "" ? undefined : Number(e.target.value),
                      )
                    }
                  />
                  <input
                    type="number"
                    className="small"
                    placeholder={`${t("fat")} ${t("grams")}`}
                    value={action.fat ?? ""}
                    onChange={(e) =>
                      updatePreview(
                        i,
                        "fat",
                        e.target.value === "" ? undefined : Number(e.target.value),
                      )
                    }
                  />
                  <input
                    type="number"
                    className="small"
                    placeholder={`${t("carbs")} ${t("grams")}`}
                    value={action.carbs ?? ""}
                    onChange={(e) =>
                      updatePreview(
                        i,
                        "carbs",
                        e.target.value === "" ? undefined : Number(e.target.value),
                      )
                    }
                  />
                </>
              )}
            </div>
          ))}
          <div className="row" style={{ marginTop: 8 }}>
            <button className="primary" onClick={confirm} disabled={busy}>
              {busy ? t("loading") : t("ai_confirm")}
            </button>
            <button
              className="ghost"
              onClick={() => setPreview(null)}
              disabled={busy}
            >
              {t("cancel")}
            </button>
          </div>
        </div>
      )}
    </>
  );
}
