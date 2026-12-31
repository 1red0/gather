import type { Metadata } from "next";

import { DayPlan } from "@/features/day-plan/ui/DayPlan";

export const metadata: Metadata = { title: "Day plan | Gather" };

export default function DayPlanPage() {
  return <DayPlan />;
}
