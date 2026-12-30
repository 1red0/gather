/**
 * Money paid beyond what something costs: a deposit above a restaurant's
 * estimate, a slip of the finger, or a payment for something without a price.
 * It is spent all the same, so the budget counts it.
 */
import type { PaidInRon, PaidRecord } from "@/shared/domain/records";
import { t } from "@/shared/i18n";

import type { ExpenseRow } from "./expense-report";
import { currencyOf } from "./item-money";
import { paidShown } from "./venues";

/**
 * More than a rounded cent or two of the item's own currency (a ban is a fifth
 * of a euro cent). Measured there, it is the same whatever currency is shown.
 */
const isReal = (above: number, record: PaidRecord & PaidInRon) =>
  above * (record.own_scale ?? 1) > (currencyOf(record) === "EUR" ? 0.015 : 0.075);

/** What was paid above the cost, in RON; all of it while there is no cost, and nothing for a rounded cent. */
export function paidAbove(cost: number | null, record: PaidRecord & PaidInRon): number {
  if (!cost) return paidShown(record);
  const above = (record.amount_paid ?? 0) - cost;
  return isReal(above, record) ? above : 0;
}

/** The budget's row for it, if there is any. */
export function paidAboveRows(
  shown: Pick<ExpenseRow, "category" | "subcategory" | "item">,
  cost: number | null,
  record: PaidRecord & PaidInRon,
): ExpenseRow[] {
  const amount = paidAbove(cost, record);
  if (amount === 0) return [];
  return [{ ...shown, basis: cost ? t("Paid above the cost") : t("Already paid"), amount }];
}
