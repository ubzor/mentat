import { useQuery, useQueryClient } from "@tanstack/react-query";
import { router } from "expo-router";
import { useMemo } from "react";
import {
  consumeStock,
  createMed,
  deleteHealth,
  deleteMed,
  listHealth,
  listMeds,
  logDose,
  logVital,
  setMedStockByName,
  updateMed,
} from "@/data/local";
import HealthLogPattern, {
  rowsToData,
  type Actions,
  type Data,
} from "@/components/patterns/medication-reminders";
import { useToday } from "@/lib/use-today";
import { syncNow } from "@/data/sync";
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
 * in the tabs layout picks up server pulls. `onSync` exposes
 * `syncNow()` so the screen can confirm each write reached the server
 * before showing its top success notification.
 *
 * The screen's "late evening" rule (yesterday's evening + bedtime stay
 * editable while the local time < 06:00) lives in the pattern — the
 * route just passes the date the screen shows.
 */
export default function HealthScreen() {
  const { user } = useAuth();
  const qc = useQueryClient();
  // Stage 0012: the local day, flipping at midnight (timer + foreground
  // re-check) — it is the 7-day window's anchor and a memo dep, so the
  // window slides to the new day when the calendar rolls over.
  const today = useToday();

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
    () => (user ? rowsToData(health, meds, today) : null),
    [health, meds, user, today],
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
      // user-feedback round: the "in stock" count drops by the dose
      // qty the moment the window is marked taken (no-op when the
      // med's stock is not tracked)
      consumeStock(user.id, med.id, med.qty);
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
          stockCount: input.stockCount ?? null,
          slot: input.slot,
          time: input.time,
        });
      } else {
        createMed(user.id, {
          name: input.name,
          qty: input.qty,
          unit: input.unit,
          amount: input.amount,
          stockCount: input.stockCount ?? null,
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

    // Stage 0016 round 2: the stock card's "Пополнить" form — sets the
    // shared supply of a med name (the tracking row, or the first row
    // of that name when tracking starts)
    onStockSet: (name, stockCount) => {
      setMedStockByName(user.id, name, stockCount);
      invalidate();
    },

    // User-feedback round: the screen calls this after every write and
    // shows the top success notification only when the server
    // acknowledged (push of the outbox + pull succeeded).
    onSync: () => syncNow(),

    // Stage 0017 (+revision): the header's ChartLine button pushes the
    // Health charts page INSIDE the Health tab's nested Stack — the
    // bottom tab bar stays attached, and tapping the «Здоровье» tab
    // item (or Android back) returns to this main page.
    onOpenCharts: () => router.push("/health/charts"),
  };

  return <HealthLogPattern data={data} on={on} />;
}
