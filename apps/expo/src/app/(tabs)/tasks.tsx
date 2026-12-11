import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import {
  Pressable,
  ScrollView,
  Text as RNText,
  TextInput,
  View,
} from "react-native";
import {
  createTask,
  deleteTask,
  listTasks,
  updateTask,
} from "@/data/local";
import { useLocale } from "@/i18n";
import { useAuth } from "@/store/auth";
import { Card, MutedText } from "@/components/ui-kit";

type Filter = "all" | "active" | "done";

const inputStyle =
  "rounded-xl border border-gray-300 bg-white px-3 py-2 text-gray-900";

export default function TasksScreen() {
  const { t } = useLocale();
  const { user } = useAuth();
  const qc = useQueryClient();
  const [filter, setFilter] = useState<Filter>("active");
  const [adding, setAdding] = useState(false);
  const [title, setTitle] = useState("");
  const [note, setNote] = useState("");
  const [date, setDate] = useState("");

  const { data: tasks = [] } = useQuery({
    queryKey: ["tasks", user?.id],
    queryFn: () => (user ? listTasks(user.id) : []),
    enabled: !!user,
  });

  const visible = tasks.filter((x) =>
    filter === "all" ? true : filter === "active" ? !x.done : x.done,
  );

  const add = () => {
    if (!user || !title.trim()) return;
    createTask(user.id, {
      title: title.trim(),
      note: note.trim() || null,
      date: date.trim() || null,
    });
    qc.invalidateQueries();
    setTitle("");
    setNote("");
    setDate("");
    setAdding(false);
  };

  const toggle = (id: string, done: boolean) => {
    if (!user) return;
    updateTask(user.id, id, { done });
    qc.invalidateQueries();
  };

  const remove = (id: string) => {
    if (!user) return;
    deleteTask(user.id, id);
    qc.invalidateQueries();
  };

  const filters: { key: Filter; label: string }[] = [
    { key: "active", label: t("filter_active") },
    { key: "done", label: t("filter_done") },
    { key: "all", label: t("filter_all") },
  ];

  return (
    <ScrollView className="flex-1 gap-3 bg-gray-50 p-4">
      <View className="flex-row gap-2">
        {filters.map((f) => (
          <Pressable
            key={f.key}
            onPress={() => setFilter(f.key)}
            className={`rounded-full px-3 py-1.5 ${
              filter === f.key ? "bg-blue-600" : "bg-white"
            }`}
          >
            <RNText
              className={`text-sm ${
                filter === f.key ? "font-semibold text-white" : "text-gray-600"
              }`}
            >
              {f.label}
            </RNText>
          </Pressable>
        ))}
      </View>

      {!adding ? (
        <Pressable
          onPress={() => setAdding(true)}
          className="rounded-xl border border-dashed border-gray-300 bg-white px-4 py-3"
        >
          <RNText className="text-gray-500">+ {t("add")}</RNText>
        </Pressable>
      ) : (
        <Card>
          <TextInput
            className={inputStyle}
            placeholder={t("task_title_ph")}
            placeholderTextColor="#9ca3af"
            value={title}
            onChangeText={setTitle}
          />
          <TextInput
            className={`mt-2 ${inputStyle}`}
            placeholder={t("note")}
            placeholderTextColor="#9ca3af"
            value={note}
            onChangeText={setNote}
          />
          <TextInput
            className={`mt-2 ${inputStyle}`}
            placeholder={`${t("date")} (YYYY-MM-DD)`}
            placeholderTextColor="#9ca3af"
            value={date}
            onChangeText={setDate}
          />
          <View className="mt-3 flex-row gap-2">
            <Pressable
              onPress={add}
              disabled={!title.trim()}
              className={`flex-1 items-center rounded-xl bg-blue-600 py-2 ${
                !title.trim() ? "opacity-50" : ""
              }`}
            >
              <RNText className="font-semibold text-white">{t("save")}</RNText>
            </Pressable>
            <Pressable
              onPress={() => setAdding(false)}
              className="flex-1 items-center rounded-xl border border-gray-300 py-2"
            >
              <RNText className="text-gray-700">{t("cancel")}</RNText>
            </Pressable>
          </View>
        </Card>
      )}

      {visible.length === 0 && (
        <MutedText className="text-center">{t("empty_tasks")}</MutedText>
      )}

      {visible.map((task) => (
        <TaskRow
          key={task.id}
          id={task.id}
          title={task.title}
          note={task.note}
          date={task.date}
          done={task.done}
          onToggle={() => toggle(task.id, !task.done)}
          onDelete={() => remove(task.id)}
          onEdit={(patch) => {
            if (!user) return;
            updateTask(user.id, task.id, patch);
            qc.invalidateQueries();
          }}
        />
      ))}
    </ScrollView>
  );
}

