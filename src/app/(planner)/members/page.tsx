import type { Metadata } from "next";

import { Members } from "@/components/Members";

export const metadata: Metadata = { title: "Members | Gather" };

export default function MembersPage() {
  return <Members />;
}
