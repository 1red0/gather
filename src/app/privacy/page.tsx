import type { Metadata } from "next";

import { PrivacyNotice } from "@/components/PrivacyNotice";
import { googleEnabled } from "@/lib/auth/google";

export const metadata: Metadata = {
  title: "Confidențialitatea datelor | Gather",
  // It names whoever runs the app and their email.
  robots: { index: false },
};

const setting = (name: "PRIVACY_CONTROLLER" | "SUPPORT_EMAIL") => process.env[name]?.trim() || null;

/** Public: what the app does with personal data (GDPR, articles 13 and 14). */
export default function PrivacyPage() {
  return <PrivacyNotice controller={setting("PRIVACY_CONTROLLER")} email={setting("SUPPORT_EMAIL")} google={googleEnabled()} />;
}
