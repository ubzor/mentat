"use client";

import { useEffect, useMemo, useState } from "react";
import type { MoneyEntry, MoneyType } from "@mentat/db";
import { useLocale } from "./locale-provider";
import { apiFetch } from "@/lib/api";

function today(): string {
  return new Date().toISOString().slice(0, 10);
}

function formatAmount(cents: number): string {
  return (cents / 100).toFixed(2);
}

export function MoneySection({ refreshKey }: { refreshKey: number }) {
  const { t } = useLocale();
  const [entries, setEntries] = useState<MoneyEntry[]>([]);
  const [title, setTitle] = useState("");
  const [amount, setAmount] = useState("");
  const [type, setType] = useState<MoneyType>("expense");
  const [date, setDate] = useState(today());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editAmount, setEditAmount] = useState("");
  const [editType, setEditType] = useState<MoneyType>("expense");
  const [editDate, setEditDate] = useState(today());

  useEffect(() => {
    apiFetch<{ entries: MoneyEntry[] }>("/api/money")
      .then((d) => setEntries(d.entries))
      .catch(() => {});
  }, [refreshKey]);

  const dayTotal = useMemo(() => {
    const t0 = today();
    return entries
      .filter((e) => e.date === t0)
      .reduce(
        (sum, e) => sum + (e.type === "income" ? e.amountCents : -e.amountCents),
        0,
      );
  }, [entries]);

  const add = async () => {
    const value = Number(amount);
    if (!title.trim() || !Number.isFinite(value) || value === 0) return;
    try {
      const { entry } = await apiFetch<{ entry: MoneyEntry }>("/api/money", {
        method: "POST",
        body: JSON.stringify({
          title: title.trim(),
          amount: value,
          type,
          date,
        }),
      });
      setEntries((prev) => [entry, ...prev]);
      setTitle("");
      setAmount("");
    } catch {
      // ignore
    }
  };

  const startEdit = (entry: MoneyEntry) => {
    setEditingId(entry.id);
    setEditTitle(entry.title);
    setEditAmount(String(entry.amountCents / 100));
    setEditType(entry.type);
    setEditDate(entry.date);
  };

  const saveEdit = async (id: string) => {
    const value = Number(editAmount);
    if (!editTitle.trim() || !Number.isFinite(value) || value === 0) return;
    try {
      const { entry } = await apiFetch<{ entry: MoneyEntry }>(
        `/api/money/${id}`,
        {
          method: "PATCH",
          body: JSON.stringify({
            id,
            title: editTitle.trim(),
            amount: value,
            type: editType,
            date: editDate,
          }),
        },
      );
      setEntries((prev) => prev.map((x) => (x.id === id ? entry : x)));
      setEditingId(null);
    } catch {
      // ignore
    }
  };

  const remove = async (id: string) => {
    setEntries((prev) => prev.filter((x) => x.id !== id));
    try {
      await apiFetch(`/api/money/${id}`, { method: "DELETE" });
    } catch {
      // ignore
    }
  };

  return (
    <div className="card">
      <div className="section-title">
        <span>{t("money")}</span>
        <span className="section-sub">
          {t("day_total")}: <b>{formatAmount(dayTotal)}</b>
        </span>
      </div>
      <div className="row">
        <input
          className="grow"
          placeholder={t("title")}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
        />
        <input
          type="number"
          step="0.01"
          placeholder={t("amount")}
          value={amount}
          onChange={(e) => setAmount(e.target.value)}
          style={{ width: 110 }}
        />
        <select value={type} onChange={(e) => setType(e.target.value as MoneyType)}>
          <option value="expense">{t("expense")}</option>
          <option value="purchase">{t("purchase")}</option>
          <option value="income">{t("income")}</option>
        </select>
        <input
          type="date"
          value={date}
          onChange={(e) => setDate(e.target.value)}
          style={{ width: 150 }}
        />
        <button
          className="primary"
          onClick={add}
          disabled={!title.trim() || !amount.trim()}
        >
          {t("add")}
        </button>
      </div>
      {entries.length === 0 ? (
        <p className="muted" style={{ marginTop: 12 }}>
          {t("empty_money")}
        </p>
      ) : (
        <ul className="list">
          {entries.map((entry) => (
            <li key={entry.id}>
              <span className="badge">{entry.date}</span>
              {editingId === entry.id ? (
                <div className="grow" style={{ display: "flex", gap: 8 }}>
                  <input
                    className="grow"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                  />
                  <input
                    type="number"
                    step="0.01"
                    value={editAmount}
                    onChange={(e) => setEditAmount(e.target.value)}
                    style={{ width: 100 }}
                  />
                  <select
                    value={editType}
                    onChange={(e) => setEditType(e.target.value as MoneyType)}
                  >
                    <option value="expense">{t("expense")}</option>
                    <option value="purchase">{t("purchase")}</option>
                    <option value="income">{t("income")}</option>
                  </select>
                  <input
                    type="date"
                    value={editDate}
                    onChange={(e) => setEditDate(e.target.value)}
                    style={{ width: 150 }}
                  />
                  <button className="primary" onClick={() => saveEdit(entry.id)}>
                    {t("save")}
                  </button>
                  <button className="ghost" onClick={() => setEditingId(null)}>
                    {t("cancel")}
                  </button>
                </div>
              ) : (
                <div className="grow">
                  <div className="item-title">{entry.title}</div>
                </div>
              )}
              <span className={`badge ${entry.type}`}>{t(entry.type)}</span>
              <span className={`amount ${entry.type}`}>
                {entry.type === "income" ? "+" : "−"}
                {formatAmount(entry.amountCents)}
              </span>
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
