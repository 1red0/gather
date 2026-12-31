import type { ReactNode } from "react";

import { PlannerLink } from "@/shared/ui/PlannerLink";

/** A line of a panel's list: what is counted on the left, the count on the right. With `href` it leads to what is counted. */
export function MixRow({ value, href, children }: { value: number; href?: string; children: ReactNode }) {
  const row = (
    <>
      <span>{children}</span>
      <strong>{value}</strong>
    </>
  );
  if (!href) return <div className="mix-row">{row}</div>;
  return (
    <PlannerLink className="mix-row" href={href}>
      {row}
    </PlannerLink>
  );
}
