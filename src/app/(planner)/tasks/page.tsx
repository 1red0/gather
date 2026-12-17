import type { Metadata } from "next";

import { ResourcePage } from "@/components/ResourcePage";

export const metadata: Metadata = { title: "To-do | Gather" };

export default function TasksPage() {
  return <ResourcePage resourceKey="tasks" />;
}
