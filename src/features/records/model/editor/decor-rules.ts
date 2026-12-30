import { currencyOf } from "@/features/expenses/model/item-money";
import { formatAmount } from "@/shared/client/money";
import { t } from "@/shared/i18n";

import type { FormRules } from "./form-state";

/** Several pieces: what they cost together, so that an offer's total isn't typed as the price of one. */
export function decorRules(item: Record<string, unknown>): Partial<FormRules> {
  const quantity = Number(item.quantity) || 1;
  const price = Number(item.price);
  if (quantity < 2) return {};
  if (!price) return { hints: { price: t("For one piece, not for all {n}.", { n: quantity }) } };
  const currency = currencyOf(item);
  return {
    hints: {
      price: `${quantity} × ${formatAmount(price, currency)} = ${formatAmount(price * quantity, currency)}`,
    },
  };
}
