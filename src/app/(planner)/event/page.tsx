import type { Metadata } from "next";

import { EventSettings } from "@/features/event/ui/EventSettings";

export const metadata: Metadata = { title: "Evenimentul | Gather" };

export default function EventPage() {
  return <EventSettings />;
}
