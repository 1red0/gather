import type { Metadata } from "next";

import { Seating } from "@/features/seating/ui/Seating";

export const metadata: Metadata = { title: "Tables & seating | Gather" };

export default function SeatingPage() {
  return <Seating />;
}
