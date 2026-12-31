/**
 * One venue of each type counts in the budget: the one picked for the event,
 * or the first added. The others are compared with it.
 */
import type { PlannerData } from "@/shared/domain/records";
import { describe, expect, it, vi } from "vitest";

import { buildExpenseReport } from "@/features/expenses/model/expense-report";
import { buildPaymentReport } from "@/features/expenses/model/payment-report";
import {
  compareVenues,
  isFirstOfType,
  markOptions,
  pickVenue,
  type PickedVenues,
} from "@/features/expenses/model/venue-choice";
import { pricePerPerson } from "@/features/expenses/model/restaurant-prices";
import { itemAt } from "@/shared/item-at";
import { aGuest, aVenue, anEntertainment } from "../support/records";
import { sentJson } from "../support/requests";

const NONE: PickedVenues = { restaurant: null, church: null, city_hall: null };

const VENUES = [
  aVenue({ id: 1, name: "Lac", venue_type: "restaurant", price_menu_standard: 300, price_menu_vendor: 100 }),
  aVenue({ id: 2, name: "Deal", venue_type: "restaurant", price_menu_standard: 200, price_menu_vendor: 50 }),
  aVenue({ id: 3, name: "Sf. Ana", venue_type: "church", fees: [{ name: "Slujba", amount: 500 }] }),
  aVenue({ id: 4, name: "Sf. Ion", venue_type: "church", fees: [{ name: "Slujba", amount: 900 }] }),
  aVenue({ id: 5, name: "Sector 1", venue_type: "city_hall", fees: [{ name: "Taxa", amount: 150 }] }),
];

function wedding(picked: Partial<PickedVenues> = {}, venues = VENUES): PlannerData {
  return {
    guests: [
      aGuest({ id: 1, rsvp_status: "yes", menu_type: "standard" }),
      aGuest({ id: 2, rsvp_status: "yes", menu_type: "standard" }),
    ],
    tables: [],
    attires: [],
    decorations: [],
    "photo-videos": [],
    "other-expenses": [],
    tasks: [],
    entertainments: [
      anEntertainment({ id: 1, type: "music", description: "Trupa", price: 1000, team_menus_standard: 2 }),
    ],
    venues: markOptions(venues, { ...NONE, ...picked }),
  };
}
const report = (data: PlannerData) => buildExpenseReport(data, String);
const counted = (data: PlannerData) => report(data).venues.map(({ venue }) => venue.name);

describe("the venue that counts", () => {
  it("is the first added of each type until one is picked", () => {
    expect(counted(wedding())).toEqual(["Lac", "Sector 1", "Sf. Ana"]);
    // 2 × 300 + the band's 2 × 100, its price, 500 and 150.
    expect(report(wedding()).total).toBe(2450);
  });

  it("is the one picked, whose bill also gets the vendors' team menus", () => {
    const data = wedding({ restaurant: 2, church: 4 });
    expect(counted(data)).toEqual(["Deal", "Sector 1", "Sf. Ion"]);
    expect(report(data).total).toBe(2 * 200 + 2 * 50 + 1000 + 900 + 150);
  });

  it("ignores a picked venue that is gone or of another type", () => {
    expect(counted(wedding({ restaurant: 99, church: 5 }))).toEqual(["Lac", "Sector 1", "Sf. Ana"]);
  });

  it("is no church when the religious ceremony is held at a restaurant, whose menus count only for the party", () => {
    const data = wedding({ restaurant: 2, church: 1 });
    expect(counted(data)).toEqual(["Deal", "Sector 1"]);
    expect(report(data).total).toBe(2 * 200 + 2 * 50 + 1000 + 150);
    expect(compareVenues(data).map(({ type }) => type)).toEqual(["restaurant"]);
  });
});

it("only the first venue of a type whose place is free is offered for the wedding", () => {
  const church = itemAt(VENUES, 2);
  const restaurants = VENUES.slice(0, 2);
  expect(isFirstOfType(church, restaurants, NONE)).toBe(true);
  expect(isFirstOfType(church, VENUES.slice(3), NONE)).toBe(false);
  // The religious ceremony is at the restaurant already.
  expect(isFirstOfType(church, restaurants, { ...NONE, church: 1 })).toBe(false);
});

