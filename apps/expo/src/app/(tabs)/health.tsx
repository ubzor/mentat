import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useMemo } from "react";
import {
  createMed,
  deleteHealth,
  deleteMed,
  listHealth,
  listMeds,
  logDose,
  logVital,
  updateMed,
} from "@/data/local";
import HealthLogPattern, {
  rowsToData,
  type Actions,
  type Data,
} from "@/components/patterns/medication-reminders";
import { useAuth } from "@/store/auth";

/**
 * Stage 0011: the Health tab runs on real data (same architecture as the
 * Food tab, stage 0006).
 *
 * Reads: `meds` (the user's regimen) + `health_entries` (vitals and
 * "dose taken" events) from the local DB via react-query — the
 * offline-first tables the sync engine keeps in step with the server.
 * Writes: local-first `createMed/updateMed/deleteMed` (regimen) and
 * `logVital/logDose/deleteHealth` (records, DB + outbox → server) with
 * query invalidation; the global `onDataChanged → invalidateQueries()`
 * in the tabs layout picks up server pulls.
 *
 * The screen's "late evening" rule (yesterday's evening + bedtime stay
 * editable while the local time < 06:00) lives in the pattern — the
 * route just passes the date the screen shows.
 */
export default function HealthScreen() {
  const { user } = useAuth();
  const qc = useQueryClient();

  const { data: meds = [] } = useQuery({
    queryKey: ["meds", user?.id],
    queryFn: () => (user ? listMeds(user.id) : []),
    enabled: !!user,
  });
  const { data: health = [] } = useQuery({
    queryKey: ["health", user?.id],
    queryFn: () => (user ? listHealth(user.id) : []),
    enabled: !!user,
  });

  const data = useMemo<Data | null>(
    () => (user ? rowsToData(health, meds) : null),
    [health, meds, user],
  );

  if (!user || !data) return null;

  const invalidate = () => qc.invalidateQueries();

  const on: Actions = {
    onVitalSave: (kind, date, slot, values) => {
      logVital(user.id, kind, date, slot, values);
      invalidate();
    },

    onDoseTaken: (date, med) => {
      logDose(user.id, med.id, med.name, med.slot, date);
      invalidate();
    },

    onDoseUndo: (eventId) => {
      deleteHealth(user.id, eventId);
      invalidate();
    },

    onMedSave: (input) => {
      if (input.id) {
        updateMed(user.id, input.id, {
          name: input.name,
          qty: input.qty,
          unit: input.unit,
          amount: input.amount,
          slot: input.slot,
          time: input.time,
        });
      } else {
        createMed(user.id, {
          name: input.name,
          qty: input.qty,
          unit: input.unit,
          amount: input.amount,
          slot: input.slot,
          time: input.time,
        });
      }
      invalidate();
    },

    onMedDelete: (id) => {
      deleteMed(user.id, id);
      invalidate();
    },
  };

  return <HealthLogPattern data={data} on={on} />;
}
