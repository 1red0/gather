import type { Metadata } from "next";

import { ResourcePage } from "@/components/ResourcePage";

export const metadata: Metadata = { title: "Entertainment | Gather" };

export default function EntertainmentsPage() {
  return <ResourcePage resourceKey="entertainments" />;
}
