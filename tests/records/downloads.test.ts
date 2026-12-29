/** The CSV and PDF buttons are off while their file would have nothing in it. */
import type { ShownGuest } from "@/shared/domain/records";
import { describe, expect, it } from "vitest";

import { hasBudget, hasGuestsToList, hasSeatedGuests, hasSeatingPlan } from "@/features/records/model/downloads";

import {
  aDecoration,
  aGuest,
  anAttire,
  anEntertainment,
  anOtherExpense,
  aPhotoVideo,
  aPlanner,
  aTable,
  aVenue,
} from "../support/records";

const ITEMS = {
  venues: aVenue(),
  attires: anAttire(),
  decorations: aDecoration(),
  entertainments: anEntertainment(),
  "photo-videos": aPhotoVideo(),
  "other-expenses": anOtherExpense(),
};
const guest = (fields: Partial<ShownGuest> = {}) => aGuest({ name: "Ana Pop", ...fields });

describe("the guest list PDF", () => {
  it("needs a guest who hasn't declined", () => {
    expect(hasGuestsToList([])).toBe(false);
    expect(hasGuestsToList([guest({ rsvp_status: "no" })])).toBe(false);
    expect(hasGuestsToList([guest({ rsvp_status: "no" }), guest()])).toBe(true);
    // Not at the party, but at the church: still on the list.
    expect(hasGuestsToList([guest({ rsvp_status: "no", attends_church: true, church_answer: "yes" })])).toBe(true);
  });
});

describe("the seating CSV", () => {
  const tables = [aTable({ id: 7 })];

  it("needs a guest at a table who hasn't declined", () => {
    expect(hasSeatedGuests([], [])).toBe(false);
    expect(hasSeatedGuests(tables, [guest()])).toBe(false);
    expect(hasSeatedGuests(tables, [guest({ table_id: 7, rsvp_status: "no" })])).toBe(false);
    expect(hasSeatedGuests(tables, [guest({ table_id: 7 })])).toBe(true);
  });
});

describe("the seating PDF", () => {
  const party = aTable({ id: 7, table_type: "wedding_party" });

  it("needs more than the empty table every wedding starts with", () => {
    expect(hasSeatingPlan([], [guest()])).toBe(false);
    expect(hasSeatingPlan([party], [])).toBe(false);
    expect(hasSeatingPlan([party], [guest({ rsvp_status: "no" })])).toBe(false);
    expect(hasSeatingPlan([party], [guest()])).toBe(true);
    expect(hasSeatingPlan([party, aTable({ id: 8 })], [])).toBe(true);
  });
});

describe("the budget PDF", () => {
  const unset = { amount: null, currency: "RON" } as const;

  it("needs a cost, a gift or a total budget; guests alone are not enough", () => {
    expect(hasBudget(aPlanner(), unset)).toBe(false);
    expect(hasBudget(aPlanner({ guests: [guest({ gift_amount: null }), guest({ gift_amount: 0 })] }), unset)).toBe(
      false,
    );
    expect(hasBudget(aPlanner({ guests: [guest({ gift_amount: 500 })] }), unset)).toBe(true);
  });

  it("counts a total budget once it is set", () => {
    expect(hasBudget(aPlanner(), null)).toBe(false);
    expect(hasBudget(aPlanner(), { amount: 90_000, currency: "RON" })).toBe(true);
  });

  it.each(Object.keys(ITEMS) as Array<keyof typeof ITEMS>)("counts %s, priced or not", (key) => {
    expect(hasBudget(aPlanner({ [key]: [ITEMS[key]] }), unset)).toBe(true);
  });
});
