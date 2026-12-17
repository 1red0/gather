import type { Metadata } from "next";

import { ResourcePage } from "@/components/ResourcePage";

export const metadata: Metadata = { title: "Tables | Gather" };

export default function TablesPage() {
  return <ResourcePage resourceKey="tables" />;
}
