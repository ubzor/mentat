import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import TransactionHistoryPattern, {
  rowsToData,
  type Actions,
  type Data,
  type MoneyDraft,
  type Tx,
} from "@/components/patterns/transaction-history";
import { createMoney, deleteMoney, listMoney, updateMoney } from "@/data/local";
import { useToday } from "@/lib/use-today";
import { useAuth } from "@/store/auth";

/**
 * Stage 0014: the Money tab runs on real data.
 *
 * Reads: `money_entries` from the local DB (react-query, Home/tasks
 * convention) — the offline-first table the sync engine keeps in step with
 * the server. Writes: local-first `createMoney/updateMoney/deleteMoney`
 * (DB + outbox → server) with query invalidation; the global
 * `onDataChanged → invalidateQueries()` in the tabs layout picks up
 * server pulls.
 *
 * `today` (stage-0012 hook) is the window anchor: it flips at midnight,
 * which re-anchors `rowsToData` (current month id + the "today" day-group
 * label) without a restart.
 *
 * Manual add = name + amount + expense/income + category + optional note
 * (the sheet collects them); date = today. Backdating a row is done via
 * voice input, which parses explicit dates.
 */
export default function MoneyScreen() {
  const { user } = useAuth();
  const qc = useQueryClient();
  const today = useToday();

  const { data: entries = [] } = useQuery({
    queryKey: ["money", user?.id],
    queryFn: () => (user ? listMoney(user.id) : []),
    enabled: !!user,
  });

  const data = useMemo<Data | null>(
    () => (user ? rowsToData(entries, today) : null),
    [entries, user, today],
  );

  if (!user || !data) return null;

  const invalidate = () => qc.invalidateQueries();

  const on: Actions = {
    onAdd: (draft: MoneyDraft) => {
      createMoney(user.id, {
        title: draft.title,
        amountCents: draft.amountCents,
        type: draft.type,
        category: draft.category,
        note: draft.note,
        date: draft.date,
      });
      invalidate();
    },

    onUpdate: (tx: Tx, draft: MoneyDraft) => {
      updateMoney(user.id, tx.id, {
        title: draft.title,
        amountCents: draft.amountCents,
        type: draft.type,
        category: draft.category,
        note: draft.note,
        date: draft.date,
      });
      invalidate();
    },

    onDelete: (tx: Tx) => {
      deleteMoney(user.id, tx.id);
      invalidate();
    },
  };

  return <TransactionHistoryPattern data={data} on={on} />;
}
