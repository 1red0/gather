import type { Metadata } from "next";

import { ResourcePage } from "@/components/ResourcePage";

export const metadata: Metadata = { title: "Other expenses | Gather" };

export default function OtherExpensesPage() {
  return <ResourcePage resourceKey="other-expenses" />;
}
