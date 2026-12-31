/** Another currency picked for an item that has its amounts already: the numbers stay, and may need converting. */
import { feePayload } from "@/features/expenses/model/fee-drafts";
import { convert, currencyOf } from "@/features/expenses/model/item-money";
import { knownAmount, typedAmount } from "@/shared/client/money";
import { plainText } from "@/shared/client/format";
import type { Currency } from "@/shared/domain/currency";

import type { FieldConfig } from "../resource-config";
import type { FormState } from "./form-state";

const moneyFields = (fields: readonly FieldConfig[]) => fields.filter(({ money }) => money).map(({ name }) => name);

/** The currency the amounts were typed in, after one more change; null once they are in the one picked. */
export function typedCurrency(
  fields: readonly FieldConfig[],
  { values, typedIn }: Pick<FormState, "values" | "typedIn">,
  name: string,
  value: unknown,
): Currency | null {
  // An amount typed since is in the new currency: they are seeing to it themselves.
  if (name !== "currency") return moneyFields(fields).includes(name) ? null : typedIn;
  const before = typedIn ?? currencyOf(values);
  return before === value ? null : before;
}

/** The first amount of the form, as an example of what happens to them all; null when there is none. */
export function firstAmount(fields: readonly FieldConfig[], { values, fees, planned }: FormState): number | null {
  const amounts = [
    ...moneyFields(fields).map((name) => knownAmount(plainText(values[name]))),
    ...feePayload(fees).map(({ amount }) => amount),
    ...planned.map(({ amount }) => knownAmount(amount)),
  ];
  return amounts.find((amount) => amount !== null && amount > 0) ?? null;
}

/** Every amount of the form brought to the currency picked. Payments made keep their own currency. */
export function convertedAmounts(
  fields: readonly FieldConfig[],
  { values, fees, planned, typedIn }: FormState,
  ronPerEur: number,
): Partial<FormState> {
  if (!typedIn) return {};
  const converted = (typed: string) => {
    const amount = knownAmount(typed);
    return amount === null ? typed : typedAmount(convert(amount, typedIn, currencyOf(values), ronPerEur));
  };
  return {
    typedIn: null,
    values: {
      ...values,
      ...Object.fromEntries(moneyFields(fields).map((name) => [name, converted(plainText(values[name]))])),
    },
    fees: fees.map((fee) => ({ ...fee, amount: converted(fee.amount) })),
    planned: planned.map((due) => ({ ...due, amount: converted(due.amount) })),
  };
}
