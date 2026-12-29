import type { Currency, ExchangeRate } from "@/lib/domain/currency";
import { locale } from "@/lib/i18n";

import type { ApiRecord } from "./api";
import type { PlannerData } from "./expenses";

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

export const currencyOf = (record: Record<string, unknown>): Currency => (record.currency === "EUR" ? "EUR" : "RON");

/** An amount from one currency to the other, at `rate` RON for 1 EUR. */
export function convert(amount: number, from: Currency, to: Currency, rate: number): number {
  if (from === to) return amount;
  return from === "EUR" ? amount * rate : amount / rate;
}

/** What was paid for an item, in one currency, each payment at the rate of its day. */
export function paidIn(record: ApiRecord, currency: Currency, ronPerEur: number): number {
  const payments = Array.isArray(record.payments) ? (record.payments as PaymentRecord[]) : [];
  return payments.reduce(
    (sum, payment) => sum + convert(Number(payment.amount), payment.currency, currency, payment.rate ?? ronPerEur),
    0,
  );
}

/** An amount in its own currency, whatever the RON/EUR switch shows. */
export const formatIn = (amount: number, currency: Currency) =>
  new Intl.NumberFormat(locale(), { style: "currency", currency }).format(amount);

const isPrice = (field: string) => field === "price" || field.startsWith("price_");

const known = (day: unknown, rate: unknown): number | null => (day && Number(rate) > 0 ? Number(rate) : null);

/** The rate of the day chosen for an item; null when it follows today's (or its rate isn't known yet). */
export const ownRate = (record: Record<string, unknown>): number | null => known(record.rate_on, record.rate);

/** The rate for what is left to pay on an item: the item's own unless another was chosen; null for today's. */
export const restRate = (record: Record<string, unknown>): number | null =>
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
 * A record with its prices, fees and `amount_paid` in RON, scaled to be shown
 * in `shown` (see scaleFor). `amount_paid` is the part of the price that is
 * covered; `paid_shown` is the money that was handed over, which never moves.
 * `rest_scale` turns what is left into the same at the rate chosen for it.
 */
export function recordInRon(record: ApiRecord, ronPerEur: number, shown: Currency): ApiRecord {
  const currency = currencyOf(record);
  const factor = scaleFor(currency, ownRate(record), ronPerEur, shown);
  const toRon = (value: unknown) => (value == null || value === "" ? null : Number(value) * factor);
  const out: ApiRecord = {
    ...record,
    amount_paid: toRon(paidIn(record, currency, ronPerEur)),
    paid_shown: convert(paidIn(record, shown, ronPerEur), shown, "RON", ronPerEur),
    rest_scale: scaleFor(currency, restRate(record), ronPerEur, shown) / factor,
  };
  if (factor === 1) return out;
  for (const field of Object.keys(record)) if (isPrice(field)) out[field] = toRon(record[field]);
  if (Array.isArray(record.fees)) {
    out.fees = record.fees.map((fee: { name: string; amount: unknown }) => ({ ...fee, amount: toRon(fee.amount) }));
  }
  return out;
}

const PRICED = ["venues", "attires", "decorations", "entertainments", "photo-videos", "other-expenses"] as const;

/** The planner's data with every priced record in RON (see recordInRon), ready for the expense reports. */
export function dataInRon(data: PlannerData, ronPerEur: number, shown: Currency): PlannerData {
  const out = { ...data };
  for (const key of PRICED) out[key] = (data[key] ?? []).map((record) => recordInRon(record, ronPerEur, shown));
  return out;
}

/** True when any of these records is priced or was paid in EUR, so adding it up needs today's rate. */
export const usesEur = (records: ApiRecord[]) =>
  records.some(
    (record) =>
      currencyOf(record) === "EUR" ||
      (Array.isArray(record.payments) && record.payments.some((payment: PaymentRecord) => payment.currency === "EUR")),
  );

/** True once the planner's amounts can be shown: at once when all is in RON, else when today's rate is here. */
export const readyToPrice = (data: PlannerData, rate: ExchangeRate | null) =>
  rate !== null || !PRICED.some((key) => usesEur(data[key] ?? []));
