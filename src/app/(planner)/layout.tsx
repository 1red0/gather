import { PlannerShell } from "@/components/PlannerShell";
import { INSTALLABLE } from "@/lib/site";

export const metadata = INSTALLABLE;

export default function PlannerLayout({ children }: { children: React.ReactNode }) {
  return <PlannerShell>{children}</PlannerShell>;
}
