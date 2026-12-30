/** Writing down a payment from a reminder: what it changes in the item it is for. */
import type { Currency } from "@/shared/domain/currency";
import type { PaidRecord } from "@/shared/domain/records";

import type { Due } from "./dues";
import { convert, currencyOf } from "./item-money";
import type { PaymentLine } from "./payment-report";

/** What is paid for, and which of its dates. */
export interface ToPay {
  line: Pick<PaymentLine, "resource" | "id" | "item">;
  due: Due;
}

export interface PaidNow {
  amount: number;
  currency: Currency;
  paid_on: string;
  /** When the next payment is due; empty when that isn't known yet, null when it wasn't asked (asksNext). */
  next: string | null;
}

/** Another day's rate moves the amount a little: this close to an instalment, it is paid. */
const CLOSE_ENOUGH = 0.02;

/** Its place in the item as it is now; -1 when someone changed that instalment meanwhile. */
const placeOf = ({ planned, date }: Due, record: PaidRecord) =>
  planned !== null && record.planned_payments[planned]?.due_on === date ? planned : -1;

/** The instalments still planned after paying `worth` of one, in the item's currency. */
function plannedAfter(record: PaidRecord, due: Due, worth: number): PaidRecord["planned_payments"] {
  const place = placeOf(due, record);
  return record.planned_payments.flatMap((instalment, index) => {
    if (index !== place) return [instalment];
    const left = Math.round((instalment.amount - worth) * 100) / 100;
    return left > instalment.amount * CLOSE_ENOUGH ? [{ ...instalment, amount: left }] : [];
  });
}

/** Whether to ask when the next payment is: the only date there was is reached, and something may still be owed. */
export function asksNext(record: PaidRecord, due: Due, paid: Pick<PaidNow, "paid_on">, coversRest: boolean): boolean {
  return due.planned === null && record.due_date !== null && record.due_date <= paid.paid_on && !coversRest;
}

/** Whether an amount covers all of what is due; not known while the item's cost isn't. */
export function covers(due: Due, { amount, currency }: Pick<PaidNow, "amount" | "currency">, rate: number): boolean {
  if (!due.own) return false;
  return convert(amount, currency, due.own.currency, rate) >= due.own.amount * (1 - CLOSE_ENOUGH);
}

/** What to save in the item: its payments with this one, the instalments that are left and, when asked, the next date. */
export function paidChanges(record: PaidRecord, due: Due, paid: PaidNow, rate: number) {
  const worth = convert(paid.amount, paid.currency, currencyOf(record), rate);
  return {
    payments: [
      ...record.payments.map(({ rate: _rate, ...payment }) => payment),
      { paid_on: paid.paid_on, amount: paid.amount, currency: paid.currency, note: due.note },
    ],
    ...(due.planned !== null && { planned_payments: plannedAfter(record, due, worth) }),
    ...(paid.next !== null && { due_date: paid.next || null }),
  };
}

/** The planned payments once one of them is moved to another day. */
export const plannedMoved = (record: PaidRecord, planned: number, day: string): PaidRecord["planned_payments"] =>
  record.planned_payments.map((payment, index) => (index === planned ? { ...payment, due_on: day } : payment));
