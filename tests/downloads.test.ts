/** The CSV and PDF buttons are off while their file would have nothing in it. */
import { describe, expect, it } from "vitest";

import type { ApiRecord } from "@/lib/client/api";
import { hasBudget, hasGuestsToList, hasSeatedGuests, hasSeatingPlan } from "@/lib/client/downloads";
import type { PlannerData } from "@/lib/client/expenses";

const guest = (fields: Record<string, unknown> = {}) =>
  ({ id: 1, name: "Ana Pop", rsvp_status: "pending", table_id: null, ...fields }) as ApiRecord;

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
  const tables = [{ id: 7 } as ApiRecord];

  it("needs a guest at a table who hasn't declined", () => {
    expect(hasSeatedGuests([], [])).toBe(false);
    expect(hasSeatedGuests(tables, [guest()])).toBe(false);
    expect(hasSeatedGuests(tables, [guest({ table_id: 7, rsvp_status: "no" })])).toBe(false);
    expect(hasSeatedGuests(tables, [guest({ table_id: 7 })])).toBe(true);
  });
});

describe("the seating PDF", () => {
  const party = { id: 7, table_type: "wedding_party" } as ApiRecord;

  it("needs more than the empty table every wedding starts with", () => {
    expect(hasSeatingPlan([], [guest()])).toBe(false);
    expect(hasSeatingPlan([party], [])).toBe(false);
    expect(hasSeatingPlan([party], [guest({ rsvp_status: "no" })])).toBe(false);
    expect(hasSeatingPlan([party], [guest()])).toBe(true);
    expect(hasSeatingPlan([party, { id: 8 } as ApiRecord], [])).toBe(true);
  });
});

describe("the budget PDF", () => {
  const planner = (fields: Partial<PlannerData> = {}) =>
    ({
      guests: [],
      tables: [],
      tasks: [],
      venues: [],
      attires: [],
      decorations: [],
      entertainments: [],
      "photo-videos": [],
      "other-expenses": [],
      ...fields,
    }) as PlannerData;

  const unset = { amount: null, currency: "RON" } as const;

  it("needs a cost, a gift or a total budget; guests alone are not enough", () => {
    expect(hasBudget(planner(), unset)).toBe(false);
    expect(hasBudget(planner({ guests: [guest({ gift_amount: null }), guest({ gift_amount: 0 })] }), unset)).toBe(
      false,
    );
    expect(hasBudget(planner({ guests: [guest({ gift_amount: 500 })] }), unset)).toBe(true);
  });

  it("counts a total budget once it is set", () => {
    expect(hasBudget(planner(), null)).toBe(false);
    expect(hasBudget(planner(), { amount: 90_000, currency: "RON" })).toBe(true);
  });

  it.each(["venues", "attires", "decorations", "entertainments", "photo-videos", "other-expenses"] as const)(
    "counts %s, priced or not",
    (key) => {
      expect(hasBudget(planner({ [key]: [{ id: 1, price: null } as ApiRecord] }), unset)).toBe(true);
    },
  );
});
