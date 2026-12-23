import type { Metadata } from "next";

import { NewPassword } from "@/components/NewPassword";

export const metadata: Metadata = { title: "Parolă nouă | Gather" };

export default function NewPasswordPage() {
  return <NewPassword />;
}
