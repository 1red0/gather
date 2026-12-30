"use client";

import { CURRENCIES, type Currency } from "@/shared/domain/currency";
import { t } from "@/shared/i18n";
import { AmountInput, AmountRead } from "@/shared/ui/AmountInput";

export interface AmountTyped {
  amount: string;
  currency: Currency;
}

/** An amount and its currency, side by side in a small dialog. */
export function AmountFields({
  typed,
  invalid = false,
  onChange,
}: {
  typed: AmountTyped;
  invalid?: boolean;
  onChange: (typed: AmountTyped) => void;
}) {
  return (
    <div className="budget-fields">
      <label className={`form-field${invalid ? " is-invalid" : ""}`}>
        <span>{t("Amount")}</span>
        <AmountInput
          name="amount"
          aboveZero
          value={typed.amount}
          aria-invalid={invalid || undefined}
          onChange={(amount) => onChange({ ...typed, amount })}
        />
        {!invalid && <AmountRead typed={typed.amount} currency={typed.currency} aboveZero />}
      </label>
      <label className="form-field">
        <span>{t("Currency")}</span>
        <select
          name="currency"
          value={typed.currency}
          onChange={(event) => onChange({ ...typed, currency: event.target.value as Currency })}
        >
          {CURRENCIES.map((option) => (
            <option key={option} value={option}>
              {option}
            </option>
          ))}
        </select>
      </label>
    </div>
  );
}
