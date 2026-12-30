"use client";

import { FALLBACK_RATE } from "@/shared/domain/currency";
import { t } from "@/shared/i18n";
import { usePlanner } from "@/shared/ui/PlannerContext";

import { useWeddingBudget } from "../hooks/useWeddingBudget";
import { compareWithBudget, type BudgetComparison } from "../model/wedding-budget";

/** "1,200 RON left in the budget", or how far over it the costs are. */
export const budgetText = ({ over, left }: BudgetComparison, formatMoney: (value: number) => string) =>
  over > 0
    ? t("Over budget by {amount}", { amount: formatMoney(over) })
    : t("{amount} left in the budget", { amount: formatMoney(left) });

/** The dashboard's line under the estimated value; nothing without a budget. */
export function BudgetLine({ total }: { total: number }) {
  const { exchangeRate, formatMoney } = usePlanner();
  const { budget } = useWeddingBudget();
  if (!budget || (budget.currency === "EUR" && !exchangeRate)) return null;
  const compared = compareWithBudget(budget, total, exchangeRate?.rate ?? FALLBACK_RATE.rate);
  if (!compared) return null;
  return (
    <span className={`budget-line${compared.over > 0 ? " is-over" : ""}`}>{budgetText(compared, formatMoney)}</span>
  );
}
