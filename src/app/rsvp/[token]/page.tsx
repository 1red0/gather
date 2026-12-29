import type { Metadata } from "next";
import { Suspense } from "react";

import { PrivacyLink } from "@/components/PrivacyLink";
import { RsvpForm } from "@/components/RsvpForm";
import { linkPreview } from "@/lib/site";

export const metadata: Metadata = {
  title: "RSVP | Gather",
  // Private links: keep them out of search engines.
  robots: { index: false, follow: false },
  // What the guest sees in the chat where they get the link.
  openGraph: linkPreview(
    { title: "Invitație la nuntă", description: "Deschideți invitația și spuneți-ne dacă veniți." },
    "invitation",
  ),
};

/** Public: a guest answers their invitation through their private link. */
export default function RsvpPage() {
  return (
    <main className="rsvp-page">
      {/* The token comes from the URL, which is only known at request time. */}
      <Suspense
        fallback={
          <div className="rsvp-card">
            <p className="page-description">Se deschide invitația…</p>
          </div>
        }
      >
        <RsvpForm />
      </Suspense>
      <PrivacyLink />
    </main>
  );
}