describe("comparing venues", () => {
  it("prices each venue of a type that has several, with the wedding's total", () => {
    const compared = compareVenues(wedding({ restaurant: 2 }));
    expect(
      compared.map(({ type, options }) => [
        type,
        options.map(({ venue, counted, cost, total }) => [venue.name, counted, cost, total]),
      ]),
    ).toEqual([
      [
        "restaurant",
        [
          ["Lac", false, 800, 2450],
          ["Deal", true, 500, 2150],
        ],
      ],
      [
        "church",
        [
          ["Sf. Ana", true, 500, 2150],
          ["Sf. Ion", false, 900, 2550],
        ],
      ],
    ]);
  });

  it("prices them for a number of guests instead of the list, and says where they don't all fit", () => {
    const venues = VENUES.map((venue) => (venue.id === 2 ? { ...venue, capacity: 100, amount_paid: 250 } : venue));
    const forGuests = (count: number | null) =>
      itemAt(compareVenues(wedding({ restaurant: 2 }, venues), count), 0).options.map(({ cost, paid, fits }) => [
        cost,
        paid,
        fits,
      ]);
    // 120 × the menu, and the band's two menus.
    expect(forGuests(120)).toEqual([
      [120 * 300 + 200, 0, null],
      [120 * 200 + 100, 250, false],
    ]);
    expect(forGuests(100).map(([, , fits]) => fits)).toEqual([null, true]);
    expect(forGuests(null).map(([cost]) => cost)).toEqual([800, 500]);
  });

  it("has nothing to compare with one venue of each type, and says when a price is missing", () => {
    expect(compareVenues(wedding({}, [itemAt(VENUES, 0), itemAt(VENUES, 2), itemAt(VENUES, 4)]))).toEqual([]);
    const unpriced = compareVenues(
      wedding({}, [itemAt(VENUES, 0), aVenue({ id: 6, name: "Fără preț", venue_type: "restaurant" })]),
    );
    expect(itemAt(unpriced, 0).options.map(({ cost }) => cost)).toEqual([800, null]);
  });

  it("keeps counting what was paid to a venue that isn't picked, but owes it nothing more", () => {
    const venues = VENUES.map((venue) => (venue.id === 1 ? { ...venue, amount_paid: 250 } : venue));
    const data = wedding({ restaurant: 2 }, venues);
    expect(report(data).total).toBe(2150 + 250);
    const line = buildPaymentReport(data, report(data)).lines.find(({ item }) => item === "Lac");
    expect(line).toMatchObject({ cost: 250, paid: 250, remaining: 0, status: "paid" });
    // Back at the first restaurant, the deposit is part of its cost again.
    expect(itemAt(compareVenues(data), 0).options.map(({ total, paidElsewhere }) => [total, paidElsewhere])).toEqual([
      [2450, 0],
      [2400, 250],
    ]);
  });
});

it("a guest costs a menu and the drinks, once these have a price", () => {
  const priced = (fields: Parameters<typeof aVenue>[0]) => pricePerPerson(aVenue(fields));
  expect(priced({ price_menu_standard: 300, price_drinks: 90 })).toEqual({ total: 390, hasDrinks: true });
  expect(priced({ price_menu_standard: 300 })).toEqual({ total: 300, hasDrinks: false });
  expect(priced({ price_drinks: 90 })).toBeNull();
});

it("picking a venue sends only that venue, so nobody else's change is written over", async () => {
  const sent: unknown[] = [];
  vi.stubGlobal("fetch", async (path: string, init?: RequestInit) => {
    sent.push([init?.method, path, sentJson(init)]);
    return Response.json({});
  });
  await pickVenue("church", 4);
  await pickVenue("restaurant", null);
  vi.unstubAllGlobals();
  expect(sent).toEqual([
    ["PATCH", "/api/v1/event", { church_venue_id: 4 }],
    ["PATCH", "/api/v1/event", { venue_id: null }],
  ]);
});
