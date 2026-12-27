import type { Metadata } from "next";

import { GoogleSignUp } from "@/components/GoogleSignUp";

export const metadata: Metadata = { title: "Cont nou | Gather" };

export default function GoogleSignUpPage() {
  return <GoogleSignUp />;
}
