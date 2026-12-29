/** The plants that draw the numbers: they must say the same as the number beside them. */
import { describe, expect, it } from "vitest";

import { costLeaves, onWreath, seatLeaves, wreath } from "@/shared/appearance/plant-shapes";

const seats = (capacity: number, taken: number) => seatLeaves(capacity, taken).map((leaf) => leaf.seat);

describe("a table's stem", () => {
  it("has one leaf per seat, painted for each one taken", () => {
    expect(seats(4, 0)).toEqual(["free", "free", "free", "free"]);
    expect(seats(4, 3)).toEqual(["taken", "taken", "taken", "free"]);
    expect(seats(4, 4)).toEqual(["taken", "taken", "taken", "taken"]);
  });

  it("marks the people over its capacity", () => {
    expect(seats(2, 4)).toEqual(["taken", "taken", "over", "over"]);
  });

  it("keeps every leaf on the stem", () => {
    for (const { at } of seatLeaves(15, 7)) expect(at > 0 && at < 100).toBe(true);
  });
});

describe("a cost's stem", () => {
  it("grows leaves only up to its length", () => {
    expect(costLeaves(4)).toEqual([]);
    expect(Math.max(...costLeaves(50).map((leaf) => leaf.at))).toBeLessThan(50);
    expect(costLeaves(100).length).toBeGreaterThan(costLeaves(50).length);
  });
});

describe("the wreath of yes answers", () => {
  it("is bare at 0%", () => {
    expect(wreath(0)).toEqual({ stem: "", leaves: [], hearts: [] });
  });

  it("grows with the share, clockwise from the top", () => {
    expect(wreath(1).leaves).toHaveLength(1);
    expect(wreath(70).leaves).toHaveLength(21);
    expect(wreath(100).leaves).toHaveLength(30);
    expect(wreath(100).hearts).toHaveLength(4);
    for (const { at } of wreath(33).leaves) expect(at).toBeLessThanOrEqual(33);
    expect(onWreath(25).x).toBeGreaterThan(onWreath(0).x);
  });

  it("never goes past a whole circle", () => {
    expect(wreath(140)).toEqual(wreath(100));
  });
});
