import type { Metadata } from "next";
import { Suspense } from "react";

import { RsvpForm } from "@/components/RsvpForm";

export const metadata: Metadata = {
  title: "RSVP | Gather",
  // Private links: keep them out of search engines.
  robots: { index: false, follow: false },
};

/** Public: a guest answers their invitation through their private link. */
export default function RsvpPage() {
  return (
    <main className="rsvp-page">
      {/* The token comes from the URL, which is only known at request time. */}
      <Suspense fallback={<div className="rsvp-card"><p className="page-description">Opening your invitation…</p></div>}>
        <RsvpForm />
      </Suspense>
    </main>
  );
}
