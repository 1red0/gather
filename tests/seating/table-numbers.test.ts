/**
 * Tables have a number of their own: the wedding party table is always 1,
 * the others are chosen by the couple (or get the lowest free one) and are
 * never shared by two tables.
 */

import { beforeEach, describe, expect, it } from "vitest";

import { call } from "../support/api";
import { signIn } from "../support/accounts";
import { withOldDatabase } from "../support/databases";

beforeEach(signIn);
const add = async (body: Record<string, unknown>) =>
  (await call("tables", "POST", { body })).body as { id: number; table_number: number };
const edit = (id: number, body: Record<string, unknown>) =>
  call("table", "PATCH", { params: { id: String(id) }, body });
const numbers = async () =>
  ((await call("tables", "GET")).body as Array<{ table_number: number }>).map((table) => table.table_number);

describe("table numbers", () => {
  it("give the wedding party table 1 and the others the lowest free number, whenever they are added", async () => {
    const first = await add({ name: "Prieteni" });
    expect(first.table_number).toBe(2);
    expect((await add({ table_type: "parents" })).table_number).toBe(3);
    expect((await add({ table_type: "wedding_party" })).table_number).toBe(1);
    expect((await add({})).table_number).toBe(4);
    await call("table", "DELETE", { params: { id: String(first.id) } });
    expect((await add({})).table_number).toBe(2);
    // Wedding party first, parents second, then guest tables by number.
    expect(await numbers()).toEqual([1, 3, 2, 4]);
  });

  it("can be chosen and changed, never twice the same, and 1 stays the wedding party table's", async () => {
    const roses = await add({ name: "Trandafiri", table_number: 7 });
    expect(roses.table_number).toBe(7);
    expect((await call("tables", "POST", { body: { table_number: 7 } })).status).toBe(409);
    expect((await call("tables", "POST", { body: { table_number: 1 } })).status).toBe(409);
    expect((await call("tables", "POST", { body: { table_number: 0 } })).status).toBe(422);
    expect((await call("tables", "POST", { body: { table_type: "wedding_party", table_number: 5 } })).status).toBe(422);

    const other = await add({});
    expect((await edit(other.id, { table_number: 7 })).status).toBe(409);
    expect((await edit(other.id, { table_number: 12 })).body).toMatchObject({ table_number: 12 });
    // Renaming keeps the number; guest tables are listed by number.
    expect((await edit(other.id, { name: "Colegi" })).body).toMatchObject({ table_number: 12 });
    expect((await edit(roses.id, { table_number: 20 })).body).toMatchObject({ table_number: 20 });
    expect(await numbers()).toEqual([12, 20]);

    // Becoming the wedding party table makes it table 1; leaving it frees 1 again.
    expect((await edit(other.id, { table_type: "wedding_party" })).body).toMatchObject({ table_number: 1 });
    expect((await edit(other.id, { table_type: "guests" })).body).toMatchObject({ table_number: 2 });
  });

  it("name the table in the seating CSV and in the history", async () => {
    await add({ table_type: "wedding_party" });
    const table = await add({ name: "Trandafiri", table_number: 9 });
    const guest = (
      await call("guests", "POST", {
        body: { name: "Ana", guest_type: "friend", guest_side: "bride", menu_type: "standard", rsvp_status: "yes" },
      })
    ).body as { id: number };
    await call("guest", "PATCH", { params: { id: String(guest.id) }, body: { table_id: table.id } });
    expect((await call("exportSeating", "GET")).body as string).toContain("\r\n9,Trandafiri,guests,Ana,");
    const history = (await call("history", "GET")).body as Array<{ summary: string }>;
    expect(history.map((entry) => entry.summary)).toEqual(
      expect.arrayContaining(["Seated Ana at table 9", "Added table 9 (Trandafiri)"]),
    );
  });
});

describe("table number migration", () => {
  it("numbers existing tables: the wedding party table 1, then the parents' table, then guest tables as added", async () => {
    await withOldDatabase("2026_12_19_0003_room_plan", async ({ db, migrateTo, undoLast }) => {
      await db
        .insertInto("tables")
        .values([
          { table_type: "guests", capacity: 10 },
          { table_type: "guests", capacity: 8 },
          { table_type: "parents", capacity: 4 },
          { table_type: "wedding_party", capacity: 4 },
        ])
        .execute();
      await migrateTo("2026_12_19_0004_table_numbers");
      expect(await db.selectFrom("tables").select(["id", "table_number"]).orderBy("id").execute()).toEqual([
        { id: 1, table_number: 3 },
        { id: 2, table_number: 4 },
        { id: 3, table_number: 2 },
        { id: 4, table_number: 1 },
      ]);
      await undoLast();
    });
  });
});
