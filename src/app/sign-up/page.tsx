import type { Metadata } from "next";

import { SignUpForm } from "@/components/SignUpForm";
import { googleEnabled } from "@/lib/auth/google";

export const metadata: Metadata = { title: "Cont nou | Gather" };

export default function SignUpPage() {
  return <SignUpForm google={googleEnabled()} />;
}
