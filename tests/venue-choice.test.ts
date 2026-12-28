/**
 * One venue of each type counts in the budget: the one picked for the event,
 * or the first added. The others are compared with it.
 */
import { describe, expect, it, vi } from "vitest";

import type { ApiRecord } from "@/lib/client/api";
import { buildExpenseReport, buildPaymentReport, type PlannerData } from "@/lib/client/expenses";
import { compareVenues, markOptions, pickVenue, type PickedVenues } from "@/lib/client/venue-choice";

const record = (fields: Partial<ApiRecord>): ApiRecord => ({ id: 1, ...fields }) as ApiRecord;
const NONE: PickedVenues = { restaurant: null, church: null, city_hall: null };

const VENUES = [
  record({ id: 1, name: "Lac", venue_type: "restaurant", price_menu_standard: 300, price_menu_vendor: 100 }),
  record({ id: 2, name: "Deal", venue_type: "restaurant", price_menu_standard: 200, price_menu_vendor: 50 }),
  record({ id: 3, name: "Sf. Ana", venue_type: "church", fees: [{ name: "Slujba", amount: 500 }] }),
  record({ id: 4, name: "Sf. Ion", venue_type: "church", fees: [{ name: "Slujba", amount: 900 }] }),
  record({ id: 5, name: "Sector 1", venue_type: "city_hall", fees: [{ name: "Taxa", amount: 150 }] }),
];

function wedding(picked: Partial<PickedVenues> = {}, venues = VENUES): PlannerData {
  return {
    guests: [record({ id: 1, rsvp_status: "yes", menu_type: "standard" }), record({ id: 2, rsvp_status: "yes", menu_type: "standard" })],
    tables: [], attires: [], decorations: [], "photo-videos": [], "other-expenses": [], tasks: [],
    entertainments: [record({ id: 1, type: "band", description: "Trupa", price: 1000, team_menus_standard: 2 })],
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
    expect(counted(wedding({ restaurant: 99, church: 1 }))).toEqual(["Lac", "Sector 1", "Sf. Ana"]);
  });
});

describe("comparing venues", () => {
  it("prices each venue of a type that has several, with the wedding's total", () => {
    const compared = compareVenues(wedding({ restaurant: 2 }));
    expect(compared.map(({ type, options }) => [type, options.map(({ venue, counted, cost, total }) => [venue.name, counted, cost, total])])).toEqual([
      ["restaurant", [["Lac", false, 800, 2450], ["Deal", true, 500, 2150]]],
      ["church", [["Sf. Ana", true, 500, 2150], ["Sf. Ion", false, 900, 2550]]],
    ]);
  });

  it("has nothing to compare with one venue of each type, and says when a price is missing", () => {
    expect(compareVenues(wedding({}, [VENUES[0], VENUES[2], VENUES[4]]))).toEqual([]);
    const unpriced = compareVenues(wedding({}, [VENUES[0], record({ id: 6, name: "Fără preț", venue_type: "restaurant" })]));
    expect(unpriced[0].options.map(({ cost }) => cost)).toEqual([800, null]);
  });

  it("keeps counting what was paid to a venue that isn't picked, but owes it nothing more", () => {
    const venues = VENUES.map((venue) => (venue.id === 1 ? { ...venue, amount_paid: 250 } : venue));
    const data = wedding({ restaurant: 2 }, venues);
    expect(report(data).total).toBe(2150 + 250);
    const line = buildPaymentReport(data, report(data)).lines.find(({ item }) => item === "Lac");
    expect(line).toMatchObject({ cost: 250, paid: 250, remaining: 0, status: "paid" });
    // Back at the first restaurant, the deposit is part of its cost again.
    expect(compareVenues(data)[0].options.map(({ total, paidElsewhere }) => [total, paidElsewhere])).toEqual([[2450, 0], [2400, 250]]);
  });
});

it("picking a venue leaves the dates and the other venues as they are", async () => {
  const sent: Array<[string, unknown]> = [];
  vi.stubGlobal("fetch", async (path: string, init?: RequestInit) => {
    if (init?.method === "PUT") sent.push([path, JSON.parse(String(init.body))]);
    return Response.json({
      event_date: "2027-06-12", event_time: "18:00", venue_id: 1,
      church: { venue_id: 3, date: null, time: "15:00" },
      city_hall: { venue_id: 5, date: "2027-06-11", time: "12:00" },
    });
  });
  await pickVenue("church", 4);
  vi.unstubAllGlobals();
  expect(sent).toEqual([["/api/v1/event", {
    event_date: "2027-06-12", event_time: "18:00", venue_id: 1,
    church_date: null, church_time: "15:00", church_venue_id: 4,
    city_hall_date: "2027-06-11", city_hall_time: "12:00", city_hall_venue_id: 5,
  }]]);
});
