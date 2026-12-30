"use client";

import { t } from "@/shared/i18n";
import { usePlanner } from "@/shared/ui/PlannerContext";

import type { ExpenseReport } from "../model/expense-report";
import { estimateText, soFarText } from "../model/guests-counted";

/** The budget so far and the estimated value, each with how many guests it counts. */
export function BothTotals({ report, estimate }: { report: ExpenseReport; estimate: ExpenseReport }) {
  const { formatMoney } = usePlanner();
  return (
    <>
      <p className="eyebrow">{t("BUDGET SO FAR")}</p>
      <strong>{formatMoney(report.total)}</strong>
      <span>{soFarText(report)}</span>
      <p className="eyebrow">{t("ESTIMATED VALUE")}</p>
      <strong className="estimated-value">{formatMoney(estimate.total)}</strong>
      <span>{estimateText(estimate, report)}</span>
    </>
  );
}
