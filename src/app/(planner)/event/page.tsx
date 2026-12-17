import type { Metadata } from "next";

import { EventSettings } from "@/components/EventSettings";

export const metadata: Metadata = { title: "Evenimentul | Gather" };

export default function EventPage() {
  return <EventSettings />;
}
