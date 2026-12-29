import type { Metadata } from "next";

import { Calendar } from "@/features/calendar/ui/Calendar";

export const metadata: Metadata = { title: "Calendar | Gather" };

export default function CalendarPage() {
  return <Calendar />;
}
