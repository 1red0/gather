import type { Metadata } from "next";

import { ResourcePage } from "@/features/records/ui/ResourcePage";

export const metadata: Metadata = { title: "Entertainment | Gather" };

export default function EntertainmentsPage() {
  return <ResourcePage resourceKey="entertainments" />;
}
