import type { Metadata } from "next";

import { Accounts } from "@/components/Accounts";

export const metadata: Metadata = { title: "Accounts | Gather" };

export default function AccountsPage() {
  return <Accounts />;
}
