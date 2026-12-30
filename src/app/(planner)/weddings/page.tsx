import type { Metadata } from "next";

import { Weddings } from "@/features/weddings/ui/Weddings";

export const metadata: Metadata = { title: "Weddings | Gather" };

export default function WeddingsPage() {
  return <Weddings />;
}
