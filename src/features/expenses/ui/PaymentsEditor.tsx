"use client";

import { convert, formatIn, type PaymentRecord } from "../model/item-money";
import { todayIso } from "@/shared/client/format";
import { CURRENCIES, type Currency } from "@/shared/domain/currency";
import { PRICE_NEEDED } from "@/shared/domain/price";
import { t } from "@/shared/i18n";

import { AttachmentList, type FileEditing } from "@/features/attachments/ui/Attachments";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { lockProps, useViewOnly } from "@/shared/ui/ViewOnly";

/** One payment as edited: the amount stays text until the form is saved. */
export interface PaymentDraft {
  /** Unique in the form, so removing a row never moves another row's typing. */
  key: string;
  id?: number;
  paid_on: string;
  amount: string;
  currency: Currency;
  note: string;
  /** The rate it was saved with, and the day that rate belongs to. */
  saved: { rate: number; paid_on: string } | null;
}

/** Most payments one item can list (the server's limit too). */
export const MAX_PAYMENTS = 60;

export const paymentDrafts = (payments: unknown): PaymentDraft[] =>
  Array.isArray(payments)
    ? (payments as PaymentRecord[]).map((payment) => ({
        key: `saved-${payment.id}`,
        id: payment.id,
        paid_on: payment.paid_on,
        amount: String(payment.amount),
        currency: payment.currency,
        note: payment.note ?? "",
        saved: payment.rate == null ? null : { rate: Number(payment.rate), paid_on: payment.paid_on },
      }))
    : [];

export const paymentPayload = (payments: PaymentDraft[]) =>
  payments.map(({ id, paid_on, amount, currency, note }) => ({
    id,
    paid_on,
    amount: Number(amount),
    currency,
    note: note.trim() || null,
  }));

/** The payments made for a venue, vendor or item, one by one: when, how much, in which currency. */
export function PaymentsEditor({
  payments,
  onChange,
  currency,
  priced,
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
  label: string;
  hint?: string;
  /** Each payment's receipts. */
  files: FileEditing;
}) {
  const viewOnly = useViewOnly();
  const { exchangeRate } = usePlanner();
  const today = todayIso();
  const update = (index: number, change: Partial<PaymentDraft>) =>
    onChange(payments.map((payment, at) => (at === index ? { ...payment, ...change } : payment)));

  /** The rate a payment counts at: its own day's, or today's for one made today; null when only the server knows it. */
  const rateOf = (payment: PaymentDraft) =>
    payment.saved?.paid_on === payment.paid_on
      ? payment.saved.rate
      : payment.paid_on === today && exchangeRate?.source === "BNR"
        ? exchangeRate.rate
        : null;
  /** What it is worth in the item's currency; null when that isn't known yet. */
  const worth = (payment: PaymentDraft) => {
    const rate = payment.currency === currency ? 1 : rateOf(payment);
    return rate == null ? null : convert(Number(payment.amount) || 0, payment.currency, currency, rate);
  };
  const values = payments.map(worth);
  const total = values.reduce<number>((sum, value) => sum + (value ?? 0), 0);

  const addPayment = () =>
    onChange([...payments, { key: crypto.randomUUID(), paid_on: today, amount: "", currency, note: "", saved: null }]);

  return (
    <div className="form-field is-wide payments-editor" role="group" aria-labelledby="payments-label">
      <span id="payments-label">{label}</span>
      {payments.length > 0 && (
        <ol className="payment-rows">
          {payments.map((payment, index) => {
            const n = index + 1;
            const rate = rateOf(payment);
            const value = values[index];
            return (
              <li key={payment.key} className={`payment-row${viewOnly ? " is-locked" : ""}`}>
                <input
                  type="date"
                  className="payment-date"
                  aria-label={t("Payment {n}: date", { n })}
                  required
                  max={today}
                  {...lockProps(viewOnly, viewOnly)}
                  value={payment.paid_on}
                  onChange={(event) => update(index, { paid_on: event.target.value })}
                />
                <input
                  type="number"
                  className="payment-amount"
                  aria-label={t("Payment {n}: amount", { n })}
                  placeholder={t("Amount")}
                  required
                  min={0.01}
                  step="0.01"
                  inputMode="decimal"
                  {...lockProps(viewOnly)}
                  value={payment.amount}
                  onChange={(event) => update(index, { amount: event.target.value })}
                />
                <select
                  className="payment-currency"
                  aria-label={t("Payment {n}: currency", { n })}
                  disabled={viewOnly}
                  value={payment.currency}
                  onChange={(event) => update(index, { currency: event.target.value as Currency })}
                >
                  {CURRENCIES.map((option) => (
                    <option key={option} value={option}>
                      {option}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  className="payment-note"
                  aria-label={t("Payment {n}: note", { n })}
                  placeholder={t("Note, e.g. deposit")}
                  maxLength={200}
                  {...lockProps(viewOnly)}
                  value={payment.note}
                  onChange={(event) => update(index, { note: event.target.value })}
                />
                {!viewOnly && (
                  <button
                    type="button"
                    className="icon-button payment-remove"
                    aria-label={t("Remove payment {n}", { n })}
                    onClick={() => onChange(payments.filter((_, at) => at !== index))}
                  >
                    ×
                  </button>
                )}
                {payment.currency !== currency && (
                  <small className="payment-worth">
                    {value == null || rate == null
                      ? t("Counted at the BNR rate of that day once you save.")
                      : t("Counts as {amount} · 1 EUR = {rate} RON", {
                          amount: formatIn(value, currency),
                          rate: rate.toFixed(4),
                        })}
                  </small>
                )}
                <AttachmentList editing={files} payment={payment} label={t("Payment {n}: receipt", { n })} />
              </li>
            );
          })}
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
        {values.length > 0 && values.every((value) => value != null) && (
          <small>{t("Paid so far: {amount}", { amount: formatIn(total, currency) })}</small>
        )}
        {viewOnly && !payments.length && <small>{t("No payments yet")}</small>}
      </div>
      {!priced && !viewOnly && (
        <small id="payments-price-needed" className="field-hint">
          {t(PRICE_NEEDED)}
        </small>
      )}
      {hint && <small className="field-hint">{hint}</small>}
    </div>
  );
}
