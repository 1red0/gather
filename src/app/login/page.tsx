import type { Metadata } from "next";

import { LoginForm } from "@/components/LoginForm";

export const metadata: Metadata = { title: "Sign in | Gather" };

export default function LoginPage() {
  return <LoginForm />;
}
