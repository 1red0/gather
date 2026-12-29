/**
 * The budget adds one venue of each type (restaurant per guest, church and
 * City Hall a flat fee; see venue-choice.test.ts for the others), and a vendor only counts as paid when its whole
 * known cost is covered.
 */
import type { PlannerData, VenueChoice } from "@/lib/domain/records";
import { describe, expect, it } from "vitest";

import { buildExpenseReport, buildPaymentReport, drinksDifference, drinksPrice } from "@/lib/client/expenses";
import { aGuest, aVenue, anAttire, anOtherExpense } from "./records";

const money = (value: number) => `${value} RON`;

function plannerData(overrides: Partial<PlannerData> = {}): PlannerData {
  return {
    guests: [
      aGuest({ id: 1, rsvp_status: "yes", menu_type: "standard" }),
      aGuest({ id: 2, rsvp_status: "yes", menu_type: "standard" }),
      aGuest({ id: 3, rsvp_status: "yes", menu_type: "vegetarian" }),
      aGuest({ id: 4, rsvp_status: "no", menu_type: "standard" }),
    ],
    tables: [],
    venues: [
      aVenue({
        id: 3,
        name: "Biserica Sf. Nicolae",
        venue_type: "church",
        fees: [
          { name: "Slujba", amount: 500 },
          { name: "Cor", amount: 300 },
        ],
      }),
      aVenue({
        id: 1,
        name: "Restaurant Lac",
        venue_type: "restaurant",
        price_menu_standard: 300,
        price_menu_vegetarian: 250,
        price_drinks: 100,
      }),
      aVenue({
        id: 2,
        name: "Primăria Sector 1",
        venue_type: "city_hall",
        fees: [{ name: "Taxă oficiere", amount: 150 }],
      }),
    ],
    attires: [],
    decorations: [],
    entertainments: [],
    "photo-videos": [],
    "other-expenses": [],
    tasks: [],
    ...overrides,
  };
}

