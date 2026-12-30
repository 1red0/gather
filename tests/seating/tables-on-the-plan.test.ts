/** Where the tables stand on the room plan: moved one by one or together, with undo. */
import { beforeEach, describe, expect, it } from "vitest";
import { call } from "../support/api";
import { signIn } from "../support/accounts";
import { history, undo } from "../support/history";
import { itemAt } from "@/shared/item-at";

beforeEach(signIn);

async function addTable(fields: Record<string, unknown> = {}) {
  const result = await call("tables", "POST", { body: { table_type: "guests", capacity: 10, ...fields } });
  expect(result.status, JSON.stringify(result.body)).toBe(200);
  return result.body as { id: number; table_number: number };
}

describe("tables on the room plan", () => {
  it("names the one table that was moved when the others only get the place they were shown at", async () => {
    const [first, second] = [await addTable(), await addTable()];
    await call("roomTables", "PUT", {
      body: { tables: [{ id: second.id, x: 4, y: 3 }], unplaced: [{ id: first.id, x: 8, y: 3 }] },
    });
    expect(itemAt(await history(), 0).summary).toBe(`Moved table ${second.table_number} on the room plan`);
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
    expect(itemAt(await history(), 0).summary).toBe(`Turned table ${table.table_number} (Familia) on the room plan`);
    await call("roomTables", "PUT", { body: { tables: [{ id: table.id, x: 4.5, y: 3, shape: "long" }] } });
    expect(itemAt(await history(), 0).summary).toBe(`Changed the shape of table ${table.table_number} (Familia)`);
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
    expect((await undo(itemAt(entries, 0).id)).status).toBe(200); // the name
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
    const entry = itemAt(await history(), 0);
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
    expect(itemAt(await history(), 0).summary).toBe(`Moved table ${kept.table_number} (Kept) on the room plan`);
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
    expect(itemAt(entries, 0).id).toBe(moved.body.change_id);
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

  it("keeps the plan someone else made when an older screen moves one table", async () => {
    const [a, b, c] = [await addTable(), await addTable(), await addTable()];
    await call("room", "PUT", { body: { width: 30, length: 20 } });
    await call("roomTables", "PUT", { body: { tables: [{ id: a.id, x: 25, y: 15 }] } });

    // The older screen knows no room and no placed table: it sends the size it suggests and where it shows the rest.
    const moved = await call("roomTables", "PUT", {
      body: {
        tables: [{ id: b.id, x: 6, y: 6 }],
        unplaced: [
          { id: a.id, x: 3, y: 3 },
          { id: c.id, x: 9, y: 3 },
        ],
        room: { width: 20, length: 14 },
      },
    });
    expect(moved.status, JSON.stringify(moved.body)).toBe(200);
    expect((await call("room", "GET")).body).toMatchObject({ width: 30, length: 20 });
    expect(moved.body).toMatchObject({
      room: { width: 30, length: 20 },
      tables: [
        { id: a.id, plan_x: 25, plan_y: 15 },
        { id: b.id, plan_x: 6, plan_y: 6 },
        { id: c.id, plan_x: null },
      ],
    });
    expect(itemAt(await history(), 0).summary).toBe(`Moved table ${b.table_number} on the room plan`);
  });

  it("places the tables nobody placed yet with the one that is moved", async () => {
    const [a, b, c] = [await addTable(), await addTable(), await addTable()];
    await call("roomTables", "PUT", { body: { tables: [{ id: a.id, x: 8, y: 8 }] } });
    const moved = await call("roomTables", "PUT", {
      body: {
        tables: [{ id: b.id, x: 6, y: 6 }],
        unplaced: [
          { id: a.id, x: 3, y: 3 },
          { id: c.id, x: 9, y: 3 },
        ],
      },
    });
    expect(moved.body.tables).toMatchObject([
      { id: a.id, plan_x: 8 },
      { id: b.id, plan_x: 6 },
      { id: c.id, plan_x: 9 },
    ]);
  });

  it("answers with the history entry of the change, and none when nothing changed", async () => {
    const table = await addTable();
    const first = await call("roomTables", "PUT", { body: { tables: [{ id: table.id, x: 4, y: 4 }] } });
    expect(first.body.change_id).toBe(itemAt(await history(), 0).id);
    // Another change in between doesn't confuse it.
    await addTable({ name: "Altă masă" });
    expect(
      (await call("roomTables", "PUT", { body: { tables: [{ id: table.id, x: 4, y: 4 }] } })).body.change_id,
    ).toBeNull();
  });

  it("locks a table where it is shown, and unlocks it", async () => {
    const table = await addTable();
    const body = { id: table.id, x: 4, y: 3 };
    const isLocked = async () =>
      ((await call("table", "GET", { params: { id: String(table.id) } })).body as { plan_locked: boolean }).plan_locked;
    expect(await isLocked()).toBe(false);
    const locked = await call("roomTables", "PUT", { body: { tables: [{ ...body, locked: true }] } });
    expect(locked.body.tables).toEqual([expect.objectContaining({ plan_locked: true, plan_x: 4 })]);
    expect(itemAt(await history(), 0).summary).toBe(`Locked table ${table.table_number} on the room plan`);
    // Moving it doesn't unlock it.
    await call("roomTables", "PUT", { body: { tables: [{ ...body, x: 5 }] } });
    expect(await isLocked()).toBe(true);
    await call("roomTables", "PUT", { body: { tables: [{ ...body, locked: false }] } });
    expect(await isLocked()).toBe(false);
    expect((await undo(itemAt(await history(), 0).id)).status).toBe(200);
    expect(await isLocked()).toBe(true);
  });

  it("takes tables without a place off the plan in the same change", async () => {
    const [kept, gone, loose] = [await addTable(), await addTable(), await addTable()];
    const place = (id: number, x: number) => ({ id, x, y: 3 });
    await call("roomTables", "PUT", { body: { tables: [place(kept.id, 3), place(gone.id, 8)] } });
    const saved = await call("roomTables", "PUT", {
      body: { tables: [place(kept.id, 6)], off: [gone.id, loose.id] },
    });
    expect(saved.body.tables).toEqual([
      expect.objectContaining({ id: kept.id, plan_x: 6 }),
      expect.objectContaining({ id: gone.id, plan_x: null, plan_y: null }),
      expect.objectContaining({ id: loose.id, plan_x: null }),
    ]);
    expect((await undo(itemAt(await history(), 0).id)).status).toBe(200);
    expect((await call("table", "GET", { params: { id: String(gone.id) } })).body).toMatchObject({ plan_x: 8 });
  });

  it("clears every table position as one change", async () => {
    const a = await addTable();
    await addTable();
    await call("roomTables", "PUT", { body: { tables: [{ id: a.id, x: 3, y: 3 }] } });
    const cleared = await call("roomTables", "DELETE");
    expect(cleared.body).toMatchObject({ ok: true, change_id: expect.any(Number) });
    expect(itemAt(await history(), 0).summary).toBe("Cleared the table positions on the room plan");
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
});
