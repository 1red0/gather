/** What fits in the room: sizes, distances, overlaps and the suggested layout. */
import { beforeEach, describe, expect, it } from "vitest";
import { arrangeTables, layoutTables } from "@/features/seating/model/room/arrange";
import { chairOffsets, tableHalfExtent, tableSize } from "@/features/seating/model/room/table-size";
import { clampToRoom } from "@/features/seating/model/room/geometry";
import { findProblems, narrowestAisle, tablesOverlap } from "@/features/seating/model/room/overlaps";
import { roomFor, suggestedRoom } from "@/features/seating/model/room/room-size";
import type { PlanFeature, PlanTable, Point, Room } from "@/features/seating/model/room/types";
import { signIn } from "../support/accounts";

beforeEach(signIn);

describe("room plan geometry", () => {
  const table = (id: number, capacity: number, fields: Partial<PlanTable> = {}): PlanTable => ({
    id,
    table_type: "guests",
    capacity,
    ...fields,
  });
  const room = { width: 20, length: 14 };
  const item = (id: number, kind: string, fields: Partial<PlanFeature> = {}): PlanFeature => ({
    id,
    kind,
    label: null,
    x: 10,
    y: 7,
    width: 4,
    length: 1,
    rotation: 0,
    ...fields,
  });
  const problemsOf = (tables: PlanTable[], positions: Map<number, Point>, size: Room, features: PlanFeature[] = []) =>
    findProblems({ tables, positions, features }, size);
  const none = { overlapping: [], outside: [], blocking: [] };

  it("sizes tables from their seats", () => {
    expect(tableSize(table(1, 10))).toEqual({ shape: "round", width: 1.8, depth: 1.8 });
    expect(tableSize(table(1, 2)).width).toBe(0.8);
    expect(tableSize(table(1, 15)).width).toBe(2.7);
    // The wedding party sits on one side of a long table.
    const head = table(1, 6, { table_type: "wedding_party" });
    expect(tableSize(head)).toEqual({ shape: "long", width: 3.6, depth: 0.8 });
    expect(chairOffsets(head).every((chair) => chair.y > 0)).toBe(true);
    // A long guest table seats both sides.
    const long = table(1, 9, { plan_shape: "long" });
    expect(tableSize(long).width).toBe(3);
    expect(chairOffsets(long).filter((chair) => chair.y > 0)).toHaveLength(5);
    expect(chairOffsets(long)).toHaveLength(9);
    expect(chairOffsets(table(1, 12))).toHaveLength(12);
  });

  it("keeps a table's chairs inside its box, the head table's too", () => {
    for (const plan of [
      table(1, 6, { table_type: "wedding_party" }),
      table(2, 9, { plan_shape: "long" }),
      table(3, 10),
    ]) {
      const half = tableHalfExtent(plan, 0);
      for (const chair of chairOffsets(plan)) {
        expect(Math.abs(chair.x) + 0.21).toBeLessThanOrEqual(half.x + 1e-9);
        expect(Math.abs(chair.y) + 0.21).toBeLessThanOrEqual(half.y + 1e-9);
      }
    }
  });

  it("turns long tables", () => {
    const long = table(1, 10, { plan_shape: "long" });
    const flat = tableHalfExtent(long, 0);
    const turned = tableHalfExtent(long, 90);
    expect(turned.x).toBeCloseTo(flat.y);
    expect(turned.y).toBeCloseTo(flat.x);
  });

  it("finds tables that touch, stick out or stand on the dance floor", () => {
    const a = table(1, 10);
    const b = table(2, 10);
    expect(tablesOverlap({ table: a, at: { x: 5, y: 5 } }, { table: b, at: { x: 6, y: 5 } })).toBe(true);
    expect(tablesOverlap({ table: a, at: { x: 5, y: 5 } }, { table: b, at: { x: 9, y: 5 } })).toBe(false);
    const floor = item(1, "dance_floor", { x: 15, y: 7, length: 4 });
    const positions = new Map([
      [1, { x: 5, y: 5 }],
      [2, { x: 6, y: 5 }],
      [3, { x: 15, y: 7 }],
      [4, { x: 0.2, y: 12 }],
    ]);
    const tables = [a, b, table(3, 8), table(4, 4)];
    expect(problemsOf(tables, positions, room, [floor])).toEqual({
      overlapping: [
        { item: { type: "table", id: 1 }, others: [{ type: "table", id: 2 }] },
        { item: { type: "table", id: 2 }, others: [{ type: "table", id: 1 }] },
        { item: { type: "table", id: 3 }, others: [{ type: "feature", id: 1 }] },
        { item: { type: "feature", id: 1 }, others: [{ type: "table", id: 3 }] },
      ],
      outside: [{ type: "table", id: 4 }],
      blocking: [],
    });
  });

  it("measures turned things as they stand, not the box around them", () => {
    const long = (id: number) => table(id, 10, { plan_shape: "long", plan_rotation: 45 });
    // Side by side, both turned: their boxes cross, they don't.
    const apart = new Map([
      [1, { x: 5, y: 5 }],
      [2, { x: 8, y: 5 }],
    ]);
    expect(problemsOf([long(1), long(2)], apart, room)).toEqual(none);
    expect(narrowestAisle({ tables: [long(1), long(2)], positions: apart, features: [] })?.space).toBeCloseTo(0.08, 1);
    const near = new Map([
      [1, { x: 5, y: 5 }],
      [2, { x: 7, y: 5 }],
    ]);
    expect(problemsOf([long(1), long(2)], near, room).overlapping).toHaveLength(2);
  });

  it("finds room items on each other, except those that belong together", () => {
    const stage = item(1, "stage", { width: 5, length: 3 });
    expect(problemsOf([], new Map(), room, [stage, item(2, "dj")])).toEqual(none);
    expect(problemsOf([], new Map(), room, [stage, item(2, "bar")]).overlapping).toHaveLength(2);
    expect(problemsOf([], new Map(), room, [item(1, "wall"), item(2, "wall", { rotation: 90 })])).toEqual(none);
  });

  it("finds what stands in front of a door", () => {
    const door = item(1, "entrance", { x: 10, y: 13.8, width: 2, length: 0.4 });
    const guests = table(1, 8);
    const at = (y: number) => problemsOf([guests], new Map([[1, { x: 10, y }]]), room, [door]).blocking;
    expect(at(11.5)).toEqual([{ type: "table", id: 1 }]);
    expect(at(10)).toEqual([]);
  });

  it("measures the narrowest way between tables, only when people need more", () => {
    const tables = [table(1, 10), table(2, 10), table(3, 10)];
    const aisle = (x: number) => {
      const positions = new Map([
        [1, { x: 2, y: 5 }],
        [2, { x: 2 + x, y: 5 }],
        [3, { x: 15, y: 5 }],
      ]);
      return narrowestAisle({ tables, positions, features: [] });
    };
    // Each takes 2.94 m across with its chairs.
    expect(aisle(3.44)?.space).toBeCloseTo(0.5);
    expect(aisle(3.44)?.between).toEqual([1, 2]);
    expect(aisle(3.84)).toBeNull();
  });

  it("arranges tables inside the room without touching each other or the dance floor", () => {
    const tables = [
      table(1, 4, { table_type: "wedding_party" }),
      ...Array.from({ length: 11 }, (_, index) => table(index + 2, index % 2 ? 8 : 10)),
    ];
    const floor: PlanFeature = {
      id: 1,
      kind: "dance_floor",
      label: null,
      x: 10,
      y: 7,
      width: 5,
      length: 4,
      rotation: 0,
    };
    const spots = arrangeTables(tables, room, [floor]);
    expect(spots).toHaveLength(12);
    const positions = new Map(spots.map((spot) => [spot.id, spot]));
    expect(problemsOf(tables, positions, room, [floor])).toEqual(none);
    // The head table is centred along the top wall.
    expect(positions.get(1)).toMatchObject({ x: 10 });
    expect(positions.get(1)!.y).toBeLessThan(3);
  });

  it("says which tables found no room, and stays quick when the room is full", () => {
    const many = Array.from({ length: 80 }, (_, index) => table(index + 1, 10));
    const floor: PlanFeature = {
      id: 1,
      kind: "dance_floor",
      label: null,
      x: 100,
      y: 100,
      width: 199,
      length: 199,
      rotation: 0,
    };
    const started = performance.now();
    const spots = arrangeTables(many, { width: 200, length: 200 }, [floor]);
    expect(performance.now() - started).toBeLessThan(1500);
    expect(spots.every((spot) => !spot.fits)).toBe(true);
    const crowded = arrangeTables(many, { width: 12, length: 10 }, []);
    expect(crowded.filter((spot) => spot.fits).length).toBeGreaterThan(0);
    expect(crowded.filter((spot) => !spot.fits).length).toBeGreaterThan(0);
  });

  it("finds room items that stick out of the room", () => {
    const items = [
      item(1, "stage", { y: 1, width: 5, length: 3 }),
      item(2, "bar", { x: 19 }),
      item(3, "bar", { x: 19, y: 11, rotation: 90 }),
    ];
    expect(problemsOf([], new Map(), room, items).outside).toEqual([
      { type: "feature", id: 1 },
      { type: "feature", id: 2 },
    ]);
  });

  it("keeps saved tables where they are and finds spots for the rest", () => {
    const tables = [table(1, 10, { plan_x: 5, plan_y: 5 }), table(2, 10)];
    const layout = layoutTables(tables, room, []);
    expect(layout.get(1)).toEqual({ x: 5, y: 5, placed: true });
    expect(layout.get(2)?.placed).toBe(false);
    expect(problemsOf(tables, layout, room)).toEqual(none);
  });

  it("suggests a bigger room for many tables until a size is saved", () => {
    const many = Array.from({ length: 40 }, (_, index) => table(index + 1, 10));
    const big = suggestedRoom(many);
    expect(big.width).toBeGreaterThan(20);
    expect(big.width / big.length).toBeCloseTo(20 / 14, 0);
    expect(problemsOf(many, new Map(arrangeTables(many, big, []).map((spot) => [spot.id, spot])), big)).toEqual(none);
    expect(suggestedRoom([table(1, 10)])).toEqual(room);
    // Only the size, never the rest of the saved plan (the API refuses unknown fields).
    expect(roomFor({ width: 20, length: 14, saved: false, features: [] }, [table(1, 10)])).toEqual(room);
    expect(roomFor({ width: 12, length: 9, saved: true, features: [] }, many)).toEqual({ width: 12, length: 9 });
    expect(roomFor({ width: 20, length: 14, saved: false, features: [] }, many)).toEqual(big);
  });

  it("keeps things inside the room while dragging", () => {
    expect(clampToRoom({ x: -3, y: 30 }, { x: 1, y: 1 }, room)).toEqual({ x: 1, y: 13 });
    // Bigger than the room: centred.
    expect(clampToRoom({ x: 3, y: 3 }, { x: 15, y: 1 }, room)).toEqual({ x: 10, y: 3 });
  });
});
