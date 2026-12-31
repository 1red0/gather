/** Another table or room item like one that is there, and pillars, which have no name on the plan. */
import { beforeEach, describe, expect, it } from "vitest";

import { demoApi } from "@/features/demo/model/demo";
import { obstaclesOf } from "@/features/seating/model/arranging/floor";
import { spotForCopy } from "@/features/seating/model/room/feature-spot";
import { newFeatureSize, ofKind } from "@/features/seating/model/room/features";
import { featureFootprint, findProblems } from "@/features/seating/model/room/overlaps";
import { sizeText } from "@/features/seating/model/room/sizes";
import type { PlanFeature } from "@/features/seating/model/room/types";
import { signIn } from "../support/accounts";
import { call, ok, refusedWith } from "../support/api";
import { lastChange, undo } from "../support/history";

const room = { width: 20, length: 14 };
const item = (id: number, kind: string, more: Partial<PlanFeature> = {}): PlanFeature => ({
  ...{ id, kind, label: null, x: 10, y: 7, rotation: 0 },
  ...newFeatureSize(kind, room),
  ...more,
});
const problems = (...features: PlanFeature[]) => findProblems({ tables: [], positions: new Map(), features }, room);

describe("a copy of a table", () => {
  beforeEach(signIn);

  it("is like it, with the first free number and nobody at it, as one change", async () => {
    const table = await ok("tables", "POST", { body: { table_number: 5, capacity: 8, name: "Roses", notes: "VIP" } });
    await ok("roomTables", "PUT", { body: { tables: [{ id: table.id, x: 5, y: 5, rotation: 45, shape: "long" }] } });
    const copied = await ok("tableCopy", "POST", { params: { id: `${table.id}` }, body: { at: { x: 5, y: 8 } } });
    expect(copied.table).toMatchObject({
      ...{ table_type: "guests", table_number: 2, capacity: 8, name: null, notes: null, occupied: 0 },
      ...{ plan_x: 5, plan_y: 8, plan_rotation: 45, plan_shape: "long", plan_locked: false },
    });
    expect(await lastChange()).toMatchObject({ id: copied.change_id, summary: "Added table 2" });
    expect((await undo(copied.change_id)).status).toBe(200);
    expect(await ok("tables", "GET", {})).toHaveLength(1);
  });

  it("has no place on the plan unless it is given one", async () => {
    const table = await ok("tables", "POST", { body: { capacity: 8 } });
    const copied = await ok("tableCopy", "POST", { params: { id: `${table.id}` }, body: {} });
    expect(copied.table).toMatchObject({ plan_x: null, plan_y: null, plan_rotation: null });
  });

  it("is refused for a table there is only one of, and one that isn't there", async () => {
    const parents = await ok("tables", "POST", { body: { table_type: "parents" } });
    expect(await call("tableCopy", "POST", { params: { id: `${parents.id}` }, body: {} })).toEqual({
      status: 409,
      body: refusedWith("onlyOneTable", { type: "parents" }),
    });
    expect((await call("tableCopy", "POST", { params: { id: "999" }, body: {} })).status).toBe(404);
  });
});

it("works in the demo too", async () => {
  const demo = demoApi();
  interface Row {
    id: number;
    table_type: string;
    capacity: number;
  }
  const list = async () => (await demo("/api/v1/tables", "GET", undefined)) as Row[];
  const before = await list();
  const table = before.find(({ table_type }) => table_type === "guests")!;
  const at = { x: 3, y: 4 };
  const copied = (await demo(`/api/v1/tables/${table.id}/copy`, "POST", { at })) as { table: Row; change_id: number };
  expect(copied.table).toMatchObject({ capacity: table.capacity, plan_x: 3, plan_y: 4, occupied: 0 });
  expect(await list()).toHaveLength(before.length + 1);
  await demo(`/api/v1/history/${copied.change_id}/undo`, "POST", undefined);
  expect(await list()).toHaveLength(before.length);
});

describe("where a copy goes", () => {
  it("is right beside it, clear of everything, a door's copy too", () => {
    for (const kind of ["bar", "round_pillar", "entrance"]) {
      const first = item(1, kind);
      const half = { x: first.width / 2, y: first.length / 2 };
      const at = spotForCopy(first, half, { room, tables: [], positions: new Map(), features: [first] });
      const apart = Math.max(Math.abs(at.x - 10) - first.width, Math.abs(at.y - 7) - first.length);
      expect(apart, kind).toBeGreaterThanOrEqual(0.19);
      expect(apart, kind).toBeLessThan(1);
    }
  });
});

describe("a pillar", () => {
  it("may stand in a wall, and not on a table's place or the bar", () => {
    const pillar = item(1, "round_pillar");
    expect(problems(pillar, item(2, "wall")).overlapping).toEqual([]);
    expect(problems(pillar, item(2, "bar")).overlapping).toHaveLength(2);
    expect(obstaclesOf([pillar])).toMatchObject([{ gap: 0.2 }]);
  });

  it("is a circle when it is round, as long as it is wide", () => {
    expect(featureFootprint(item(1, "round_pillar"))).toEqual({ center: { x: 10, y: 7 }, radius: 0.25 });
    expect(featureFootprint(item(1, "square_pillar"))).toMatchObject({ half: { x: 0.25, y: 0.25 } });
    expect(ofKind("round_pillar", { width: 4, length: 1 })).toEqual({ kind: "round_pillar", width: 1, length: 1 });
    expect(ofKind("square_pillar", { width: 4, length: 1 })).toEqual({ kind: "square_pillar" });
    expect(sizeText(item(1, "round_pillar"))).toBe("Ø 0,5 m");
    expect(sizeText(item(1, "square_pillar"))).toBe("0,5 × 0,5 m");
  });
});
