import type { ReactNode } from "react";

/** A line of a panel's list: what is counted on the left, the count on the right. */
export function MixRow({ value, children }: { value: number; children: ReactNode }) {
  return (
    <div className="mix-row">
      <span>{children}</span>
      <strong>{value}</strong>
    </div>
  );
}
