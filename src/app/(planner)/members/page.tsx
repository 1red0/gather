import type { Metadata } from "next";

import { Members } from "@/features/weddings/ui/Members";

export const metadata: Metadata = { title: "Members | Gather" };

export default function MembersPage() {
  return <Members />;
}
