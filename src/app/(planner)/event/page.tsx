import type { Metadata } from "next";

import { EventSettings } from "@/features/event/ui/EventSettings";

export const metadata: Metadata = { title: "The event | Gather" };

export default function EventPage() {
  return <EventSettings />;
}
