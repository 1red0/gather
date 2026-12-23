export type Currency = "RON" | "EUR";

export const CURRENCIES: readonly Currency[] = ["RON", "EUR"];

/** How many RON one euro costs, and where the figure comes from. */
export interface ExchangeRate {
  rate: number;
  /** The day it was published (YYYY-MM-DD); null for the fallback. */
  date: string | null;
  source: "BNR" | "ECB" | "Fallback";
}

/** Used only when no published rate can be had. */
export const FALLBACK_RATE: ExchangeRate = { rate: 5.34, date: null, source: "Fallback" };
