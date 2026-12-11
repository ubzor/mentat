import TransactionHistoryPattern from "@/components/patterns/transaction-history";

// Stage 0005: the Money tab is the reconstructed gluestack "Transaction
// history" pattern screen (sample data, self-contained). The old
// local-CRUD surface is removed for this stage — it will be reworked
// against this surface later. The Home tab's money card still reads the
// local `money` table.
export default function MoneyScreen() {
  return <TransactionHistoryPattern />;
}
