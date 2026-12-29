import type { Metadata } from "next";

import { History } from "@/features/history/ui/History";

export const metadata: Metadata = { title: "History | Gather" };

export default function HistoryPage() {
  return <History />;
}
