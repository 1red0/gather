import type { Metadata } from "next";

import { ResourcePage } from "@/features/records/ui/ResourcePage";

export const metadata: Metadata = { title: "Guests | Gather" };

export default function GuestsPage() {
  return <ResourcePage resourceKey="guests" />;
}
