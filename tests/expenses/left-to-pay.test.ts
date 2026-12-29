/** What is paid and left to pay on an item, in either currency. */
import type { PlannerData } from "@/shared/domain/records";
import { afterAll, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import { dataInRon, paidIn, recordInRon } from "@/features/expenses/model/item-money";
import { buildExpenseReport } from "@/features/expenses/model/expense-report";
import { buildPaymentReport, paymentLinesFor } from "@/features/expenses/model/payment-report";
import type { Currency } from "@/shared/domain/currency";
import { DEFAULT_LANG, setCurrentLang } from "@/shared/i18n";
import { itemAt } from "@/shared/item-at";
import { aDecoration, aGuest, anAttire, anEntertainment, aPlanner, aVenue } from "../support/records";
import { signIn } from "../support/accounts";
import { type Attires } from "./payments";

/** BNR as the tests know it: rates by day; a missing day has none. */
const bnr = vi.hoisted((): { rates: Record<string, number | undefined> } => ({ rates: {} }));

vi.mock("@/features/expenses/server/exchange-rates", () => ({
  rateOn: async (_db: unknown, day: string) => (bnr.rates[day] ? { date: day, rate: bnr.rates[day] } : null),
}));

beforeEach(async () => {
  bnr.rates = { "2026-12-01": 5, "2026-12-02": 5.1 };
  await signIn();
});

describe("paid and left to pay", () => {
  beforeAll(() => setCurrentLang("en"));
  afterAll(() => setCurrentLang(DEFAULT_LANG));

  const paid = (amount: number, currency: "RON" | "EUR", rate: number | null) => ({
    id: 1,
    paid_on: "2026-12-01",
    amount,
    currency,
    rate,
    note: null,
  });
  const reports = (records: Partial<PlannerData>, today: number, shown: Currency = "RON") => {
    const data = dataInRon(aPlanner(records), today, shown);
    const report = buildExpenseReport(data, (value) => value.toFixed(2));
    return { report, payments: buildPaymentReport(data, report) };
  };
  const dress = (fields: Partial<Attires[number]>) =>
    anAttire({ attire_type: "bride", description: "Dress", ...fields });

  it("Andrei's example: 500 EUR, half paid in RON, still leaves 250 EUR after the rate moves", () => {
    const item = dress({ price: 500, currency: "EUR", payments: [paid(1250, "RON", 5)] });
    for (const today of [5, 5.3]) {
      const line = itemAt(reports({ attires: [item] }, today).payments.lines, 0);
      expect(line.remaining! / today).toBeCloseTo(250, 6);
      expect(line.remaining).toBeCloseTo(250 * today, 6);
      expect(line.status).toBe("partial");
    }
  });

  it("a RON item keeps its RON remainder, also when part was paid in EUR", () => {
    const item = dress({ price: 4000, currency: "RON", payments: [paid(1000, "RON", 5), paid(100, "EUR", 5)] });
    for (const today of [5, 5.3])
      expect(itemAt(reports({ attires: [item] }, today).payments.lines, 0).remaining).toBe(2500);
  });

  it("adds items in both currencies at today's rate", () => {
    const { report, payments } = reports(
      {
        attires: [dress({ price: 1000, currency: "RON", payments: [paid(400, "RON", 5)] })],
        venues: [
          aVenue({
            id: 1,
            name: "Church",
            venue_type: "church",
            currency: "EUR",
            fees: [{ name: "Service", amount: 100 }],
            payments: [paid(20, "EUR", 4.9)],
          }),
        ],
      },
      5.2,
    );
    expect(report.total).toBeCloseTo(1000 + 520, 6);
    expect(payments.totalPaid).toBeCloseTo(400 + 98, 6); // the 20 EUR at their own day's 4.9
    expect(payments.totalRemaining).toBeCloseTo(600 + 416, 6);
  });

  it("prices a restaurant in EUR, its vendor team menus included", () => {
    const { report } = reports(
      {
        guests: [aGuest({ rsvp_status: "yes" })],
        venues: [
          aVenue({
            id: 1,
            name: "Lac",
            venue_type: "restaurant",
            currency: "EUR",
            price_menu_standard: 60,
            price_drinks: 20,
            price_menu_vendor: 30,
          }),
        ],
        entertainments: [
          anEntertainment({
            id: 1,
            type: "music",
            description: "Band",
            currency: "RON",
            price: 8000,
            team_menus_standard: 2,
          }),
        ],
      },
      5,
    );
    expect(itemAt(report.venues, 0).cost).toBe((60 + 20 + 2 * 30) * 5);
    expect(report.total).toBe(700 + 8000);
  });

  it("counts an item as paid when only a rounded cent is missing", () => {
    // 333.33 EUR at 5.0977 is 1699.216 RON, and nobody can pay a tenth of a ban.
    const item = dress({ price: 333.33, currency: "EUR", payments: [paid(1699.21, "RON", 5.0977)] });
    const line = itemAt(reports({ attires: [item] }, 5.2).payments.lines, 0);
    expect(line).toMatchObject({ status: "paid", remaining: 0 });
  });

  // What formatMoney writes: RON as they are, euros at today's rate.
  const written = (ron: number | null, today: number, shown: Currency) => (shown === "EUR" ? ron! / today : ron!);

  it.each([
    // Contract signed at 5.00, 500 EUR paid at 5.10, today 5.30.
    { name: "the item's own by default", rest: {}, ron: 2500, eur: 500 },
    { name: "today's", rest: { rest_rate_on: "today" }, ron: 2650, eur: 500 },
    { name: "another day's", rest: { rest_rate_on: "2026-12-02", rest_rate: 5.2 }, ron: 2600, eur: 500 },
  ])("an item in EUR with a rate of its own; the rest at $name", ({ rest, ron, eur }) => {
    const item = dress({
      price: 1000,
      currency: "EUR",
      rate_on: "2026-12-01",
      rate: 5,
      ...rest,
      payments: [paid(2550, "RON", 5.1)],
    });
    for (const [shown, cost, paidSoFar, left] of [
      ["RON", 5000, 2550, ron],
      ["EUR", 1000, 500, eur],
    ] as const) {
      const { report, payments } = reports({ attires: [item] }, 5.3, shown);
      expect(written(report.total, 5.3, shown)).toBeCloseTo(cost, 6);
      expect(written(payments.totalPaid, 5.3, shown)).toBeCloseTo(paidSoFar, 6);
      expect(written(payments.totalRemaining, 5.3, shown)).toBeCloseTo(left, 6);
    }
  });

  it("an item in RON with a rate of its own changes only its euros", () => {
    const item = dress({
      price: 5000,
      currency: "RON",
      rate_on: "2026-12-01",
      rate: 5,
      payments: [paid(1000, "RON", 5.1)],
    });
    for (const [shown, cost, left] of [
      ["RON", 5000, 4000],
      ["EUR", 1000, 800],
    ] as const) {
      const { report, payments } = reports({ attires: [item] }, 5.3, shown);
      expect(written(report.total, 5.3, shown)).toBeCloseTo(cost, 6);
      expect(written(payments.totalRemaining, 5.3, shown)).toBeCloseTo(left, 6);
    }
  });

  it("an item that follows today's rate can still fix the rate of what is left", () => {
    const item = dress({ price: 1000, currency: "EUR", rest_rate_on: "2026-12-01", rest_rate: 5, payments: [] });
    const { report, payments } = reports({ attires: [item] }, 5.3);
    expect(report.total).toBeCloseTo(5300, 6);
    expect(payments.totalRemaining).toBeCloseTo(5000, 6);
  });

  it("gives each page's records the same left to pay as the budget", () => {
    const decor = aDecoration({
      id: 4,
      name: "Vases",
      price: 100,
      quantity: 5,
      payments: [paid(200, "RON", 5)],
    });
    expect(paymentLinesFor("decorations", [recordInRon(decor, 5, "RON")]).get(4)).toMatchObject({
      paid: 200,
      remaining: 300,
      status: "partial",
    });

    // A restaurant's bill: its guests' menus, the final drinks price and the band's menus.
    const venue = aVenue({
      id: 1,
      name: "Lac",
      venue_type: "restaurant",
      price_menu_standard: 300,
      price_drinks: 100,
      drinks_price_mode: "average_per_person",
      price_drinks_total: 150,
      payments: [paid(400, "RON", 5)],
    });
    const party = {
      guests: [1, 2].map((id) => aGuest({ id, rsvp_status: "yes" })),
      entertainments: [anEntertainment({ type: "music", team_menus_standard: 1 })],
      "photo-videos": [],
    };
    const lines = paymentLinesFor("venues", [recordInRon(venue, 5, "RON")], party);
    expect(lines.get(1)).toMatchObject({ cost: 3 * 300 + 150, remaining: 650 });
    expect(lines.size).toBe(1);
  });

  it("uses today's rate for a payment whose own isn't known yet", () => {
    expect(paidIn(dress({ currency: "EUR", payments: [paid(520, "RON", null)] }), "EUR", 5.2)).toBeCloseTo(100, 9);
  });
});
