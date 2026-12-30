/** Money paid above a cost, or for something without a price, is spent all the same. */
import { describe, expect, it } from "vitest";

import { buildExpenseReport } from "@/features/expenses/model/expense-report";
import { dataInRon } from "@/features/expenses/model/item-money";
import { buildPaymentReport } from "@/features/expenses/model/payment-report";
import { compareVenues } from "@/features/expenses/model/venue-choice";
import type { Currency } from "@/shared/domain/currency";
import { wholePrice } from "@/shared/domain/price";
import type { PlannerData } from "@/shared/domain/records";
import { itemAt } from "@/shared/item-at";

import { aGuest, anAttire, aPlanner, aVenue } from "../support/records";

const paid = (amount: number, currency: Currency = "RON", rate = 5) => ({
  id: 1,
  paid_on: "2026-12-01",
  amount,
  currency,
  rate,
  note: null,
});
const reports = (records: Partial<PlannerData>, today = 5, shown: Currency = "RON") => {
  const data = dataInRon(aPlanner(records), today, shown);
  const report = buildExpenseReport(data, String);
  return { data, report, payments: buildPaymentReport(data, report) };
};
const restaurant = (id: number, amount: number) =>
  aVenue({
    id,
    name: `Salon ${id}`,
    venue_type: "restaurant",
    price_menu_standard: 300,
    payments: amount ? [paid(amount)] : [],
  });

describe("paid above the cost", () => {
  it("counts a restaurant's deposit in full while few guests have replied", () => {
    const { report, payments } = reports({
      guests: [aGuest({ id: 1, rsvp_status: "yes" }), aGuest({ id: 2, rsvp_status: "pending" })],
      venues: [restaurant(1, 20_000)],
    });
    expect(report.total).toBe(20_000);
    expect(itemAt(report.venues, 0).cost).toBe(300);
    expect(itemAt(payments.lines, 0)).toMatchObject({ cost: 300, paid: 20_000, remaining: 0, above: 19_700 });
  });

  it("makes the totals of two restaurants comparable", () => {
    const venues = [restaurant(1, 20_000), { ...restaurant(2, 0), is_option: true }];
    const { data } = reports({ guests: [aGuest({ id: 1, rsvp_status: "yes" })], venues });
    const [comparison] = compareVenues(data);
    expect(comparison?.options.map(({ total }) => total)).toEqual([20_000, 20_300]);
  });

  it("counts what was paid for something without a price", () => {
    const { report, payments } = reports({ attires: [anAttire({ price: null, payments: [paid(700)] })] });
    expect(report.total).toBe(700);
    expect(itemAt(payments.lines, 0)).toMatchObject({ cost: null, above: 0 });
  });

  it("ignores a rounded cent, and has the same rows in both currencies", () => {
    const attires = [
      anAttire({ id: 1, price: 333.33, currency: "EUR", payments: [paid(1699.24, "RON", 5.0977)] }),
      anAttire({ id: 2, price: 2000, currency: "EUR", payments: [paid(2500, "EUR")] }),
    ];
    const [ron, eur] = (["RON", "EUR"] as const).map((shown) => reports({ attires }, 5.2, shown).report);
    expect(ron?.rows).toHaveLength(3);
    expect(eur?.rows).toHaveLength(3);
    expect(itemAt(ron?.rows ?? [], 2).amount).toBeCloseTo(500 * 5.2, 6);
  });
});

it("a line says what is left in euros when the payments' own rates make the subtraction differ", () => {
  const band = anAttire({ price: 2500, currency: "EUR", payments: [paid(500, "EUR", 5.27)] });
  const line = (shown: Currency) => itemAt(reports({ attires: [band] }, 5.35, shown).payments.lines, 0);
  expect(line("RON").own_left?.currency).toBe("EUR");
  expect(line("RON").own_left?.amount).toBeCloseTo(2000, 6);
  expect(line("EUR").own_left).toBeNull();
});

it("the price of the whole item is known in its form, but not a restaurant's", () => {
  expect(wholePrice("decorations", { price: 2340, quantity: "13" })).toBe(30_420);
  expect(wholePrice("attires", { price: 100 })).toBe(100);
  expect(wholePrice("attires", { price: null })).toBeNull();
  expect(wholePrice("venues", { venue_type: "church", fees: [{ amount: 500 }, { amount: 300 }] })).toBe(800);
  expect(wholePrice("venues", { price_menu_standard: 300 })).toBeNull();
});
