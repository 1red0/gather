import type { Metadata } from "next";

import { SignUpForm } from "@/components/SignUpForm";

export const metadata: Metadata = { title: "Cont nou | Gather" };

export default function SignUpPage() {
  return <SignUpForm />;
}
