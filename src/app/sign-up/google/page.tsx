import type { Metadata } from "next";

import { GoogleSignUp } from "@/features/accounts/ui/GoogleSignUp";

export const metadata: Metadata = {
  title: "Cont nou | Gather",
  // A step in the middle of signing up with Google.
  robots: { index: false },
};

export default function GoogleSignUpPage() {
  return <GoogleSignUp />;
}
