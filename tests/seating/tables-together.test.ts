/** Several tables moved and put in line together, and what a moved table catches on and is measured against. */
import { describe, expect, it } from "vitest";

import { allMoving, boxOfItem, placesBeside } from "@/features/seating/model/room/beside";
import { boxAround } from "@/features/seating/model/room/geometry";
import {
  boxBetween,
  evenlySpaced,
  inLine,
  membersOf,
  movedTogether,
  touchedBy,
  type Member,
} from "@/features/seating/model/room/group";
import { caught, gapsAround, guideLines, middlesFor } from "@/features/seating/model/room/guides";
import type { PlanFeature, PlanTable } from "@/features/seating/model/room/types";

const room = { width: 20, length: 12 };
const half = { x: 1, y: 1 };
const member = (id: number, x: number, y: number, more: Partial<Member> = {}): Member => ({ id, x, y, half, ...more });
const table = (id: number, more: Partial<PlanTable> = {}): PlanTable => ({
  ...{ id, table_type: "guests", capacity: 10, plan_x: 1, plan_y: 1 },
  ...more,
});

describe("a group of tables", () => {
  it("leaves out what can't move: locked, waiting beside the plan, or gone", () => {
    const tables = [table(1), table(2, { plan_locked: true }), table(3), table(4)];
    const spots = new Map([
      [1, { x: 5, y: 5 }],
      [2, { x: 9, y: 5 }],
      [3, { x: 1, y: 14, isWaiting: true }],
    ]);
    expect(membersOf([1, 2, 3, 4, 5], tables, spots)).toMatchObject([{ id: 1, x: 5, y: 5 }]);
  });

  it("moves together, and stops when its first table is at the wall", () => {
    const group = [member(1, 3, 5), member(2, 8, 6)];
    expect(movedTogether(group, { x: 1.5, y: -1 }, room)).toEqual([
      { id: 1, x: 4.5, y: 4 },
      { id: 2, x: 9.5, y: 5 },
    ]);
    expect(movedTogether(group, { x: -5, y: 20 }, room)).toEqual([
      { id: 1, x: 1, y: 10 },
      { id: 2, x: 6, y: 11 },
    ]);
  });

  it("goes in a row or a column on the middle of the place it took", () => {
    const group = [member(1, 3, 5), member(2, 8, 6)];
    expect(inLine(group, "row", room)).toEqual([
      { id: 1, x: 3, y: 5.5 },
      { id: 2, x: 8, y: 5.5 },
    ]);
    expect(inLine(group, "column", room)).toEqual([
      { id: 1, x: 5.5, y: 5 },
      { id: 2, x: 5.5, y: 6 },
    ]);
  });

  it("gets the same space between neighbours, whatever their size, and its ends stay", () => {
    const wide = member(2, 5, 5, { half: { x: 2, y: 1 } });
    const spaced = evenlySpaced([member(3, 13, 5), member(1, 2, 5), wide, member(4, 11, 5.3)], room);
    expect(spaced).toEqual([
      { id: 1, x: 2, y: 5 },
      { id: 2, x: 6, y: 5 },
      { id: 4, x: 10, y: 5.3 },
      { id: 3, x: 13, y: 5 },
    ]);
    const down = evenlySpaced([member(1, 5, 2), member(2, 5, 4), member(3, 5, 10)], room);
    expect(down.map(({ y }) => y)).toEqual([2, 6, 10]);
    expect(evenlySpaced([], room)).toEqual([]);
  });

  it("is what a box touches, whichever way it was drawn", () => {
    const box = boxBetween({ x: 6, y: 6 }, { x: 0, y: 3.5 });
    expect(touchedBy(box, [member(1, 3, 3), member(2, 6.5, 6.5), member(3, 10, 5)])).toEqual([1, 2]);
  });
});

describe("what is moved", () => {
  const middles = middlesFor([{ x: 5.92, y: 3 }], room);

  it("catches on a middle that is near, only the ways it was moved", () => {
    expect(caught({ x: 6, y: 5 }, { x: 2, y: 5 }, middles, 0.2)).toEqual({ x: 5.92, y: 5 });
    expect(caught({ x: 6.3, y: 5.9 }, { x: 2, y: 5 }, middles, 0.2)).toEqual({ x: 6.3, y: 6 });
    // A step sideways doesn't pull it off its row.
    expect(caught({ x: 8, y: 3.1 }, { x: 7, y: 3.1 }, middles, 0.2)).toEqual({ x: 8, y: 3.1 });
  });

  it("shows a line through everything it stands in line with", () => {
    expect(guideLines({ x: 5.92, y: 6 }, middles)).toEqual([
      { from: { x: 5.92, y: 3 }, to: { x: 5.92, y: 6 } },
      { from: { x: 5.92, y: 6 }, to: { x: 10, y: 6 } },
    ]);
    expect(guideLines({ x: 1, y: 1 }, middles)).toEqual([]);
  });

  it("is measured to the next thing on each side, or to the wall", () => {
    const box = { left: 4, top: 4, right: 6, bottom: 6 };
    const others = [
      { left: 7.5, top: 5, right: 9, bottom: 8 },
      { left: 12, top: 4, right: 14, bottom: 6 },
      // Not beside it, and touching it.
      { left: 0, top: 9, right: 2, bottom: 11 },
      { left: 4, top: 2, right: 6, bottom: 4.01 },
    ];
    expect(gapsAround(box, others, room)).toEqual([
      { from: { x: 4, y: 5 }, to: { x: 0, y: 5 }, space: 4 },
      { from: { x: 6, y: 5.5 }, to: { x: 7.5, y: 5.5 }, space: 1.5 },
      { from: { x: 5, y: 4 }, to: { x: 5, y: 0 }, space: 4 },
      { from: { x: 5, y: 6 }, to: { x: 5, y: 12 }, space: 6 },
    ]);
  });

  it("is a whole group, beside everything else that stands in the room", () => {
    const bar: PlanFeature = { id: 1, kind: "bar", label: null, x: 15, y: 1, width: 4, length: 1, rotation: 90 };
    const spots = new Map([
      [1, { x: 3, y: 3 }],
      [2, { x: 7, y: 3 }],
      [3, { x: 11, y: 3 }],
      [4, { x: 1, y: 14, isWaiting: true }],
    ]);
    const plan = { tables: [table(1), table(2), table(3), table(4)], features: [bar], spots };
    const moved = allMoving({ type: "table", id: 1, at: { x: 3, y: 5 }, others: [{ id: 2, x: 7, y: 5 }] });
    const beside = placesBeside(
      moved.map(({ item }) => item),
      plan,
    );
    expect(beside).toEqual([
      { item: { type: "table", id: 3 }, at: { x: 11, y: 3 } },
      { item: { type: "feature", id: 1 }, at: { x: 15, y: 1 } },
    ]);
    const around = boxAround(moved.map((one) => boxOfItem(one, plan)));
    expect([around.left, around.right].map((side) => Math.round(side * 100) / 100)).toEqual([1.53, 8.47]);
  });
});
