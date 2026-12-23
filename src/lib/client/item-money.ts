import type { Currency, ExchangeRate } from "@/lib/domain/currency";
import { locale } from "@/lib/i18n";

import type { ApiRecord } from "./api";
import type { PlannerData } from "./expenses";

/*
 * Each venue, vendor and item is priced in its own currency, and each payment
 * has the EUR rate of its day. What was paid and what is left are worked out
 * in the item's currency, where they never move; only then are they brought
 * to RON at today's rate, so items in both currencies can be added up.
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

/** What was paid for an item, in the item's currency, each payment at the rate of its day. */
export function paidInItemCurrency(record: ApiRecord, ronPerEur: number): number {
  const payments = Array.isArray(record.payments) ? (record.payments as PaymentRecord[]) : [];
  return payments.reduce((sum, payment) => sum + convert(Number(payment.amount), payment.currency, currencyOf(record), payment.rate ?? ronPerEur), 0);
}

/** An amount in its own currency, whatever the RON/EUR switch shows. */
export const formatIn = (amount: number, currency: Currency) => new Intl.NumberFormat(locale(), { style: "currency", currency }).format(amount);

const isPrice = (field: string) => field === "price" || field.startsWith("price_");

/** A record with its prices, fees and `amount_paid` in RON at today's rate. */
export function recordInRon(record: ApiRecord, ronPerEur: number): ApiRecord {
  const currency = currencyOf(record);
  const toRon = (value: unknown) => (value == null || value === "" ? null : convert(Number(value), currency, "RON", ronPerEur));
  const out: ApiRecord = { ...record, amount_paid: toRon(paidInItemCurrency(record, ronPerEur)) };
  if (currency === "RON") return out;
  for (const field of Object.keys(record)) if (isPrice(field)) out[field] = toRon(record[field]);
  if (Array.isArray(record.fees)) {
    out.fees = record.fees.map((fee: { name: string; amount: unknown }) => ({ ...fee, amount: toRon(fee.amount) }));
  }
  return out;
}

const PRICED = ["venues", "attires", "decorations", "entertainments", "photo-videos", "other-expenses"] as const;

/** The planner's data with every priced record in RON (see recordInRon), ready for the expense reports. */
export function dataInRon(data: PlannerData, ronPerEur: number): PlannerData {
  const out = { ...data };
  for (const key of PRICED) out[key] = (data[key] ?? []).map((record) => recordInRon(record, ronPerEur));
  return out;
}

/** True when any of these records is priced or was paid in EUR, so adding it up needs today's rate. */
export const usesEur = (records: ApiRecord[]) =>
  records.some((record) => currencyOf(record) === "EUR" || (Array.isArray(record.payments) && record.payments.some((payment: PaymentRecord) => payment.currency === "EUR")));

/** True once the planner's amounts can be shown: at once when all is in RON, else when today's rate is here. */
export const readyToPrice = (data: PlannerData, rate: ExchangeRate | null) => rate !== null || !PRICED.some((key) => usesEur(data[key] ?? []));
