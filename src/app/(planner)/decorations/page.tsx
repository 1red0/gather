import type { Metadata } from "next";

import { ResourcePage } from "@/features/records/ui/ResourcePage";

export const metadata: Metadata = { title: "Decor | Gather" };

export default function DecorationsPage() {
  return <ResourcePage resourceKey="decorations" />;
}