describe("budget with a venue of each type", () => {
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
    // Each fee is its own line in the cost details.
    expect(report.rows.filter((row) => row.venueId === 3).map((row) => [row.item, row.amount])).toEqual([
      ["Biserica Sf. Nicolae: Slujba", 500],
      ["Biserica Sf. Nicolae: Cor", 300],
    ]);
    // Ceremony venues ignore menu and drinks rates entered by mistake.
    const withRates = plannerData({
      venues: [
        aVenue({
          id: 9,
          name: "Biserica",
          venue_type: "church",
          fees: [{ name: "Slujba", amount: 500 }],
          price_menu_standard: 300,
          price_drinks: 100,
        }),
      ],
    });
    expect(buildExpenseReport(withRates, money).total).toBe(500);
  });

  it("treats a venue with no type as the restaurant and a church without fees as costing nothing", () => {
    const data = plannerData({
      venues: [
        aVenue({ id: 1, name: "Old venue", price_menu_standard: 100 }),
        aVenue({ id: 2, name: "Biserica", venue_type: "church", fees: [] }),
      ],
    });
    const report = buildExpenseReport(data, money);
    // The vegetarian guest is priced like the standard menu while it has no rate of its own.
    expect(report.venues.map(({ type, cost }) => [type, cost])).toEqual([
      ["restaurant", 300],
      ["church", 0],
    ]);
    expect(report.rows.some((row) => row.venueId === 2)).toBe(false);
    expect(report.total).toBe(300);
  });

  it("uses the final drinks price instead of the estimate, and compares them per person", () => {
    const restaurant = (fields: Partial<VenueChoice>) =>
      aVenue({
        id: 1,
        name: "Lac",
        venue_type: "restaurant",
        price_drinks: 100,
        drinks_price_mode: "average_per_person",
        ...fields,
      });
    const drinks = (venue: VenueChoice, guests?: PlannerData["guests"]) =>
      buildExpenseReport(plannerData({ venues: [venue], ...(guests && { guests }) }), money).rows.find(
        (row) => row.item === "Lac: Băuturi",
      );

    // 3 guests replied yes.
    expect(drinks(restaurant({}))?.amount).toBe(300);
    expect(drinks(restaurant({ price_drinks_total: 270 }))).toMatchObject({
      amount: 270,
      basis: "Preț final: 3 invitați × 90 RON fiecare · estimat 100 RON fiecare",
    });
    expect(drinksPrice(restaurant({ price_drinks_total: 270 }), 3)).toMatchObject({
      realPerPerson: 90,
      difference: -10,
    });
    expect(drinksDifference(drinksPrice(restaurant({ price_drinks_total: 360 }), 3), money)).toBe(
      "Cu 20 RON mai mult de persoană decât estimarea",
    );
    // Counted without an estimate, and before anyone confirmed.
    expect(drinks(restaurant({ price_drinks: null, price_drinks_total: 270 }))?.amount).toBe(270);
    expect(drinks(restaurant({ price_drinks_total: 270 }), [])).toMatchObject({
      amount: 270,
      basis: "Preț final · estimat 100 RON fiecare",
    });
    // A fixed price per person ignores a final price left from before.
    expect(drinks(restaurant({ drinks_price_mode: "fixed_per_person", price_drinks_total: 270 }))?.amount).toBe(300);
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
  const restaurant = (amount_paid: number) =>
    aVenue({ id: 1, name: "Restaurant", venue_type: "restaurant", price_menu_standard: 300, amount_paid });
  const status = (data: PlannerData, resource = "venues") =>
    buildPaymentReport(data, buildExpenseReport(data, money)).lines.find((line) => line.resource === resource)?.status;

  it("calls a restaurant deposit partly paid while guests have not replied, even above the estimate", () => {
    // 1 confirmed guest × 300 = 300, but 2000 was paid as a deposit.
    const data = plannerData({
      guests: [
        aGuest({ id: 1, rsvp_status: "yes", menu_type: "standard" }),
        aGuest({ id: 2, rsvp_status: "pending", menu_type: "standard" }),
      ],
      venues: [restaurant(2000)],
    });
    expect(status(data)).toBe("partial");
  });

  it("calls a restaurant paid once everyone replied and the estimate is covered", () => {
    const data = plannerData({
      guests: [
        aGuest({ id: 1, rsvp_status: "yes", menu_type: "standard" }),
        aGuest({ id: 2, rsvp_status: "no", menu_type: "standard" }),
      ],
      venues: [restaurant(300)],
    });
    expect(status(data)).toBe("paid");
  });

  it("never calls a zero or unpriced cost paid", () => {
    const noGuests = plannerData({ guests: [], venues: [restaurant(0)] });
    expect(status(noGuests)).toBe("unpaid");
    const deposit = plannerData({ guests: [], venues: [restaurant(500)] });
    expect(status(deposit)).toBe("partial");
    const unpriced = plannerData({
      venues: [],
      attires: [anAttire({ id: 1, attire_type: "bride", price: null, amount_paid: 100 })],
    });
    expect(status(unpriced, "attires")).toBe("partial");
  });

  it("calls a priced item paid only when the whole price is paid", () => {
    const item = (amount_paid: number) =>
      plannerData({ venues: [], attires: [anAttire({ id: 1, attire_type: "bride", price: 4000, amount_paid })] });
    expect(status(item(1000), "attires")).toBe("partial");
    expect(status(item(4000), "attires")).toBe("paid");
    expect(status(item(0), "attires")).toBe("unpaid");
  });
});

describe("other expenses", () => {
  it("are their own category, in the total and in the payments", () => {
    const data = plannerData({
      venues: [],
      "other-expenses": [
        anOtherExpense({ id: 1, name: "Verighete", price: 2400, amount_paid: 2400 }),
        anOtherExpense({ id: 2, name: "Invitații", price: 600, amount_paid: 200, due_date: "2027-04-01" }),
        anOtherExpense({ id: 3, name: "Coafor", price: null }),
      ],
    });
    const report = buildExpenseReport(data, money);
    expect(report.categories.find((category) => category.name === "Other")?.amount).toBe(3000);
    expect(report.total).toBe(3000);
    expect(report.rows.filter((row) => row.category === "Other").map((row) => [row.item, row.amount])).toEqual([
      ["Verighete", 2400],
      ["Invitații", 600],
      ["Coafor", null],
    ]);
    const lines = buildPaymentReport(data, report).lines.filter((line) => line.resource === "other-expenses");
    expect(lines.map((line) => [line.item, line.status, line.remaining])).toEqual([
      ["Invitații", "partial", 400],
      ["Coafor", "unpaid", null],
      ["Verighete", "paid", 0],
    ]);
  });

  it("works with data that has no other expenses list", () => {
    const data = plannerData();
    delete (data as Partial<PlannerData>)["other-expenses"];
    expect(buildExpenseReport(data, money).total).toBe(2100);
  });
});
