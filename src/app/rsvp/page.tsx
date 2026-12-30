import type { Metadata } from "next";

import { NoSuchLink } from "@/features/rsvp/ui/form/LinkProblem";

export const metadata: Metadata = { title: "Invitație la nuntă | Gather", robots: { index: false, follow: false } };

/** A guest's link that was cut right before its code. */
export default function CutRsvpLinkPage() {
  return (
    <main className="rsvp-page">
      <NoSuchLink />
    </main>
  );
}
