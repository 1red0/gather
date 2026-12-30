/** A small wedding for the budget PDF's tests, and amounts as the PDF writes them. */
import type { PlannerData } from "@/shared/domain/records";

import { buildExpenseReport } from "@/features/expenses/model/expense-report";
import { buildGiftSummary } from "@/features/expenses/model/gift-summary";
import { ifEveryoneComes } from "@/features/expenses/model/guests-counted";
import { buildPaymentReport } from "@/features/expenses/model/payment-report";
import { compareVenues } from "@/features/expenses/model/venue-choice";
import { type ExpensesPdfInput } from "@/features/expenses/pdf/expenses-pdf";
import type { Currency } from "@/shared/domain/currency";
import { aDecoration, aGuest, aPhotoVideo, aVenue, anAttire, anEntertainment } from "../support/records";
import { formatAmount } from "@/shared/client/money";
import { plainSpaces } from "../support/pdf";

export const formatRon = (value: number) => formatAmount(value, "RON");
export const ronText = (value: number) => plainSpaces(formatRon(value));

export function plannerData(overrides: Partial<PlannerData> = {}): PlannerData {
  return {
    guests: [
      aGuest({ id: 1, name: "Ștefan Țurcanu", rsvp_status: "yes", menu_type: "standard", gift_amount: 1000 }),
      aGuest({ id: 2, name: "Ana", rsvp_status: "yes", menu_type: "vegetarian" }),
      aGuest({ id: 3, name: "Mihai", rsvp_status: "pending", menu_type: "standard" }),
    ],
    tables: [],
    venues: [
      aVenue({
        id: 7,
        name: "Conacul Bălănești",
        price_menu_standard: 300,
        price_menu_vegetarian: 250,
        price_drinks: 100,
        drinks_price_mode: "fixed_per_person",
        amount_paid: 500,
        due_date: "2027-05-01",
      }),
    ],
    attires: [
      anAttire({
        id: 1,
        attire_type: "bride",
        description: "Rochie de mireasă cu dantelă",
        price: 4000,
        amount_paid: 4000,
      }),
    ],
    decorations: [aDecoration({ id: 1, name: "Lumânări", price: 20, quantity: 10 })],
    entertainments: [anEntertainment({ id: 1, type: "music", description: "DJ\tnight\nset", price: null })],
    "photo-videos": [
      aPhotoVideo({
        id: 1,
        type: "photography",
        description: "Fotograf",
        price: 3000,
        amount_paid: 1000,
        due_date: "2027-03-01",
      }),
    ],
    "other-expenses": [],
    tasks: [],
    ...overrides,
  };
}

export const RATE = 5;
export const eurText = (ron: number) => plainSpaces(formatAmount(ron / RATE, "EUR"));

export function input(data: PlannerData, currency: Currency = "RON"): ExpensesPdfInput {
  const report = buildExpenseReport(data, formatRon);
  const figures = {
    report,
    estimate: buildExpenseReport(ifEveryoneComes(data), formatRon),
    payments: buildPaymentReport(data, report),
    gifts: buildGiftSummary(data, report),
    venues: compareVenues(data),
    budget: null,
  };
  return {
    ...figures,
    inOther: figures,
    currency,
    ronPerEur: RATE,
    rateNote: "Curs EUR/RON: 1 EUR = 5 RON",
    eventLine: "Sâmbătă, 12 septembrie 2027 · Conacul Bălănești, Strada Mare 1",
    generatedOn: "2026-12-17",
  };
}
