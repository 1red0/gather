import type { Metadata } from "next";

import { NewPassword } from "@/features/accounts/ui/NewPassword";

export const metadata: Metadata = { title: "Parolă nouă | Gather" };

export default function NewPasswordPage() {
  return <NewPassword />;
}
