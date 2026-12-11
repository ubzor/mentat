"use client";

import { useEffect, useMemo, useState } from "react";
import type { FoodEntry } from "@mentat/db";
import { useLocale } from "./locale-provider";
import { apiFetch } from "@/lib/api";

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function nowLocalInput(): string {
  const d = new Date();
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
    d.getHours(),
  )}:${pad(d.getMinutes())}`;
}

function formatTime(iso: string): string {
  const d = new Date(iso);
  const pad = (n: number) => String(n).padStart(2, "0");
  return `${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

export function FoodSection({ refreshKey }: { refreshKey: number }) {
  const { t } = useLocale();
  const [entries, setEntries] = useState<FoodEntry[]>([]);
  const [title, setTitle] = useState("");
  const [kcal, setKcal] = useState("");
  const [protein, setProtein] = useState("");
  const [fat, setFat] = useState("");
  const [carbs, setCarbs] = useState("");
  const [eatenAt, setEatenAt] = useState(nowLocalInput());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [edit, setEdit] = useState<{
    title: string;
    kcal: string;
    protein: string;
    fat: string;
    carbs: string;
    eatenAt: string;
  } | null>(null);

  useEffect(() => {
    apiFetch<{ entries: FoodEntry[] }>("/api/food")
      .then((d) => setEntries(d.entries))
      .catch(() => {});
  }, [refreshKey]);

  const dayKcal = useMemo(() => {
    const t0 = today();
    return entries
      .filter((e) => e.eatenAt.slice(0, 10) === t0)
      .reduce((sum, e) => sum + e.kcal, 0);
  }, [entries]);

  const add = async () => {
    const k = Number(kcal);
    if (!title.trim() || !Number.isFinite(k) || k < 0) return;
    try {
      const { entry } = await apiFetch<{ entry: FoodEntry }>("/api/food", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          kcal: k,
          protein: protein === "" ? undefined : Number(protein),
          fat: fat === "" ? undefined : Number(fat),
          carbs: carbs === "" ? undefined : Number(carbs),
          eatenAt: new Date(eatenAt).toISOString(),
        }),
      });
      setEntries((prev) => [entry, ...prev]);
      setTitle("");
      setKcal("");
      setProtein("");
      setFat("");
      setCarbs("");
      setEatenAt(nowLocalInput());
    } catch {
      // ignore
    }
  };

  const startEdit = (entry: FoodEntry) => {
    setEditingId(entry.id);
    const d = new Date(entry.eatenAt);
    const pad = (n: number) => String(n).padStart(2, "0");
    setEdit({
      title: entry.title,
      kcal: String(entry.kcal),
      protein: entry.protein != null ? String(entry.protein) : "",
      fat: entry.fat != null ? String(entry.fat) : "",
      carbs: entry.carbs != null ? String(entry.carbs) : "",
      eatenAt: `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(
        d.getHours(),
      )}:${pad(d.getMinutes())}`,
    });
  };

  const saveEdit = async (id: string) => {
    if (!edit) return;
    const k = Number(edit.kcal);
    if (!edit.title.trim() || !Number.isFinite(k) || k < 0) return;
    try {
      const { entry } = await apiFetch<{ entry: FoodEntry }>(
        `/api/food/${id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            id,
            title: edit.title.trim(),
            kcal: k,
            protein: edit.protein === "" ? null : Number(edit.protein),
            fat: edit.fat === "" ? null : Number(edit.fat),
            carbs: edit.carbs === "" ? null : Number(edit.carbs),
            eatenAt: new Date(edit.eatenAt).toISOString(),
          }),
        },
      );
      setEntries((prev) => prev.map((x) => (x.id === id ? entry : x)));
      setEditingId(null);
      setEdit(null);
    } catch {
      // ignore
    }
  };

  const remove = async (id: string) => {
    setEntries((prev) => prev.filter((x) => x.id !== id));
    try {
      await apiFetch(`/api/food/${id}`, { method: "DELETE" });
    } catch {
      // ignore
    }
  };

  return (
    <div className="card">
      <div className="section-title">
        <span>{t("food")}</span>
        <span className="section-sub">
          {t("day_kcal")}: <b>{dayKcal}</b>
        </span>
      </div>
      <div className="row">
        <input
          className="grow"
          placeholder={t("what")}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <input
          type="number"
          placeholder={t("kcal")}
          value={kcal}
          onChange={(e) => setKcal(e.target.value)}
          style={{ width: 90 }}
        />
        <input
          type="number"
          placeholder={`${t("protein")}, ${t("grams")}`}
          value={protein}
          onChange={(e) => setProtein(e.target.value)}
          style={{ width: 110 }}
        />
        <input
          type="number"
          placeholder={`${t("fat")}, ${t("grams")}`}
          value={fat}
          onChange={(e) => setFat(e.target.value)}
          style={{ width: 110 }}
        />
        <input
          type="number"
          placeholder={`${t("carbs")}, ${t("grams")}`}
          value={carbs}
          onChange={(e) => setCarbs(e.target.value)}
          style={{ width: 110 }}
        />
        <input
          type="datetime-local"
          value={eatenAt}
          onChange={(e) => setEatenAt(e.target.value)}
          style={{ width: 190 }}
        />
        <button
          className="primary"
          onClick={add}
          disabled={!title.trim() || kcal.trim() === ""}
        >
          {t("add")}
        </button>
      </div>
      {entries.length === 0 ? (
        <p className="muted" style={{ marginTop: 12 }}>
          {t("empty_food")}
        </p>
      ) : (
        <ul className="list">
          {entries.map((entry) => (
            <li key={entry.id}>
              <span className="badge">
                {entry.eatenAt.slice(0, 10) === today()
                  ? t("today")
                  : entry.eatenAt.slice(0, 10)}{" "}
                {formatTime(entry.eatenAt)}
              </span>
              {editingId === entry.id && edit ? (
                <div className="grow" style={{ display: "flex", gap: 8 }}>
                  <input
                    className="grow"
                    value={edit.title}
                    onChange={(e) => setEdit({ ...edit, title: e.target.value })}
                  />
                  <input
                    type="number"
                    value={edit.kcal}
                    onChange={(e) => setEdit({ ...edit, kcal: e.target.value })}
                    style={{ width: 80 }}
                  />
                  <input
                    value={edit.protein}
                    placeholder={t("protein")}
                    onChange={(e) =>
                      setEdit({ ...edit, protein: e.target.value })
                    }
                    style={{ width: 70 }}
                  />
                  <input
                    value={edit.fat}
                    placeholder={t("fat")}
                    onChange={(e) => setEdit({ ...edit, fat: e.target.value })}
                    style={{ width: 70 }}
                  />
                  <input
                    value={edit.carbs}
                    placeholder={t("carbs")}
                    onChange={(e) =>
                      setEdit({ ...edit, carbs: e.target.value })
                    }
                    style={{ width: 70 }}
                  />
                  <input
                    type="datetime-local"
                    value={edit.eatenAt}
                    onChange={(e) =>
                      setEdit({ ...edit, eatenAt: e.target.value })
                    }
                    style={{ width: 180 }}
                  />
                  <button className="primary" onClick={() => saveEdit(entry.id)}>
                    {t("save")}
                  </button>
                  <button
                    className="ghost"
                    onClick={() => {
                      setEditingId(null);
                      setEdit(null);
                    }}
                  >
                    {t("cancel")}
                  </button>
                </div>
              ) : (
                <div className="grow">
                  <div className="item-title">{entry.title}</div>
                  <div className="muted">
                    {entry.protein != null || entry.fat != null ||
                    entry.carbs != null
                      ? `${t("protein")}: ${entry.protein ?? "—"} · ${t("fat")}: ${
                          entry.fat ?? "—"
                        } · ${t("carbs")}: ${entry.carbs ?? "—"}`
                      : null}
                  </div>
                </div>
              )}
              <span className="amount">{entry.kcal} {t("kcal")}</span>
              {editingId !== entry.id && (
                <>
                  <button className="ghost" onClick={() => startEdit(entry)}>
                    {t("edit")}
                  </button>
                  <button
                    className="ghost danger"
                    onClick={() => remove(entry.id)}
                  >
                    {t("delete")}
                  </button>
                </>
              )}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}