function TaskRow({
  id,
  title,
  note,
  date,
  done,
  onToggle,
  onDelete,
  onEdit,
}: {
  id: string;
  title: string;
  note: string | null;
  date: string | null;
  done: boolean;
  onToggle: () => void;
  onDelete: () => void;
  onEdit: (patch: {
    title?: string;
    note?: string | null;
    date?: string | null;
  }) => void;
}) {
  const { t } = useLocale();
  const [editing, setEditing] = useState(false);
  const [draftTitle, setDraftTitle] = useState(title);
  const [draftNote, setDraftNote] = useState(note ?? "");
  const [draftDate, setDraftDate] = useState(date ?? "");

  return (
    <Card>
      {!editing ? (
        <View>
          <View className="flex-row items-center gap-3">
            <Pressable
              onPress={onToggle}
              className={`h-6 w-6 items-center justify-center rounded-full border ${
                done ? "border-blue-600 bg-blue-600" : "border-gray-300"
              }`}
            >
              {done && <RNText className="text-xs font-bold text-white">✓</RNText>}
            </Pressable>
            <View className="flex-1">
              <RNText
                className={`text-base ${
                  done ? "text-gray-400 line-through" : "text-gray-900"
                }`}
              >
                {title}
              </RNText>
              {(note || date) && (
                <MutedText>
                  {[note, date].filter(Boolean).join(" · ")}
                </MutedText>
              )}
            </View>
            <Pressable onPress={() => {
              setDraftTitle(title);
              setDraftNote(note ?? "");
              setDraftDate(date ?? "");
              setEditing(true);
            }} className="rounded-lg px-2 py-1">
              <RNText className="text-sm text-blue-600">{t("edit")}</RNText>
            </Pressable>
            <Pressable onPress={onDelete} className="rounded-lg px-2 py-1">
              <RNText className="text-sm text-red-600">{t("delete")}</RNText>
            </Pressable>
          </View>
        </View>
      ) : (
        <View>
          <TextInput
            className={inputStyle}
            value={draftTitle}
            onChangeText={setDraftTitle}
          />
          <TextInput
            className={`mt-2 ${inputStyle}`}
            placeholder={t("note")}
            placeholderTextColor="#9ca3af"
            value={draftNote}
            onChangeText={setDraftNote}
          />
          <TextInput
            className={`mt-2 ${inputStyle}`}
            placeholder={`${t("date")} (YYYY-MM-DD)`}
            placeholderTextColor="#9ca3af"
            value={draftDate}
            onChangeText={setDraftDate}
          />
          <View className="mt-3 flex-row gap-2">
            <Pressable
              onPress={() => {
                onEdit({
                  title: draftTitle.trim() || title,
                  note: draftNote.trim() || null,
                  date: draftDate.trim() || null,
                });
                setEditing(false);
              }}
              disabled={!draftTitle.trim()}
              className={`flex-1 items-center rounded-xl bg-blue-600 py-2 ${
                !draftTitle.trim() ? "opacity-50" : ""
              }`}
            >
              <RNText className="font-semibold text-white">{t("save")}</RNText>
            </Pressable>
            <Pressable
              onPress={() => setEditing(false)}
              className="flex-1 items-center rounded-xl border border-gray-300 py-2"
            >
              <RNText className="text-gray-700">{t("cancel")}</RNText>
            </Pressable>
          </View>
        </View>
      )}
    </Card>
  );
}
