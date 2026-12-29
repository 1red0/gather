import type { Metadata } from "next";

import { Accounts } from "@/features/accounts/ui/Accounts";

export const metadata: Metadata = { title: "Accounts | Gather" };

export default function AccountsPage() {
  return <Accounts />;
}
