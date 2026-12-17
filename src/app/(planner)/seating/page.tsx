import type { Metadata } from "next";

import { Seating } from "@/components/Seating";

export const metadata: Metadata = { title: "Seating plan | Gather" };

export default function SeatingPage() {
  return <Seating />;
}
