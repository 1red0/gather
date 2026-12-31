/** Picking several guests in the seating plan, to seat them at one table together. */
import { describe, expect, it } from "vitest";

import {
  comingTo,
  isPicked,
  namesOf,
  titleOf,
  whereNow,
  withPicked,
  wouldFit,
  type PickedParties,
} from "@/features/seating/model/picked-parties";
import type { Party } from "@/features/seating/model/seating";
import type { SeatingTable, ShownGuest } from "@/shared/domain/records";

const party = (key: number, names: string[], tableId: number | null = null): Party => {
  const members = names.map((name, index) => ({ id: key + index, name }) as ShownGuest);
  return {
    key,
    holder: members[0]!,
    members,
    tableId,
    locked: false,
    declined: false,
    children: 0,
    seats: names.length,
  };
};

const pair = party(1, ["Ana", "Dan"]);
const single = party(10, ["Ion"]);
const seated = party(20, ["Maria"], 5);
const several = (...parties: Party[]): PickedParties => ({ since: parties[0]!.key, parties, picking: "several" });

describe("picking guests", () => {
  it("picks one at a time, and lets go of who is picked again", () => {
    const one = withPicked(null, pair, false);
    expect(one).toEqual({ since: 1, parties: [pair], picking: "one" });
    expect(withPicked(one, single, false)?.parties).toEqual([single]);
    expect(withPicked(one, pair, false)).toBeNull();
  });

  it("adds them while several are picked, and with Ctrl or Shift", () => {
    const both = withPicked(several(pair), single, false)!;
    expect(both).toEqual({ since: 1, parties: [pair, single], picking: "several" });
    expect(isPicked(both, single)).toBe(true);
    expect(withPicked(both, pair, false)?.parties).toEqual([single]);
    expect(withPicked(several(pair), pair, false)).toBeNull();
    expect(withPicked(withPicked(null, pair, false), single, true)?.parties).toEqual([pair, single]);
  });

  it("no longer swaps once there are two", () => {
    expect(withPicked({ ...several(pair), picking: "swap" }, single, true)?.picking).toBe("one");
    expect(withPicked(withPicked(several(pair), single, true), seated, true)?.parties).toHaveLength(3);
  });
});

describe("a table for all of them", () => {
  it("needs chairs only for those who don't sit there yet", () => {
    expect(comingTo([pair, seated], 5)).toEqual([pair]);
    expect(wouldFit([pair, seated], 5, 2)).toBe(true);
    expect(wouldFit([pair, seated], 6, 2)).toBe(false);
    expect(wouldFit([seated], 5, 8)).toBe(false);
  });

  it("says who they are and where they sit", () => {
    const tables = [{ id: 5, table_number: 3, name: null }] as SeatingTable[];
    expect([namesOf([pair]), titleOf([pair])]).toEqual(["Ana & Dan", "Ana & Dan"]);
    expect([namesOf([pair, single]), titleOf([pair, single])]).toEqual(["3 invitați", "3 invitați aleși"]);
    expect(whereNow([pair, single], tables)).toBe("Fără masă · au nevoie de 3 locuri");
    expect(whereNow([seated], tables)).toBe("Acum la Masa 3");
    expect(whereNow([pair, seated], tables)).toBe("au nevoie de 3 locuri");
  });
});
