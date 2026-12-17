import type { Metadata } from "next";

import { ResourcePage } from "@/components/ResourcePage";

export const metadata: Metadata = { title: "Guests | Gather" };

export default function GuestsPage() {
  return <ResourcePage resourceKey="guests" />;
}
