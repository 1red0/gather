import type { Metadata } from "next";

import { ResourcePage } from "@/features/records/ui/ResourcePage";

export const metadata: Metadata = { title: "To-do | Gather" };

export default function TasksPage() {
  return <ResourcePage resourceKey="tasks" />;
}
