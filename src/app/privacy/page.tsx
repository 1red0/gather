import type { Metadata } from "next";
import { connection } from "next/server";
import { Suspense } from "react";

import { PrivacyNotice } from "@/features/privacy/ui/PrivacyNotice";
import { googleEnabled } from "@/server/auth/google";
import { getDb } from "@/server/db";
import { reportError } from "@/server/monitoring";
import { readContact, serverContact } from "@/features/privacy/server/contact";

export const metadata: Metadata = {
  title: "Confidențialitatea datelor | Gather",
  // It names whoever runs the app and their email.
  robots: { index: false },
};

/** Public: what the app does with personal data (GDPR, articles 13 and 14). */
export default function PrivacyPage() {
  return (
    // The contact comes from the database, so that a change shows at once.
    <Suspense
      fallback={
        <main className="login-page">
          <p className="page-description">Se deschide…</p>
        </main>
      }
    >
      <Notice />
    </Suspense>
  );
}

async function Notice() {
  await connection();
  const contact = await getDb()
    .then(readContact)
    .catch((error: unknown) => {
      // The notice has to be readable whatever happens to the database.
      reportError("The contact in the privacy notice could not be read", error);
      return serverContact();
    });
  return <PrivacyNotice controller={contact.name} email={contact.email} google={googleEnabled()} />;
}
