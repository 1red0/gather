import type { Metadata } from "next";

import { Expenses } from "@/components/Expenses";

export const metadata: Metadata = { title: "Expenses | Gather" };

export default function ExpensesPage() {
  return <Expenses />;
}
