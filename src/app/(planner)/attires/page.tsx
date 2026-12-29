import type { Metadata } from "next";

import { ResourcePage } from "@/features/records/ui/ResourcePage";

export const metadata: Metadata = { title: "Attire | Gather" };

export default function AttiresPage() {
  return <ResourcePage resourceKey="attires" />;
}
