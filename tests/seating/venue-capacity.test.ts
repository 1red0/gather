/** Whether everyone fits in the restaurant. */
import { describe, expect, it } from "vitest";

import { tooFewPlaces } from "@/features/seating/model/venue-capacity";
import { aGuest, aVenue } from "../support/records";

const GUESTS = [
  aGuest({ id: 1, rsvp_status: "yes", children_count: 2 }),
  aGuest({ id: 2, rsvp_status: "yes" }),
  aGuest({ id: 3, rsvp_status: "pending" }),
  aGuest({ id: 4, rsvp_status: "no", children_count: 1 }),
];
const holding = (capacity: number | null) => tooFewPlaces(aVenue({ capacity }), GUESTS);

describe("a restaurant's places", () => {
  it("are too few for those who come, children included", () => {
    expect(holding(3)).toEqual({ capacity: 3, coming: 4, invited: 7, isOver: true });
  });

  it("may turn out too few while someone hasn't answered", () => {
    expect(holding(4)).toEqual({ capacity: 4, coming: 4, invited: 7, isOver: false });
  });

  it("are enough once everyone who may still come fits; who said no needs none", () => {
    expect(holding(5)).toBeNull();
  });

  it("are nothing to warn about without a capacity", () => {
    expect(holding(null)).toBeNull();
  });
});
