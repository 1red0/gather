"use client";

import { t } from "@/shared/i18n";
import { usePlanner } from "@/shared/ui/PlannerContext";

/** An amount in a table; without one, a grey word that says so. */
export function Money({ amount, missing }: { amount: number | null; missing?: string }) {
  const { formatMoney } = usePlanner();
  if (amount === null) return <span className="cell-muted">{missing ?? t("Not priced")}</span>;
  return formatMoney(amount);
}
