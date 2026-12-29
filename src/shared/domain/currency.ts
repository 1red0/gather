export type Currency = "RON" | "EUR";

export const CURRENCIES: readonly Currency[] = ["RON", "EUR"];

/** How many RON one euro costs, and where the figure comes from. */
export interface ExchangeRate {
  rate: number;
  /** The day it was published (YYYY-MM-DD); null for the fallback. */
  date: string | null;
  /** "Demo": made up, for the demo's invented wedding. */
  source: "BNR" | "ECB" | "Fallback" | "Demo";
}

/** Used only when no published rate can be had. */
export const FALLBACK_RATE: ExchangeRate = { rate: 5.34, date: null, source: "Fallback" };

const FORMATS: Record<Currency, Intl.NumberFormat> = {
  RON: new Intl.NumberFormat("ro-RO", { style: "currency", currency: "RON" }),
  EUR: new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" }),
};

/** A RON amount in another currency. */
export const convertRon = (ron: number, currency: Currency, ronPerEur: number) =>
  currency === "EUR" ? ron / ronPerEur : ron;

/** Writes a RON amount in a currency: "5.000,00 RON", "1.000,00 €". */
export const formatRonIn = (ron: number, currency: Currency, ronPerEur: number) =>
  FORMATS[currency].format(convertRon(ron, currency, ronPerEur));
