import type { Metadata } from "next";

import { ResourcePage } from "@/features/records/ui/ResourcePage";

export const metadata: Metadata = { title: "Venues | Gather" };

export default function VenuesPage() {
  return <ResourcePage resourceKey="venues" />;
}
