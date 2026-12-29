import type { Metadata } from "next";
import { Suspense } from "react";

import { InviteCard } from "@/features/weddings/ui/InviteCard";
import { SignInDecor } from "@/shared/appearance/Look";
import { PrivacyLink } from "@/features/privacy/ui/PrivacyLink";
import { linkPreview } from "@/shared/site";

export const metadata: Metadata = {
  title: "Invitație | Gather",
  // Private links: keep them out of search engines.
  robots: { index: false, follow: false },
  openGraph: linkPreview({
    title: "Invitație la planul unei nunți | Gather",
    description: "Cineva te invită să ajuți la planificarea unei nunți.",
  }),
};

/** Public: someone invited to a wedding joins it, after signing in or making an account. */
export default function InvitePage() {
  return (
    <main className="login-page">
      <SignInDecor />
      {/* The token comes from the URL, which is only known at request time. */}
      <Suspense
        fallback={
          <div className="login-card">
            <p className="page-description">Se deschide invitația…</p>
          </div>
        }
      >
        <InviteCard />
      </Suspense>
      <PrivacyLink />
    </main>
  );
}
