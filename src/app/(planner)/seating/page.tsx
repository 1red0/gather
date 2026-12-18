import type { Metadata } from "next";

import { Seating } from "@/components/Seating";

export const metadata: Metadata = { title: "Tables & seating | Gather" };

export default function SeatingPage() {
  return <Seating />;
}
