"use client";

import { useCallback, useEffect, useState } from "react";
import type { Task } from "@mentat/db";
import { useLocale } from "./locale-provider";
import { apiFetch } from "@/lib/api";

type Filter = "all" | "active" | "done";

export function TasksSection({ refreshKey }: { refreshKey: number }) {
  const { t } = useLocale();
  const [tasks, setTasks] = useState<Task[]>([]);
  const [filter, setFilter] = useState<Filter>("all");
  const [title, setTitle] = useState("");
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editTitle, setEditTitle] = useState("");
  const [editNote, setEditNote] = useState("");

  useEffect(() => {
    apiFetch<{ tasks: Task[] }>("/api/tasks")
      .then((d) => setTasks(d.tasks))
      .catch(() => {});
  }, [refreshKey]);

  const add = async () => {
    if (!title.trim()) return;
    try {
      const { task } = await apiFetch<{ task: Task }>("/api/tasks", {
        method: "POST",
        body: JSON.stringify({ title: title.trim() }),
      });
      setTasks((prev) => [task, ...prev]);
      setTitle("");
    } catch {
      // ignore
    }
  };

  const toggle = async (task: Task) => {
    const next = !task.done;
    setTasks((prev) => prev.map((x) => (x.id === task.id ? { ...x, done: next } : x)));
    try {
      await apiFetch(`/api/tasks/${task.id}`, {
        method: "PATCH",
        body: JSON.stringify({ id: task.id, done: next }),
      });
    } catch {
      setTasks((prev) =>
        prev.map((x) => (x.id === task.id ? { ...x, done: !next } : x)),
      );
    }
  };

  const startEdit = (task: Task) => {
    setEditingId(task.id);
    setEditTitle(task.title);
    setEditNote(task.note ?? "");
  };

  const saveEdit = async (id: string) => {
    try {
      await apiFetch(`/api/tasks/${id}`, {
        method: "PATCH",
        body: JSON.stringify({ id, title: editTitle, note: editNote || null }),
      });
      setTasks((prev) =>
        prev.map((x) =>
          x.id === id ? { ...x, title: editTitle, note: editNote || null } : x,
        ),
      );
      setEditingId(null);
    } catch {
      // ignore
    }
  };

  const remove = async (id: string) => {
    setTasks((prev) => prev.filter((x) => x.id !== id));
    try {
      await apiFetch(`/api/tasks/${id}`, { method: "DELETE" });
    } catch {
      // ignore
    }
  };

  const visible = tasks.filter((task) =>
    filter === "all" ? true : filter === "active" ? !task.done : task.done,
  );

  return (
    <div className="card">
      <div className="section-title">
        <span>{t("tasks")}</span>
        <div className="filters">
          {(["all", "active", "done"] as const).map((f) => (
            <button
              key={f}
              className={filter === f ? "active" : ""}
              onClick={() => setFilter(f)}
            >
              {t(`filter_${f}`)}
            </button>
          ))}
        </div>
      </div>
      <div className="row">
        <input
          className="grow"
          placeholder={t("task_title_ph")}
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter") add();
          }}
        />
        <button className="primary" onClick={add} disabled={!title.trim()}>
          {t("add")}
        </button>
      </div>
      {visible.length === 0 ? (
        <p className="muted" style={{ marginTop: 12 }}>
          {t("empty_tasks")}
        </p>
      ) : (
        <ul className="list">
          {visible.map((task) => (
            <li key={task.id}>
              <input
                type="checkbox"
                className="checkbox"
                checked={task.done}
                onChange={() => toggle(task)}
              />
              {editingId === task.id ? (
                <div className="grow" style={{ display: "flex", gap: 8 }}>
                  <input
                    className="grow"
                    value={editTitle}
                    onChange={(e) => setEditTitle(e.target.value)}
                  />
                  <input
                    className="grow"
                    placeholder={t("note")}
                    value={editNote}
                    onChange={(e) => setEditNote(e.target.value)}
                  />
                  <button className="primary" onClick={() => saveEdit(task.id)}>
                    {t("save")}
                  </button>
                  <button className="ghost" onClick={() => setEditingId(null)}>
                    {t("cancel")}
                  </button>
                </div>
              ) : (
                <div className="grow">
                  <div className={`item-title ${task.done ? "done" : ""}`}>
                    {task.title}
                  </div>
                  {task.note && <div className="muted">{task.note}</div>}
                </div>
              )}
              {task.date && <span className="badge">{task.date}</span>}
              {editingId !== task.id && (
                <>
                  <button className="ghost" onClick={() => startEdit(task)}>
                    {t("edit")}
                  </button>
                  <button className="ghost danger" onClick={() => remove(task.id)}>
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
