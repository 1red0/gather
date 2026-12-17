import type { Metadata } from "next";

import { LoginForm } from "@/components/LoginForm";

export const metadata: Metadata = { title: "Autentificare | Gather" };

export default function LoginPage() {
  return <LoginForm />;
}
