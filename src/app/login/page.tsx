import type { Metadata } from "next";

import { LoginForm } from "@/components/LoginForm";
import { googleEnabled } from "@/lib/auth/google";

export const metadata: Metadata = { title: "Autentificare | Gather" };

export default function LoginPage() {
  return <LoginForm google={googleEnabled()} />;
}
