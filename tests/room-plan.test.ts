/**
 * The room plan: the room's size, table positions (one table or many in one
 * change), room items (dance floor, stage…), their history and undo, the
 * rules the API enforces, and the geometry the screen and the PDF share
 * (table sizes, overlaps, arranging tables, a room big enough for them).
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { arrangeTables, layoutTables } from "@/features/seating/model/room/arrange";
import { chairOffsets, tableHalfExtent, tableSize } from "@/features/seating/model/room/table-size";
import { clampToRoom } from "@/features/seating/model/room/geometry";
import { featuresOutside, findClashes, tablesOverlap } from "@/features/seating/model/room/overlaps";
import { roomFor, suggestedRoom } from "@/features/seating/model/room/room-size";
import { type PlanFeature, type PlanTable } from "@/features/seating/model/room/types";
import { translateSummary } from "@/features/history/model/history-text";
import { setCurrentLang } from "@/shared/i18n";

import { call as callRoute, signIn, type Routes } from "./helpers";

let routes: Record<string, Routes>;

beforeAll(async () => {
  routes = {
    room: await import("@/app/api/v1/room/route"),
    roomTables: await import("@/app/api/v1/room/tables/route"),
    features: await import("@/app/api/v1/room/features/route"),
    feature: await import("@/app/api/v1/room/features/[id]/route"),
    tables: await import("@/app/api/v1/tables/route"),
    table: await import("@/app/api/v1/tables/[id]/route"),
    history: await import("@/app/api/v1/history/route"),
    undo: await import("@/app/api/v1/history/[id]/undo/route"),
  };
});

beforeEach(signIn);

type Method = "GET" | "POST" | "PUT" | "PATCH" | "DELETE";
const call = (name: string, method: Method, options?: Parameters<typeof callRoute>[2]) =>
  callRoute(routes[name], method, options);
const history = async () =>
  (await call("history", "GET")).body as Array<{
    id: number;
    summary: string;
    entity: string;
    entity_id: number | null;
  }>;
const undo = (id: number) => call("undo", "POST", { params: { id: String(id) } });

async function addTable(fields: Record<string, unknown> = {}) {
  const result = await call("tables", "POST", { body: { table_type: "guests", capacity: 10, ...fields } });
  expect(result.status, JSON.stringify(result.body)).toBe(200);
  return result.body as { id: number; table_number: number };
}

describe("room plan API", () => {
  it("starts with a default room, saves its size and undoes it", async () => {
    expect((await call("room", "GET")).body).toEqual({ width: 20, length: 14, saved: false, features: [] });

    const saved = await call("room", "PUT", { body: { width: 24.5, length: 16 } });
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({ width: 24.5, length: 16, saved: true, change_id: expect.any(Number) });
    expect((await history())[0].summary).toBe("Set the room size to 24.5 × 16 m");

    // Saving the same size again records nothing.
    expect((await call("room", "PUT", { body: { width: 24.5, length: 16 } })).body.change_id).toBeNull();

    const resized = await call("room", "PUT", { body: { width: 30, length: 18 } });
    expect((await undo(resized.body.change_id)).status).toBe(200);
    expect((await call("room", "GET")).body).toMatchObject({ width: 24.5, length: 16 });
    expect((await undo(saved.body.change_id)).status).toBe(200);
    expect((await call("room", "GET")).body).toMatchObject({ width: 20, length: 14, saved: false });
  });

  it("refuses rooms that are too small, too big or not numbers", async () => {
    for (const body of [
      { width: 2, length: 10 },
      { width: 10, length: 201 },
      { width: "10", length: 10 },
      { width: 10 },
      { width: 10, length: 10, height: 3 },
    ]) {
      expect((await call("room", "PUT", { body })).status, JSON.stringify(body)).toBe(422);
    }
  });

  it("moves one table, turns and reshapes it, each as one change that can be undone", async () => {
    const table = await addTable({ name: "Familia" });
    const moved = await call("roomTables", "PUT", { body: { tables: [{ id: table.id, x: 4.5, y: 3 }] } });
    expect(moved.status).toBe(200);
    expect(moved.body.tables).toEqual([
      expect.objectContaining({ id: table.id, plan_x: 4.5, plan_y: 3, occupied: 0, available_seats: 10 }),
    ]);
    expect((await history())[0]).toMatchObject({
      summary: `Moved table ${table.table_number} (Familia) on the room plan`,
      entity: "tables",
      entity_id: table.id,
    });

    // The table's own fields come back with its position.
    expect((await call("table", "GET", { params: { id: String(table.id) } })).body).toMatchObject({
      plan_x: 4.5,
      plan_y: 3,
      plan_rotation: null,
      plan_shape: null,
    });

    await call("roomTables", "PUT", { body: { tables: [{ id: table.id, x: 4.5, y: 3, rotation: -45 }] } });
    expect((await history())[0].summary).toBe(`Turned table ${table.table_number} (Familia) on the room plan`);
    await call("roomTables", "PUT", { body: { tables: [{ id: table.id, x: 4.5, y: 3, shape: "long" }] } });
    expect((await history())[0].summary).toBe(`Changed the shape of table ${table.table_number} (Familia)`);
    expect((await call("table", "GET", { params: { id: String(table.id) } })).body).toMatchObject({
      plan_rotation: 315,
      plan_shape: "long",
    });

    // Editing the table keeps its place on the plan.
    await call("table", "PATCH", { params: { id: String(table.id) }, body: { name: "Familia Pop" } });
    expect((await call("table", "GET", { params: { id: String(table.id) } })).body).toMatchObject({
      name: "Familia Pop",
      plan_x: 4.5,
    });

    const entries = await history();
    const move = entries.find((entry) => entry.summary.startsWith("Moved table"));
    // Undo goes back one step at a time: the shape first.
    const shape = entries.find((entry) => entry.summary.startsWith("Changed the shape"));
    expect((await undo(entries[0].id)).status).toBe(200); // the name
    expect((await undo(shape!.id)).status).toBe(200);
    expect((await call("table", "GET", { params: { id: String(table.id) } })).body).toMatchObject({
      plan_shape: null,
      plan_rotation: 315,
    });
    expect(move).toBeDefined();
  });

  it("arranges many tables in one change, and undoes them together", async () => {
    const a = await addTable();
    const b = await addTable({ table_type: "guests", capacity: 8 });
    const c = await addTable({ table_type: "wedding_party" });
    const result = await call("roomTables", "PUT", {
      body: {
        tables: [
          { id: a.id, x: 3, y: 3 },
          { id: b.id, x: 7, y: 3 },
          { id: c.id, x: 10, y: 1.5, rotation: 0 },
        ],
      },
    });
    expect(result.status).toBe(200);
    expect(result.body.tables.map((row: { id: number }) => row.id)).toEqual([a.id, b.id, c.id]);
    const entry = (await history())[0];
    expect(entry.summary).toBe("Arranged 3 tables on the room plan");
    expect(result.body.change_id).toBe(entry.id);

    expect((await undo(entry.id)).status).toBe(200);
    const tables = (await call("tables", "GET")).body as Array<{ plan_x: number | null }>;
    expect(tables.every((table) => table.plan_x === null)).toBe(true);
  });

  it("places the tables that are left when others were deleted meanwhile", async () => {
    const kept = await addTable({ name: "Kept" });
    const gone = await addTable();
    expect((await call("table", "DELETE", { params: { id: String(gone.id) } })).status).toBe(200);

    // The deleted one comes first, as when it was the table being moved.
    const result = await call("roomTables", "PUT", {
      body: {
        tables: [
          { id: gone.id, x: 3, y: 3 },
          { id: kept.id, x: 7, y: 3 },
        ],
      },
    });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    expect(result.body.tables).toEqual([expect.objectContaining({ id: kept.id, plan_x: 7, plan_y: 3 })]);
    expect((await history())[0].summary).toBe(`Moved table ${kept.table_number} (Kept) on the room plan`);
    expect((await undo(result.body.change_id)).status).toBe(200);

    // None left: nothing to save, the room's size included.
    const none = await call("roomTables", "PUT", {
      body: { tables: [{ id: gone.id, x: 3, y: 3 }], room: { width: 25, length: 15 } },
    });
    expect(none.status).toBe(404);
    expect((await call("room", "GET")).body).toMatchObject({ saved: false });
  });

  it("saves the suggested room size with the first move, in the same change", async () => {
    const table = await addTable();
    const moved = await call("roomTables", "PUT", {
      body: { tables: [{ id: table.id, x: 4, y: 4 }], room: { width: 22, length: 15 } },
    });
    expect(moved.status).toBe(200);
    expect((await call("room", "GET")).body).toMatchObject({ width: 22, length: 15, saved: true });
    const entries = await history();
    expect(entries[0].id).toBe(moved.body.change_id);
    // One Undo takes back both.
    expect((await undo(moved.body.change_id)).status).toBe(200);
    expect((await call("room", "GET")).body).toMatchObject({ width: 20, length: 14, saved: false });
    expect((await call("table", "GET", { params: { id: String(table.id) } })).body.plan_x).toBeNull();
    // Extra fields in the room are refused, like everywhere else.
    expect(
      (
        await call("roomTables", "PUT", {
          body: { tables: [{ id: table.id, x: 4, y: 4 }], room: { width: 22, length: 15, saved: false } },
        })
      ).status,
    ).toBe(422);
  });

  it("answers with the history entry of the change, and none when nothing changed", async () => {
    const table = await addTable();
    const first = await call("roomTables", "PUT", { body: { tables: [{ id: table.id, x: 4, y: 4 }] } });
    expect(first.body.change_id).toBe((await history())[0].id);
    // Another change in between doesn't confuse it.
    await addTable({ name: "Altă masă" });
    expect(
      (await call("roomTables", "PUT", { body: { tables: [{ id: table.id, x: 4, y: 4 }] } })).body.change_id,
    ).toBeNull();
  });

  it("clears every table position as one change", async () => {
    const a = await addTable();
    await addTable();
    await call("roomTables", "PUT", { body: { tables: [{ id: a.id, x: 3, y: 3 }] } });
    const cleared = await call("roomTables", "DELETE");
    expect(cleared.body).toMatchObject({ ok: true, change_id: expect.any(Number) });
    expect((await history())[0].summary).toBe("Cleared the table positions on the room plan");
    expect(
      ((await call("tables", "GET")).body as Array<{ plan_x: number | null }>).every((table) => table.plan_x === null),
    ).toBe(true);
    // Nothing placed: nothing recorded.
    expect((await call("roomTables", "DELETE")).body.change_id).toBeNull();
  });

  it("checks table placements", async () => {
    const table = await addTable();
    const bad = [
      { tables: [] },
      { tables: [{ id: table.id, x: -1, y: 2 }] },
      { tables: [{ id: table.id, x: 2, y: 500 }] },
      { tables: [{ id: table.id, x: 2, y: 2, shape: "oval" }] },
      { tables: [{ id: table.id, x: 2, y: 2, rotation: 12.5 }] },
      {
        tables: [
          { id: table.id, x: 2, y: 2 },
          { id: table.id, x: 3, y: 3 },
        ],
      },
      { tables: [{ id: table.id, x: 2, y: 2, capacity: 12 }] },
    ];
    for (const body of bad) expect((await call("roomTables", "PUT", { body })).status, JSON.stringify(body)).toBe(422);
    expect((await call("roomTables", "PUT", { body: { tables: [{ id: table.id + 99, x: 2, y: 2 }] } })).status).toBe(
      404,
    );
    // None of the refused ones changed anything.
    expect((await call("table", "GET", { params: { id: String(table.id) } })).body.plan_x).toBeNull();
  });

  it("adds, moves, edits and deletes room items, with undo", async () => {
    const added = await call("features", "POST", { body: { kind: "dance_floor", x: 10, y: 7, width: 6, length: 5 } });
    expect(added.status).toBe(200);
    const feature = added.body.feature;
    expect(feature).toMatchObject({ kind: "dance_floor", label: null, x: 10, y: 7, width: 6, length: 5, rotation: 0 });
    expect((await history())[0].summary).toBe("Added room item dance_floor");
    expect((await call("room", "GET")).body.features).toEqual([feature]);

    const id = String(feature.id);
    await call("feature", "PATCH", { params: { id }, body: { x: 12, y: 8 } });
    expect((await history())[0].summary).toBe("Moved room item dance_floor");
    const edited = await call("feature", "PATCH", {
      params: { id },
      body: { label: "  Ring  ", rotation: 450, kind: "stage" },
    });
    expect(edited.body.feature).toMatchObject({ label: "Ring", rotation: 90, kind: "stage", x: 12 });
    expect((await history())[0].summary).toBe("Edited room item dance_floor");

    const removed = await call("feature", "DELETE", { params: { id } });
    expect((await history())[0].summary).toBe('Deleted room item stage "Ring"');
    expect((await call("room", "GET")).body.features).toEqual([]);
    expect((await undo(removed.body.change_id)).status).toBe(200);
    expect((await call("room", "GET")).body.features).toEqual([
      expect.objectContaining({ id: feature.id, label: "Ring" }),
    ]);

    // An empty label clears it.
    expect((await call("feature", "PATCH", { params: { id }, body: { label: "" } })).body.feature.label).toBeNull();
  });

  it("adds thin walls and the other room items", async () => {
    // A wall is thin (down to 0.1 m) and has no name of its own.
    const wall = await call("features", "POST", { body: { kind: "wall", x: 5, y: 5, width: 4, length: 0.1 } });
    expect(wall.status).toBe(200);
    expect(wall.body.feature).toMatchObject({ kind: "wall", label: null, width: 4, length: 0.1 });
    for (const kind of ["candy_bar", "salt_bar", "gentlemens_corner"]) {
      expect((await call("features", "POST", { body: { kind, x: 10, y: 10, width: 3, length: 1 } })).status, kind).toBe(
        200,
      );
    }
  });

  it("checks room items", async () => {
    const bad = [
      { kind: "pool", x: 1, y: 1, width: 2, length: 2 },
      { kind: "bar", x: 1, y: 1, width: 0.05, length: 2 },
      { kind: "bar", x: 1, y: 1, width: 2 },
      { kind: "bar", x: 1, y: 1, width: 2, length: 2, label: "x".repeat(61) },
      { kind: "bar", x: 1, y: 1, width: 2, length: 2, colour: "red" },
    ];
    for (const body of bad) expect((await call("features", "POST", { body })).status, JSON.stringify(body)).toBe(422);
    expect((await call("feature", "PATCH", { params: { id: "999" }, body: { x: 2 } })).status).toBe(404);
    expect((await call("feature", "DELETE", { params: { id: "999" } })).status).toBe(404);
  });
});

describe("room plan geometry", () => {
  const table = (id: number, capacity: number, fields: Partial<PlanTable> = {}): PlanTable => ({
    id,
    table_type: "guests",
    capacity,
    ...fields,
  });
  const room = { width: 20, length: 14 };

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
    const floor: PlanFeature = {
      id: 1,
      kind: "dance_floor",
      label: null,
      x: 15,
      y: 7,
      width: 4,
      length: 4,
      rotation: 0,
    };
    const door: PlanFeature = {
      id: 2,
      kind: "entrance",
      label: null,
      x: 2,
      y: 0.2,
      width: 2,
      length: 0.4,
      rotation: 0,
    };
    const c = table(3, 8);
    const positions = new Map([
      [1, { x: 5, y: 5 }],
      [2, { x: 6, y: 5 }],
      [3, { x: 15, y: 7 }],
      [4, { x: 2, y: 1.3 }],
    ]);
    const d = table(4, 4);
    expect([...findClashes([a, b, c, d], positions, room, [floor, door])].sort()).toEqual([1, 2, 3]);
    expect(findClashes([d], new Map([[4, { x: 0.2, y: 5 }]]), room, [])).toEqual(new Set([4]));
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
    expect(findClashes(tables, positions, room, [floor])).toEqual(new Set());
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
    const items: PlanFeature[] = [
      { id: 1, kind: "stage", label: null, x: 10, y: 1, width: 5, length: 3, rotation: 0 },
      { id: 2, kind: "bar", label: null, x: 19, y: 7, width: 4, length: 1, rotation: 0 },
      { id: 3, kind: "bar", label: null, x: 19, y: 7, width: 4, length: 1, rotation: 90 },
    ];
    expect(featuresOutside(items, room)).toEqual(new Set([1, 2]));
  });

  it("keeps saved tables where they are and finds spots for the rest", () => {
    const tables = [table(1, 10, { plan_x: 5, plan_y: 5 }), table(2, 10)];
    const layout = layoutTables(tables, room, []);
    expect(layout.get(1)).toEqual({ x: 5, y: 5, placed: true });
    expect(layout.get(2)?.placed).toBe(false);
    expect(findClashes(tables, layout, room, [])).toEqual(new Set());
  });

  it("suggests a bigger room for many tables until a size is saved", () => {
    const many = Array.from({ length: 40 }, (_, index) => table(index + 1, 10));
    const big = suggestedRoom(many);
    expect(big.width).toBeGreaterThan(20);
    expect(big.width / big.length).toBeCloseTo(20 / 14, 0);
    expect(findClashes(many, new Map(arrangeTables(many, big, []).map((spot) => [spot.id, spot])), big, [])).toEqual(
      new Set(),
    );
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

describe("room plan history in Romanian", () => {
  it("translates the summaries", () => {
    setCurrentLang("ro");
    try {
      expect(translateSummary("Moved table 3 (Familia) on the room plan")).toBe(
        "Masa 3 (Familia) a fost mutată pe planul sălii",
      );
      expect(translateSummary("Added room item dance_floor")).toBe("Ring de dans: adăugat pe planul sălii");
      expect(translateSummary('Deleted room item other "Fântână"')).toBe("Fântână: scos de pe planul sălii");
      expect(translateSummary("Added room item wall")).toBe("Perete: adăugat pe planul sălii");
      expect(translateSummary("Undid: Arranged 12 tables on the room plan")).toMatch(
        /Au fost aranjate 12 mese pe planul sălii$/,
      );
    } finally {
      setCurrentLang("en");
    }
  });
});
