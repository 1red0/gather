"use client";

import type { FileEditing } from "@/features/attachments/hooks/useFileEditing";
import { todayIso } from "@/shared/client/format";
import { formatAmount, knownAmount } from "@/shared/client/money";
import type { Currency } from "@/shared/domain/currency";
import { MAX_PAYMENTS } from "@/shared/domain/price";
import { refusalText } from "@/shared/client/error-text";
import { t } from "@/shared/i18n";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { useViewOnly } from "@/shared/ui/ViewOnly";

import { convert } from "../model/item-money";
import { rateOfPayment, type PaymentDraft } from "../model/payment-drafts";
import { PaymentRow } from "./PaymentRow";

/** What the payments add up to, once it is known for all of them, and whether that is more than the price. */
function PaidSoFar({
  worth,
  currency,
  price,
}: {
  worth: Array<number | null>;
  currency: Currency;
  price: number | null;
}) {
  const known = worth.filter((value) => value !== null);
  if (known.length === 0 || known.length < worth.length) return null;
  const total = known.reduce((sum, value) => sum + value, 0);
  const above = price === null ? 0 : total - price;
  return (
    <>
      <small>{t("Paid so far: {amount}", { amount: formatAmount(total, currency) })}</small>
      {above > 0.075 && (
        <small className="is-over">
          {t("{amount} more than the price", { amount: formatAmount(above, currency) })}
        </small>
      )}
    </>
  );
}

/** The payments made for a venue, vendor or item, one by one: when, how much, in which currency. */
export function PaymentsEditor({
  payments,
  onChange,
  currency,
  priced,
  price,
  label,
  hint,
  files,
}: {
  payments: PaymentDraft[];
  onChange: (payments: PaymentDraft[]) => void;
  /** The item's currency: new payments start in it, and others are shown converted to it. */
  currency: Currency;
  /** Whether the item has a price above 0: without one, no payment can be added. */
  priced: boolean;
  /** What all of it costs; null when that isn't known here. */
  price: number | null;
  label: string;
  hint?: string | undefined;
  /** Each payment's receipts. */
  files: FileEditing;
}) {
  const viewOnly = useViewOnly();
  const { exchangeRate } = usePlanner();
  const today = todayIso();
  const update = (index: number, change: Partial<PaymentDraft>) =>
    onChange(payments.map((payment, at) => (at === index ? { ...payment, ...change } : payment)));

  const rateOf = (payment: PaymentDraft) => rateOfPayment(payment, today, exchangeRate);
  /** What it is worth in the item's currency; null when that isn't known yet. */
  const worthOf = (payment: PaymentDraft) => {
    const rate = payment.currency === currency ? 1 : rateOf(payment);
    return rate === null ? null : convert(knownAmount(payment.amount) ?? 0, payment.currency, currency, rate);
  };

  const addPayment = () =>
    onChange([...payments, { key: crypto.randomUUID(), paid_on: today, amount: "", currency, note: "", saved: null }]);

  return (
    <div className="form-field is-wide payments-editor" role="group" aria-labelledby="payments-label" tabIndex={-1}>
      <span id="payments-label">{label}</span>
      {payments.length > 0 && (
        <ol className="payment-rows">
          {payments.map((payment, index) => (
            <PaymentRow
              key={payment.key}
              payment={payment}
              n={index + 1}
              today={today}
              counted={{ currency, rate: rateOf(payment), worth: worthOf(payment) }}
              files={files}
              onChange={(change) => update(index, change)}
              onRemove={() => onChange(payments.filter((_, at) => at !== index))}
            />
          ))}
        </ol>
      )}
      <div className="payment-actions">
        {!viewOnly && (
          <button
            type="button"
            className="button button-secondary"
            disabled={!priced || payments.length >= MAX_PAYMENTS}
            aria-describedby={priced ? undefined : "payments-price-needed"}
            onClick={addPayment}
          >
            + {t("Add payment")}
          </button>
        )}
        <PaidSoFar worth={payments.map(worthOf)} currency={currency} price={price} />
        {viewOnly && !payments.length && <small>{t("No payments yet")}</small>}
      </div>
      {!priced && !viewOnly && (
        <small id="payments-price-needed" className="field-hint">
          {refusalText({ code: "priceNeeded" })}
        </small>
      )}
      {hint && <small className="field-hint">{hint}</small>}
    </div>
  );
}
