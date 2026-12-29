import type { Metadata } from "next";

import { Expenses } from "@/features/expenses/ui/Expenses";

export const metadata: Metadata = { title: "Expenses | Gather" };

export default function ExpensesPage() {
  return <Expenses />;
}
