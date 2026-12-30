/** What is still to pay for an item, date by date: its planned instalments, then the rest. */
import type { Currency } from "@/shared/domain/currency";
import type { PaidInRon, PaidRecord } from "@/shared/domain/records";

import { currencyOf, ROUNDING_RON } from "./item-money";

export interface Due {
  date: string | null;
  /** In RON, at the rate chosen for what is left to pay; null while it isn't known. */
  amount: number | null;
  /** The same in the item's own currency. */
  own: { amount: number; currency: Currency } | null;
  note: string | null;
  /** Its place among the item's planned payments; null for what they don't cover. */
  planned: number | null;
}

type Payable = PaidRecord & PaidInRon;

/** An amount in the item's prices, as the budget shows it and in the item's own currency. */
const worth = (amount: number, record: Payable): Pick<Due, "amount" | "own"> => ({
  amount: amount * (record.rest_scale ?? 1),
  own: { amount: amount * (record.own_scale ?? 1), currency: currencyOf(record) },
});

const inOrder = (record: Payable) =>
  record.planned_payments
    .map((payment, planned) => ({ ...payment, planned }))
    .sort((left, right) => left.due_on.localeCompare(right.due_on));

/** The planned instalments, none beyond what is left to pay. */
function plannedDues(record: Payable, left: number | null): Due[] {
  const dues: Due[] = [];
  let rest = left ?? Infinity;
  for (const { due_on, amount, note, planned } of inOrder(record)) {
    const taken = Math.min(amount, rest);
    if (taken < ROUNDING_RON) continue;
    rest -= taken;
    dues.push({ date: due_on, ...worth(taken, record), note, planned });
  }
  return dues;
}

/** Those with a date first, the soonest before the others. */
const byDate = (left: Due, right: Due) => (left.date ?? "9999").localeCompare(right.date ?? "9999");

/** What the instalments don't cover, in the prices' currency; null while the item has no price. */
function restAfter(record: Payable, dues: Due[], left: number | null): number | null {
  if (left === null) return null;
  const agreed = dues.reduce((sum, due) => sum + (due.own?.amount ?? 0), 0) / (record.own_scale ?? 1);
  return Math.max(0, left - agreed);
}

/** The rest, on its own date. One that isn't known is asked for only when it has a date. */
function restDue(record: Payable, rest: number | null, open: boolean): Due[] {
  const due = { date: record.due_date, note: null, planned: null };
  if (rest !== null && rest >= ROUNDING_RON) return [{ ...due, ...worth(rest, record) }];
  const mayCome = open || rest === null;
  return mayCome && due.date !== null ? [{ ...due, amount: null, own: null }] : [];
}

/**
 * What is due, soonest first. `left` is what isn't covered yet, in the prices'
 * currency; null when the item has no price. While a restaurant's cost can
 * still grow (`open`), its instalments stay as they were agreed.
 */
export function duesOf(record: Payable, left: number | null, open: boolean): Due[] {
  const dues = plannedDues(record, open ? null : left);
  return [...dues, ...restDue(record, restAfter(record, dues, left), open)].sort(byDate);
}
