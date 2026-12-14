import MedicationRemindersPattern from "@/components/patterns/medication-reminders";

// Stage 0009: the Health tab is the reconstructed gluestack
// "medication-reminders" pattern screen (sample data, self-contained).
// Stage 0007's FitnessTodayPattern is replaced here but kept in
// `components/patterns/`. Not part of the web service in this stage.
export default function HealthScreen() {
  return <MedicationRemindersPattern />;
}
