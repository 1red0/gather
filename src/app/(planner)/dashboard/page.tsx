import type { Metadata } from "next";

import { Dashboard } from "@/features/dashboard/ui/Dashboard";

export const metadata: Metadata = { title: "Dashboard | Gather" };

export default function DashboardPage() {
  return <Dashboard />;
}
