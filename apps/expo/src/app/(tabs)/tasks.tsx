import CalendarAgendaPattern from "@/components/patterns/calendar-agenda";

// Stage 0007: the Tasks tab is the reconstructed gluestack "Calendar
// agenda" pattern screen (sample data, self-contained). The old
// local-CRUD surface is removed for this stage — it will be reworked
// against this surface later.
export default function TasksScreen() {
  return <CalendarAgendaPattern />;
}
