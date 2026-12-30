/** The budget's figures in both currencies, and how an amount is printed in each. */
import type { ExpenseReport } from "../model/expense-report";
import type { GiftSummary } from "../model/gift-summary";
import type { PaymentReport } from "../model/payment-report";
import type { VenueComparison } from "../model/venue-choice";
import type { BudgetComparison } from "../model/wedding-budget";
import { formatRonIn } from "@/shared/client/money";
import type { Currency } from "@/shared/domain/currency";

/** The budget's figures, scaled for the currency they are shown in (see recordInRon). */
export interface Figures {
  /** For the guests who said yes. */
  report: ExpenseReport;
  /** If everyone who hasn't answered came too. */
  estimate: ExpenseReport;
  payments: PaymentReport;
  gifts: GiftSummary;
  /** The types with several venues, compared. */
  venues: VenueComparison[];
  /** Null without a budget. */
  budget: BudgetComparison | null;
}

export interface ExpensesPdfInput extends Figures {
  /** The same figures for the other currency: items with a rate of their own convert at that rate. */
  inOther: Figures;
  /** The chosen currency: every amount is shown in it, with its equivalent in the other one. */
  currency: Currency;
  /** RON for one euro. */
  ronPerEur: number;
  /** Exchange-rate sentence, as shown on the page. */
  rateNote: string;
  /** "Saturday, 12 September 2027 · Restaurant, Street 1", when known. */
  eventLine?: string | null;
  /** YYYY-MM-DD. */
  generatedOn: string;
}

/** An amount held in RON, printed in the chosen currency with the other one below or beside it. */
export interface Money {
  ron: number;
  /** The amount to convert for the other currency. */
  otherRon: number;
}

export const money = (ron: number, otherRon: number): Money => ({ ron, otherRon });

/** An amount, or why there is none. */
export const moneyOr = (ron: number | null, otherRon: number | null, missing: string): Money | string =>
  ron == null ? missing : money(ron, otherRon ?? 0);

/** A figure read from both sets. */
export const inBoth = (input: ExpensesPdfInput, read: (figures: Figures) => number): Money =>
  money(read(input), read(input.inOther));

export const otherCurrency = (currency: Currency): Currency => (currency === "RON" ? "EUR" : "RON");

/** The currencies amounts are printed in. */
export type Printed = Pick<ExpensesPdfInput, "currency" | "ronPerEur">;

/** The chosen currency's amount. */
export const mainAmount = ({ ron }: Money, { currency, ronPerEur }: Printed): string =>
  formatRonIn(ron, currency, ronPerEur);

/** The same amount in the other currency. */
export const otherAmount = ({ otherRon }: Money, { currency, ronPerEur }: Printed): string =>
  formatRonIn(otherRon, otherCurrency(currency), ronPerEur);

/** "1.000 RON (200 EUR)" */
export const bothAmounts = (amount: Money, printed: Printed): string =>
  `${mainAmount(amount, printed)} (${otherAmount(amount, printed)})`;
