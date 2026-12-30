/** The ways offered to lay the tables out: everything has a place, or the couple hears what would help. */
import { beforeEach, describe, expect, it } from "vitest";
import { layoutsFor, tablesIn, type Layout, type Plan } from "@/features/seating/model/arranging/layouts";
import { layoutTables } from "@/features/seating/model/room/arrange";
import { findProblems } from "@/features/seating/model/room/overlaps";
import type { PlanFeature, Room } from "@/features/seating/model/room/types";
import type { SeatingTable } from "@/shared/domain/records";
import { itemAt } from "@/shared/item-at";
import { signIn } from "../support/accounts";

beforeEach(signIn);

const table = (id: number, capacity = 10, fields: Partial<SeatingTable> = {}): SeatingTable => ({
  id,
  table_number: id,
  name: null,
  table_type: "guests",
  capacity,
  notes: null,
  plan_x: null,
  plan_y: null,
  plan_rotation: null,
  plan_shape: null,
  plan_locked: false,
  occupied: 0,
  available_seats: capacity,
  ...fields,
});
const tables = (count: number, capacity: number, from = 1) =>
  Array.from({ length: count }, (_, index) => table(from + index, capacity));
const couple = table(1, 4, { table_type: "wedding_party" });
const parents = table(2, 4, { table_type: "parents" });

/** A room item: its kind, its middle, its size and its turn. */
type Placed = [kind: string, x: number, y: number, width: number, length: number, rotation?: number];
const items = (...placed: Placed[]): PlanFeature[] =>
  placed.map(([kind, x, y, width, length, rotation = 0], index) => ({
    id: index + 1,
    kind,
    label: null,
    x,
    y,
    width,
    length,
    rotation,
  }));

const planOf = (room: Room, all: SeatingTable[], features: PlanFeature[] = [], empty: number[] = []): Plan => ({
  tables: all,
  room,
  features,
  spots: layoutTables(all, room, features),
  empty: new Set(empty),
});
const arrangeAll = (plan: Plan) => layoutsFor(plan, tablesIn("unlocked", plan, new Set())).layouts;

const problemsIn = ({ tables: turned, positions }: Layout, { features, room }: Plan) =>
  findProblems({ tables: turned, positions, features }, room);
const none = { overlapping: [], outside: [], blocking: [] };
const spotOf = ({ positions }: Layout, id: number) => positions.get(id) ?? { x: NaN, y: NaN };

