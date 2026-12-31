/** The budget so far is for the guests who said yes; the estimate also counts those who haven't answered. */
import { describe, expect, it } from "vitest";

import { calendarItems } from "@/features/calendar/model/calendar";
import { buildExpenseReport } from "@/features/expenses/model/expense-report";
import { confirmedText, estimateText, ifEveryoneComes, soFarText } from "@/features/expenses/model/guests-counted";
import { buildPaymentReport } from "@/features/expenses/model/payment-report";
import { itemAt } from "@/shared/item-at";

import { aGuest, aVenue } from "../support/records";
import { plannerData } from "./pdf-input";

const money = (value: number) => `${value} RON`;

/** A restaurant only, and two families: one that said yes, one still to answer; and someone who said no. */
const wedding = (waiting: "pending" | "no" = "pending") =>
  plannerData({
    guests: [
      aGuest({ id: 1, rsvp_status: "yes", menu_type: "standard" }),
      aGuest({ id: 2, rsvp_status: waiting, menu_type: "vegetarian", children_count: 2 }),
      aGuest({ id: 3, rsvp_status: "no", menu_type: "standard", children_count: 3 }),
    ],
    venues: [
      aVenue({
        id: 7,
        name: "Restaurant Lac",
        price_menu_standard: 300,
        price_menu_vegetarian: 250,
        price_menu_child: 100,
        price_drinks: 50,
        due_date: "2027-05-01",
      }),
    ],
    attires: [],
    decorations: [],
    entertainments: [],
    "photo-videos": [],
  });

const reports = (data: ReturnType<typeof wedding>) => ({
  soFar: buildExpenseReport(data, money),
  estimate: buildExpenseReport(ifEveryoneComes(data), money),
});

describe("the budget so far and the estimated value", () => {
  it("differ by the guests who haven't answered, with their children and menus", () => {
    const { soFar, estimate } = reports(wedding());
    expect([soFar.guestCount, soFar.total]).toEqual([1, 350]);
    // A vegetarian menu with drinks, and two children's menus; nobody of the family that said no.
    expect([estimate.guestCount, estimate.total]).toEqual([4, 350 + 300 + 200]);
    expect(soFarText(soFar)).toBe("Pentru 1 invitat care a confirmat");
    expect(estimateText(estimate, soFar)).toBe("Pentru 4 invitați: confirmați 1, fără răspuns 3");
  });

  it("are the same once everyone has answered", () => {
    const { soFar, estimate } = reports(wedding("no"));
    expect(estimate.total).toBe(soFar.total);
    expect(estimateText(estimate, soFar)).toBe("La fel, pentru că au răspuns toți");
  });

  it("say so while nobody has said yes", () => {
    expect(soFarText({ guestCount: 0 })).toBe("Niciun invitat nu a confirmat încă");
    expect(confirmedText(0)).toBe("niciun invitat confirmat încă");
  });
});

const NO_MOMENT = { date: null, time: null, location_name: null };
const NO_EVENT = { event_date: null, event_time: null, location_name: null, church: NO_MOMENT, city_hall: NO_MOMENT };

describe("a payment that depends on the number of guests", () => {
  const dueDetail = (data: ReturnType<typeof wedding>) => {
    const report = buildPaymentReport(data, buildExpenseReport(data, money));
    return itemAt(calendarItems(data, report, NO_EVENT, { currency: "RON", rate: 5, format: money }), 0).detail;
  };

  const restaurant = (data: ReturnType<typeof wedding>) =>
    itemAt(buildPaymentReport(data, buildExpenseReport(data, money)).lines, 0);

  it("says for how many it is while more may still come", () => {
    const line = restaurant(wedding());
    expect(line.confirmed_so_far).toBe(1);
    expect(dueDetail(wedding())).toBe("350 RON, pentru 1 invitat confirmat până acum");
  });

  it("says nothing more once everyone has answered", () => {
    const line = restaurant(wedding("no"));
    expect(line.confirmed_so_far).toBeNull();
    expect(dueDetail(wedding("no"))).toBe("350 RON");
  });
});
