"use client";

import { useState } from "react";

import { type Access, receiptsOf, usualBudget } from "@/shared/domain/members";

/** What someone new may do, as it is chosen: seeing the budget goes with the role until it is ticked otherwise. */
export function useAccess() {
  const [access, setAccess] = useState<Access>({ role: "viewer", receipts: "none", budget: usualBudget("viewer") });
  const change = (some: Partial<Access>) =>
    setAccess((current) => ({ ...current, ...(some.role && { budget: usualBudget(some.role) }), ...some }));
  return { access, change, chosen: { ...access, receipts: receiptsOf(access) } };
}
