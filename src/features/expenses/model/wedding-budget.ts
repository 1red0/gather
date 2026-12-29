import type { WeddingBudget } from "@/shared/domain/schemas/event";

import { convert, ROUNDING_RON } from "./item-money";

/** The budget against the estimated total, in RON for formatMoney. */
export interface BudgetComparison {
  limit: number;
  /** What can still be spent; 0 when the costs are over. */
  left: number;
  /** How far over the costs are; 0 when they fit. */
  over: number;
  /** How much of the budget the costs take, up to 100. */
  percent: number;
}

/** Null without a budget. One in EUR counts at today's rate. */
export function compareWithBudget(
  { amount, currency }: WeddingBudget,
  total: number,
  ronPerEur: number,
): BudgetComparison | null {
  if (amount === null) return null;
  const limit = convert(amount, currency, "RON", ronPerEur);
  const left = limit - total;
  const fits = left >= -ROUNDING_RON;
  return {
    limit,
    left: fits ? Math.max(0, left) : 0,
    over: fits ? 0 : -left,
    percent: Math.min(100, (total / limit) * 100),
  };
}