describe("table layouts", () => {
  const stage: Placed = ["stage", 10, 1.5, 5, 3];
  const danceFloor: Placed = ["dance_floor", 10, 7.5, 6, 5];
  const door: Placed = ["entrance", 10, 13.8, 2, 0.4];

  it.each<[string, Room, SeatingTable[], PlanFeature[]]>([
    ["five tables in a small room", { width: 10, length: 8 }, tables(5, 8), []],
    [
      "sixteen around a dance floor",
      { width: 22, length: 16 },
      [couple, parents, ...tables(16, 8, 3)],
      items(["dance_floor", 11, 8, 6, 5]),
    ],
    ["one of 15 among tens", { width: 20, length: 14 }, [couple, table(3, 15), ...tables(9, 10, 4)], []],
    ["a wide room", { width: 30, length: 8 }, [couple, parents, ...tables(12, 10, 3)], []],
    ["a long room", { width: 8, length: 30 }, [couple, parents, ...tables(12, 10, 3)], []],
    [
      "long tables turned a quarter",
      { width: 20, length: 14 },
      tables(6, 12).map((one) => ({ ...one, plan_shape: "long" as const, plan_rotation: 90 })),
      [],
    ],
    [
      "a corner cut off by walls",
      { width: 20, length: 14 },
      [couple, parents, ...tables(8, 10, 3)],
      items(["wall", 14, 2.5, 0.2, 5], ["wall", 17, 5, 6, 0.2], ["entrance", 0.2, 7, 2, 0.4, 90]),
    ],
  ])("has a place for every table in every layout: %s", (_, room, all, features) => {
    const plan = planOf(room, all, features);
    for (const layout of arrangeAll(plan)) {
      expect(layout.missing, layout.pattern).toEqual([]);
      expect(problemsIn(layout, plan), layout.pattern).toEqual(none);
    }
  });

  it("puts nobody in the corner that walls cut off", () => {
    const walls = items(["wall", 14, 2.5, 0.2, 5], ["wall", 17, 5, 6, 0.2]);
    for (const layout of arrangeAll(planOf({ width: 20, length: 14 }, tables(9, 8), walls)))
      for (const { x, y } of layout.positions.values()) expect(x > 14 && y < 5).toBe(false);
  });

  it("seats the couple by the stage with the parents beside them, and leaves the entrance free", () => {
    const plan = planOf(
      { width: 20, length: 14 },
      [couple, parents, ...tables(8, 8, 3)],
      items(stage, danceFloor, door),
    );
    for (const layout of arrangeAll(plan)) {
      const at = spotOf(layout, 1);
      expect(Math.hypot(at.x - 10, at.y - 1.5)).toBeLessThan(6);
      expect(Math.hypot(at.x - spotOf(layout, 2).x, at.y - spotOf(layout, 2).y)).toBeLessThan(4);
      for (const { x, y } of layout.positions.values()) expect(Math.abs(x - 10) < 1 && y > 11.5).toBe(false);
    }
  });

  it("says how many fit and what would help, and takes off the plan what has no place", () => {
    const placed = tables(8, 10).map((one, index) => ({ ...one, plan_x: 2 + index * 0.1, plan_y: 2 }));
    const crowded = planOf({ width: 12, length: 10 }, placed, items(["dance_floor", 6, 5, 6, 5]));
    const rows = itemAt(arrangeAll(crowded), 1);
    expect(rows.missing.length).toBeGreaterThan(0);
    expect(rows.off).toEqual(rows.missing.map(({ id }) => id));
    expect(rows.positions.size + rows.missing.length).toBe(8);
    expect(problemsIn(rows, crowded)).toEqual(none);
    expect(rows.help?.kind).toBe("room");

    // One table too many for this dance floor: a smaller one is enough.
    const fits = (n: number, features: PlanFeature[]) =>
      itemAt(arrangeAll(planOf({ width: 14, length: 12 }, tables(n, 10), features)), 1);
    const big = items(["dance_floor", 7, 6, 7, 6]);
    const most = Array.from({ length: 12 }, (_, n) => n + 1).filter((n) => !fits(n, big).missing.length).length;
    expect(fits(most + 1, big).help?.kind).toBe("dance_floor");
    expect(itemAt(arrangeAll(planOf({ width: 3, length: 3 }, tables(40, 10))), 0).help).toEqual({ kind: "fewer" });
  });

  it("moves only what it was asked to, never a locked table", () => {
    const all = [
      table(1, 8, { plan_x: 3, plan_y: 3, plan_locked: true }),
      table(2, 8, { plan_x: 8, plan_y: 3 }),
      ...tables(4, 8, 3),
    ];
    const plan = planOf({ width: 20, length: 14 }, all);
    const idsIn = (scope: Parameters<typeof tablesIn>[0], picked: number[] = []) =>
      tablesIn(scope, plan, new Set(picked)).map(({ id }) => id);
    expect(idsIn("loose")).toEqual([3, 4, 5, 6]);
    expect(idsIn("unlocked")).toEqual([2, 3, 4, 5, 6]);
    expect(idsIn("picked", [1, 2])).toEqual([2]);

    const { fixed, layouts } = layoutsFor(plan, tablesIn("loose", plan, new Set()));
    expect(fixed.map(({ id }) => id)).toEqual([1, 2]);
    for (const layout of layouts) {
      expect(spotOf(layout, 1)).toMatchObject({ x: 3, y: 3 });
      expect(spotOf(layout, 2)).toMatchObject({ x: 8, y: 3 });
      expect([...layout.moving].toSorted((a, b) => a - b)).toEqual([3, 4, 5, 6]);
      expect(problemsIn(layout, plan)).toEqual(none);
    }
  });

  it("has nothing to change once a layout is kept", () => {
    const room = { width: 20, length: 14 };
    const layout = itemAt(arrangeAll(planOf(room, [couple, ...tables(7, 8, 3)])), 0);
    const kept = layout.tables.map((one) => {
      const { x, y } = spotOf(layout, one.id);
      return { ...one, plan_x: x, plan_y: y };
    });
    expect(itemAt(arrangeAll(planOf(room, kept)), 0).changes).toEqual([]);
  });

  it("gives empty tables the places furthest from the couple", () => {
    const layout = itemAt(arrangeAll(planOf({ width: 20, length: 14 }, [couple, ...tables(9, 8, 3)], [], [3])), 1);
    const far = (id: number) =>
      Math.hypot(spotOf(layout, id).x - spotOf(layout, 1).x, spotOf(layout, id).y - spotOf(layout, 1).y);
    for (let id = 4; id <= 11; id++) expect(far(3)).toBeGreaterThanOrEqual(far(id));
  });

  it("stays quick with many tables in a big room", () => {
    const plan = planOf({ width: 60, length: 40 }, [couple, parents, ...tables(80, 10, 3)], items(stage, danceFloor));
    const started = performance.now();
    arrangeAll(plan);
    expect(performance.now() - started).toBeLessThan(1500);
  });
});
