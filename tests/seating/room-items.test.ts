/** Room items: where a new one goes, and what happens to things when the room gets another size. */
import { describe, expect, it } from "vitest";

import { spotForFeature } from "@/features/seating/model/room/feature-spot";
import { newFeatureSize } from "@/features/seating/model/room/features";
import { findProblems } from "@/features/seating/model/room/overlaps";
import { movedByResize } from "@/features/seating/model/room/resize";
import type { PlanFeature, PlanTable } from "@/features/seating/model/room/types";

const room = { width: 20, length: 14 };
const table = (id: number, x: number, y: number): PlanTable => ({
  id,
  table_type: "guests",
  capacity: 10,
  plan_x: x,
  plan_y: y,
});
const item = (id: number, kind: string, more: Partial<PlanFeature> = {}): PlanFeature => ({
  ...{ id, kind, label: null, x: 10, y: 7, rotation: 0 },
  ...newFeatureSize(kind, room),
  ...more,
});

/** 24 tables that leave no free spot. */
const crowd = Array.from({ length: 24 }, (_, index) =>
  table(index + 1, 1.7 + (index % 6) * 3.3, 1.7 + Math.floor(index / 6) * 3.4),
);
const standing = (placed: boolean) =>
  new Map(crowd.map(({ id, plan_x, plan_y }) => [id, { x: plan_x!, y: plan_y!, placed }]));
const spot = (kind: string, placed: boolean, features: PlanFeature[] = []) =>
  spotForFeature(
    { kind, ...newFeatureSize(kind, room) },
    { room, tables: crowd, positions: standing(placed), features },
  );

describe("a new room item", () => {
  it("goes where its kind usually stands; tables nobody placed make room", () => {
    expect(spot("stage", false)).toEqual({ x: 10, y: 1.5 });
    expect(spot("dance_floor", false)).toEqual({ x: 10, y: 7 });
    expect(spot("bar", false).x).toBe(18);
    expect(spot("entrance", false)).toEqual({ x: 10, y: 13.8 });
  });

  it("stands inside a full room, and never on another item while there is space beside it", () => {
    for (const kind of ["stage", "dance_floor", "bar", "photo_corner"]) {
      const floor = item(1, "dance_floor");
      const added = item(2, kind, spot(kind, true, [floor]));
      const { outside, overlapping } = findProblems(
        { tables: [], positions: new Map(), features: [floor, added] },
        room,
      );
      expect({ kind, outside, overlapping }).toEqual({ kind, outside: [], overlapping: [] });
    }
  });
});

describe("a room of another size", () => {
  it("keeps what stands at a wall at that wall, and everything inside", () => {
    const door = item(1, "entrance", { x: 10, y: 13.8 });
    const stage = item(2, "stage", { y: 1.5 });
    const bar = item(3, "bar", { x: 17.9, y: 7 });
    const plan = { features: [door, stage, bar], tables: [table(1, 18, 12), table(2, 5, 5)] };
    const smaller = movedByResize(plan, room, { width: 15, length: 10 });
    expect(smaller.features).toEqual([
      { id: 1, x: 10, y: 9.8 },
      { id: 3, x: 12.9, y: 7 },
    ]);
    expect(smaller.tables).toEqual([{ id: 1, x: 13.53, y: 8.53 }]);
    const bigger = movedByResize(plan, room, { width: 20, length: 18 });
    expect(bigger).toEqual({ features: [{ id: 1, x: 10, y: 17.8 }], tables: [] });
  });
});
