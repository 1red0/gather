/**
 * The budget adds every venue by its type (restaurant per guest, church and
 * City Hall a flat fee), and a vendor only counts as paid when its whole
 * known cost is covered.
 */
import { describe, expect, it } from "vitest";

import type { ApiRecord } from "@/lib/client/api";
import { buildExpenseReport, buildPaymentReport, type PlannerData } from "@/lib/client/expenses";

const money = (value: number) => `${value} RON`;
const record = (fields: Partial<ApiRecord>): ApiRecord => ({ id: 1, ...fields }) as ApiRecord;

function plannerData(overrides: Partial<PlannerData> = {}): PlannerData {
  return {
    guests: [
      record({ id: 1, rsvp_status: "yes", menu_type: "standard" }),
      record({ id: 2, rsvp_status: "yes", menu_type: "standard" }),
      record({ id: 3, rsvp_status: "yes", menu_type: "vegetarian" }),
      record({ id: 4, rsvp_status: "no", menu_type: "standard" }),
    ],
    tables: [],
    venues: [
      record({ id: 3, name: "Biserica Sf. Nicolae", venue_type: "church", price: 800 }),
      record({ id: 1, name: "Restaurant Lac", venue_type: "restaurant", price_menu_standard: 300, price_menu_vegetarian: 250, price_drinks: 100 }),
      record({ id: 2, name: "Primăria Sector 1", venue_type: "city_hall", price: 150 }),
    ],
    attires: [],
    decorations: [],
    entertainments: [],
    "photo-videos": [],
    tasks: [],
    ...overrides,
  } as PlannerData;
}

describe("budget with every venue", () => {
  it("adds the restaurant per confirmed guest and the church and City Hall fees", () => {
    const report = buildExpenseReport(plannerData(), money);
    // Restaurant: 2 × 300 + 1 × 250 + 3 × 100 = 1150; City Hall 150; church 800.
    expect(report.venues.map(({ venue, type, cost }) => [venue.name, type, cost])).toEqual([
      ["Restaurant Lac", "restaurant", 1150],
      ["Primăria Sector 1", "city_hall", 150],
      ["Biserica Sf. Nicolae", "church", 800],
    ]);
    expect(report.categories.find((category) => category.name === "Venue")?.amount).toBe(2100);
    expect(report.total).toBe(2100);
    expect(report.confirmedCount).toBe(3);
    // Ceremony venues ignore menu and drinks rates entered by mistake.
    const withRates = plannerData({
      venues: [record({ id: 9, name: "Biserica", venue_type: "church", price: 500, price_menu_standard: 300, price_drinks: 100 })],
    });
    expect(buildExpenseReport(withRates, money).total).toBe(500);
  });

  it("treats a venue with no type as the restaurant and an unpriced fee as not priced", () => {
    const data = plannerData({
      venues: [record({ id: 1, name: "Old venue", price_menu_standard: 100 }), record({ id: 2, name: "Biserica", venue_type: "church", price: null })],
    });
    const report = buildExpenseReport(data, money);
    expect(report.venues.map(({ type, cost }) => [type, cost])).toEqual([
      ["restaurant", 200],
      ["church", null],
    ]);
    expect(report.total).toBe(200);
  });

  it("lists every venue in the payments, each with its own cost", () => {
    const data = plannerData({
      venues: plannerData().venues.map((venue) => ({ ...venue, amount_paid: venue.id === 2 ? 150 : 0 })),
    });
    const payments = buildPaymentReport(data, buildExpenseReport(data, money));
    const venueLines = payments.lines.filter((line) => line.resource === "venues");
    expect(venueLines.map((line) => [line.item, line.cost, line.remaining, line.status])).toEqual(
      expect.arrayContaining([
        ["Restaurant Lac", 1150, 1150, "unpaid"],
        ["Primăria Sector 1", 150, 0, "paid"],
        ["Biserica Sf. Nicolae", 800, 800, "unpaid"],
      ]),
    );
    expect(payments.totalRemaining).toBe(1950);
  });
});

describe("payment status", () => {
  const restaurant = (amount_paid: number) => record({ id: 1, name: "Restaurant", venue_type: "restaurant", price_menu_standard: 300, amount_paid });
  const status = (data: PlannerData, resource = "venues") =>
    buildPaymentReport(data, buildExpenseReport(data, money)).lines.find((line) => line.resource === resource)?.status;

  it("calls a restaurant deposit partly paid while guests have not replied, even above the estimate", () => {
    // 1 confirmed guest × 300 = 300, but 2000 was paid as a deposit.
    const data = plannerData({
      guests: [record({ id: 1, rsvp_status: "yes", menu_type: "standard" }), record({ id: 2, rsvp_status: "pending", menu_type: "standard" })],
      venues: [restaurant(2000)],
    });
    expect(status(data)).toBe("partial");
  });

  it("calls a restaurant paid once everyone replied and the estimate is covered", () => {
    const data = plannerData({
      guests: [record({ id: 1, rsvp_status: "yes", menu_type: "standard" }), record({ id: 2, rsvp_status: "no", menu_type: "standard" })],
      venues: [restaurant(300)],
    });
    expect(status(data)).toBe("paid");
  });

  it("never calls a zero or unpriced cost paid", () => {
    const noGuests = plannerData({ guests: [], venues: [restaurant(0)] });
    expect(status(noGuests)).toBe("unpaid");
    const deposit = plannerData({ guests: [], venues: [restaurant(500)] });
    expect(status(deposit)).toBe("partial");
    const unpriced = plannerData({ venues: [], attires: [record({ id: 1, attire_type: "bride", price: null, amount_paid: 100 })] });
    expect(status(unpriced, "attires")).toBe("partial");
  });

  it("calls a priced item paid only when the whole price is paid", () => {
    const item = (amount_paid: number) => plannerData({ venues: [], attires: [record({ id: 1, attire_type: "bride", price: 4000, amount_paid })] });
    expect(status(item(1000), "attires")).toBe("partial");
    expect(status(item(4000), "attires")).toBe("paid");
    expect(status(item(0), "attires")).toBe("unpaid");
  });
});
