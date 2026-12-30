import { todayIso } from "@/shared/client/format";
import { readAmount, typedAmount } from "@/shared/client/money";
import type { Currency, ExchangeRate } from "@/shared/domain/currency";

import type { PaymentRecord } from "./item-money";
import type { PlannedDraft } from "./planned-drafts";

/** One payment as edited: the amount stays text until the form is saved. */
export interface PaymentDraft {
  /** Unique in the form, so removing a row never moves another row's typing. */
  key: string;
  id?: number;
  paid_on: string;
  amount: string;
  currency: Currency;
  note: string;
  /** The day it was saved with and that day's rate; null while BNR has none. */
  saved: { rate: number | null; paid_on: string } | null;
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
        saved: { rate: payment.rate ?? null, paid_on: payment.paid_on },
      }))
    : [];

/** A planned instalment that was paid today. */
export const paidDraft = ({ amount, note }: PlannedDraft, currency: Currency): PaymentDraft => ({
  key: crypto.randomUUID(),
  paid_on: todayIso(),
  amount,
  currency,
  note,
  saved: null,
});

/** Whether a payment added in the form was made once the next one was due: that date may be over. */
export const reachesDue = (payments: PaymentDraft[], due: unknown): boolean =>
  typeof due === "string" && due !== "" && payments.some(({ saved, paid_on }) => !saved && paid_on >= due);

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
  if (saved?.paid_on === paid_on && saved.rate !== null) return saved.rate;
  return paid_on === today && rate?.source === "BNR" ? rate.rate : null;
}

/** A year mistyped is more likely than a payment made so many years ago. */
const LONG_AGO_YEARS = 3;

export function isLongAgo(day: string, today: string): boolean {
  const year = Number(day.slice(0, 4));
  // While it is being typed, 2026 is 0002, 0020 and 0202 first.
  return year >= 1000 && year < Number(today.slice(0, 4)) - LONG_AGO_YEARS;
}
