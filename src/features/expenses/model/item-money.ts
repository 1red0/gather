import { giftInRon } from "@/shared/domain/gifts";
import type { PaidInRon, PaidRecord, PlannerData } from "@/shared/domain/records";
import type { Currency, ExchangeRate } from "@/shared/domain/currency";

/*
 * Each venue, vendor and item is priced in its own currency, and each payment
 * has the EUR rate of its day. What was paid and what is left are worked out
 * in the item's currency, where they never move; only then are they brought
 * to one currency, so all items can be added up: at today's rate, or at the
 * rate of the day chosen for the item, or for what is left to pay on it.
 */

export interface PaymentRecord {
  id?: number;
  paid_on: string;
  amount: number;
  currency: Currency;
  /** RON for 1 EUR on the day it was paid; null while it isn't known. */
  rate: number | null;
  note: string | null;
}

/** Differences up to this many RON are rounding (under one euro cent), not money owed. */
export const ROUNDING_RON = 0.05;

export const currencyOf = (record: { currency?: unknown }): Currency => (record.currency === "EUR" ? "EUR" : "RON");

/** An amount from one currency to the other, at `rate` RON for 1 EUR. */
export function convert(amount: number, from: Currency, to: Currency, rate: number): number {
  if (from === to) return amount;
  return from === "EUR" ? amount * rate : amount / rate;
}

/** What was paid for an item, in one currency, each payment at the rate of its day. */
export function paidIn(record: PaidRecord, currency: Currency, ronPerEur: number): number {
  return record.payments.reduce(
    (sum, payment) => sum + convert(payment.amount, payment.currency, currency, payment.rate ?? ronPerEur),
    0,
  );
}

const isPrice = (field: string) => field === "price" || field.startsWith("price_");

const known = (day: string | null, rate: number | null): number | null => (day && rate && rate > 0 ? rate : null);

/** The rate of the day chosen for an item; null when it follows today's (or its rate isn't known yet). */
export const ownRate = (record: PaidRecord): number | null => known(record.rate_on, record.rate);

/** The rate for what is left to pay on an item: the item's own unless another was chosen; null for today's. */
export const restRate = (record: PaidRecord): number | null =>
  record.rest_rate_on ? known(record.rest_rate_on, record.rest_rate) : ownRate(record);

/**
 * What to multiply an amount by to get the RON that formatMoney writes right
 * in `shown`. formatMoney turns RON into euros at today's rate, so an item
 * with a rate of its own is scaled for the currency it is shown in: 1,000 EUR
 * fixed at 5.00 reads 5,000 RON and 1,000 EUR, whatever today's rate is.
 */
function scaleFor(currency: Currency, own: number | null, ronPerEur: number, shown: Currency): number {
  const rate = own ?? ronPerEur;
  if (currency === "EUR") return shown === "EUR" ? ronPerEur : rate;
  return shown === "EUR" ? ronPerEur / rate : 1;
}

/**
 * A record with its prices, fees, planned payments and `amount_paid` in RON, scaled to be shown
 * in `shown` (see scaleFor). `amount_paid` is the part of the price that is
 * covered; `paid_shown` is the money that was handed over, which never moves.
 * `rest_scale` turns what is left into the same at the rate chosen for it, and
 * `own_scale` turns an amount back into the item's own currency.
 */
export function recordInRon<R extends PaidRecord>(
  record: R,
  ronPerEur: number,
  shown: Currency,
): R & Required<PaidInRon> {
  const currency = currencyOf(record);
  const factor = scaleFor(currency, ownRate(record), ronPerEur, shown);
  const inRon = (value: number | null) => (value === null ? null : value * factor);
  const prices = Object.entries(record)
    .filter(([field]) => isPrice(field))
    .map(([field, value]): [string, unknown] => [field, inRon(value as number | null)]);
  const planned = record.planned_payments.map((due) => ({ ...due, amount: due.amount * factor }));
  return {
    ...record,
    ...Object.fromEntries([...prices, ["planned_payments", planned]]),
    ...("fees" in record && { fees: record.fees.map((fee) => ({ ...fee, amount: fee.amount * factor })) }),
    amount_paid: paidIn(record, currency, ronPerEur) * factor,
    paid_shown: convert(paidIn(record, shown, ronPerEur), shown, "RON", ronPerEur),
    rest_scale: scaleFor(currency, restRate(record), ronPerEur, shown) / factor,
    own_scale: 1 / factor,
  };
}

/** The planner's data with every priced record and gift in RON (see recordInRon), ready for the expense reports. */
export function dataInRon(data: PlannerData, ronPerEur: number, shown: Currency): PlannerData {
  const inRon = <R extends PaidRecord>(records: R[]) => records.map((record) => recordInRon(record, ronPerEur, shown));
  return {
    ...data,
    guests: data.guests.map((guest) => ({
      ...guest,
      gift_amount: giftInRon(guest, ronPerEur),
      gift_amount_eur: null,
    })),
    venues: inRon(data.venues),
    attires: inRon(data.attires),
    decorations: inRon(data.decorations),
    entertainments: inRon(data.entertainments),
    "photo-videos": inRon(data["photo-videos"]),
    "other-expenses": inRon(data["other-expenses"]),
  };
}

/** Everything the planner has to pay for, whatever it is. */
export const paidRecords = (data: PlannerData): PaidRecord[] => [
  ...data.venues,
  ...data.attires,
  ...data.decorations,
  ...data.entertainments,
  ...data["photo-videos"],
  ...data["other-expenses"],
];

/** True when any of these records is priced or was paid in EUR, so adding it up needs today's rate. */
export const usesEur = (records: PaidRecord[]) =>
  records.some((record) => record.currency === "EUR" || record.payments.some((payment) => payment.currency === "EUR"));

/** True once the planner's amounts can be shown: at once when all is in RON, else when today's rate is here. */
export const readyToPrice = (data: PlannerData, rate: ExchangeRate | null) =>
  rate !== null || !(usesEur(paidRecords(data)) || data.guests.some((guest) => guest.gift_amount_eur));
