import type { ReactNode } from "react";

import { PlannerLink } from "@/shared/ui/PlannerLink";

/** A link of the frame, marked when its page is the open one. */
export function NavLink({
  href,
  active,
  className = "",
  label,
  children,
}: {
  href: string;
  active: boolean;
  className?: string;
  /** What screen readers say, when it isn't the text inside. */
  label?: string;
  children: ReactNode;
}) {
  const classes = [className, active ? "active" : ""].filter(Boolean).join(" ");
  return (
    <PlannerLink
      href={href}
      className={classes || undefined}
      aria-current={active ? "page" : undefined}
      aria-label={label}
    >
      {children}
    </PlannerLink>
  );
}
