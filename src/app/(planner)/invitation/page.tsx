import type { Metadata } from "next";

import { InvitationPage } from "@/features/guests/ui/invitations/InvitationPage";

export const metadata: Metadata = { title: "The invitation | Gather" };

export default function InvitationRoute() {
  return <InvitationPage />;
}
