import { readAmount, typedAmount } from "@/shared/client/money";
import type { Currency, ExchangeRate } from "@/shared/domain/currency";

import type { PaymentRecord } from "./item-money";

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

export const paymentDrafts = (payments: unknown): PaymentDraft[] =>
  Array.isArray(payments)
    ? (payments as PaymentRecord[]).map((payment) => ({
        key: `saved-${payment.id}`,
        ...(payment.id !== undefined && { id: payment.id }),
        paid_on: payment.paid_on,
        amount: typedAmount(payment.amount),
        currency: payment.currency,
        note: payment.note ?? "",
        saved: payment.rate == null ? null : { rate: payment.rate, paid_on: payment.paid_on },
      }))
    : [];

export const paymentPayload = (payments: PaymentDraft[]) =>
  payments.map(({ id, paid_on, amount, currency, note }) => ({
    id,
    paid_on,
    amount: readAmount(amount),
    currency,
    note: note.trim() || null,
  }));

/** The rate a payment counts at: its own day's, or today's for one made today; null when only the server knows it. */
export function rateOfPayment(
  { saved, paid_on }: PaymentDraft,
  today: string,
  rate: ExchangeRate | null,
): number | null {
  if (saved?.paid_on === paid_on) return saved.rate;
  return paid_on === today && rate?.source === "BNR" ? rate.rate : null;
}
