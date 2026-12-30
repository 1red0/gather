/** What the list columns say and are sorted by. */
import { afterAll, beforeAll, describe, expect, it } from "vitest";

import { enumLabel, recordName, sortValue } from "@/features/records/model/record-text";
import { sortItems } from "@/shared/client/sort";
import { DEFAULT_LANG, setCurrentLang } from "@/shared/i18n";

import { aGuest, anEntertainment, aPhotoVideo, aTask, aVenue } from "../support/records";

beforeAll(() => setCurrentLang("en"));
afterAll(() => setCurrentLang(DEFAULT_LANG));

describe("a fixed value", () => {
  it("is shown in words, whichever list its type belongs to", () => {
    expect(enumLabel("type", "photography")).toBe("Photography");
    expect(enumLabel("type", "music")).toBe("Music");
    expect(enumLabel("guest_side", "groom")).toBe("Groom's side");
    expect(enumLabel("name", "groom")).toBeNull();
  });
});

describe("a list is sorted", () => {
  it("by the fees of a church and the standard menu of a restaurant", () => {
    const fees = [
      { name: "Service", amount: 500 },
      { name: "Choir", amount: 300 },
    ];
    expect(sortValue(aVenue({ venue_type: "church", fees }), "venue_pricing")).toBe(800);
    expect(sortValue(aVenue({ price_menu_standard: 250 }), "venue_pricing")).toBe(250);
    expect(sortValue(aVenue(), "venue_pricing")).toBeNull();
  });

  it("by a table's number, not its id", () => {
    expect(sortValue(aGuest({ table_id: 9, table_number: 2 }), "table_id")).toBe(2);
    expect(sortValue(aGuest(), "table_id")).toBeNull();
  });

  it.each([
    ["venue_summary", aVenue({ name: "Lac" }), "Lac"],
    ["contact_summary", aVenue({ contact_phone: "0700" }), "0700"],
    ["capacity", aVenue({ capacity: 120 }), 120],
    ["payment_status", anEntertainment({ amount_paid: 50 }), 50],
    ["team_menus", aPhotoVideo({ team_menus_standard: 2, team_menus_vegetarian: 1 }), 3],
    ["price", anEntertainment({ price: 900 }), 900],
    ["ceremonies", aGuest({ attends_church: true }), 1],
    ["done", aTask({ done: true }), true],
    ["menu_type", aGuest({ menu_type: "vegetarian" }), "Vegetarian"],
    ["phone", aGuest(), null],
    ["name", aGuest({ name: "Ana" }), "Ana"],
  ])("by what the column %s shows", (field, record, value) => {
    expect(sortValue(record, field)).toBe(value);
  });

  it("by the words, not the stored codes", () => {
    const guests = [aGuest({ id: 1, rsvp_status: "yes" }), aGuest({ id: 2, rsvp_status: "pending" })];
    const sorted = sortItems(guests, { field: "rsvp_status", dir: "asc" }, sortValue);
    const words = sorted.map(({ rsvp_status }) => enumLabel("rsvp_status", rsvp_status));
    expect(words).toEqual(words.toSorted());
  });
});

describe("a record's name", () => {
  const columns = [
    ["attire_category", "Category"],
    ["description", "Details"],
  ] as const;

  it("is what it was called, or else its kind", () => {
    expect(recordName(aTask({ title: "Order the cake" }), columns)).toBe("Order the cake");
    const dress = { id: 1, attire_category: "dress", description: "" };
    expect(recordName({ ...dress, description: "Lace" }, columns)).toBe("Lace");
    expect(recordName(dress, columns)).toBe(enumLabel("attire_category", "dress"));
    expect(recordName(dress, [])).toBe("");
  });
});
