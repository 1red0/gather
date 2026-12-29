import { PlannerShell } from "@/features/planner/ui/PlannerShell";
import { INSTALLABLE } from "@/shared/site";

export const metadata = INSTALLABLE;

export default function PlannerLayout({ children }: { children: React.ReactNode }) {
  return <PlannerShell>{children}</PlannerShell>;
}
