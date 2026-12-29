/** The couple and godparents when there is no wedding party table. */
import { beforeEach, describe, expect, it } from "vitest";
import { call } from "../support/api";
import { signIn } from "../support/accounts";
import { add, get, pair, edit, expectRefused } from "./pairs";
import { itemAt } from "@/shared/item-at";

beforeEach(signIn);

describe("a wedding without a wedding party table", () => {
  const tables = async () => (await call("tables", "GET")).body as Array<Record<string, unknown> & { id: number }>;
  const removeTable = async () =>
    expect((await call("table", "DELETE", { params: { id: String(itemAt(await tables(), 0).id) } })).status).toBe(200);
  const addCouple = () =>
    add("Maria Pop", {
      guest_type: "bride",
      guest_side: "none",
      plus_one: true,
      partner: { name: "Ion Pop", menu_type: "standard" },
    });
  /** Takes back the latest changes, one by one. */
  async function undo(count: number) {
    const entries = (await call("history", "GET")).body as Array<{ id: number }>;
    for (const { id } of entries.slice(0, count)) {
      const result = await call("undo", "POST", { params: { id: String(id) } });
      expect(result.status, JSON.stringify(result.body)).toBe(200);
    }
  }

  it("gets one when the couple is added, and they sit there", async () => {
    const bride = await addCouple();
    const all = await tables();
    const table = itemAt(all, 0);
    expect(all).toHaveLength(1);
    expect(table).toMatchObject({ table_type: "wedding_party", table_number: 1, capacity: 4, occupied: 2 });
    expect([bride.table_id, (await get(bride.partner_id!)).table_id]).toEqual([table.id, table.id]);
    expect((await call("history", "GET")).body).toMatchObject([
      { summary: "Added guest Maria Pop with plus-one Ion Pop" },
      { summary: "Added table 1" },
    ]);
    await undo(2);
    expect(await tables()).toEqual([]);
  });

  it("gets none for other guests, nor when the couple can't be added", async () => {
    await add("Ana Pop");
    await expectRefused(
      await call("guests", "POST", {
        body: { name: "Maria Pop", guest_type: "bride", guest_side: "none", menu_type: "standard" },
      }),
      422,
      "created as a pair",
    );
    expect(await tables()).toEqual([]);
  });

  it("gets one with room for everyone who sits there, when godparents are added after it was deleted", async () => {
    await addCouple();
    await add("Nașa Pop", {
      guest_type: "godparent",
      plus_one: true,
      partner: { name: "Nașul Pop", menu_type: "standard" },
    });
    await removeTable();
    await add("Nașa Rusu", {
      guest_type: "godparent",
      plus_one: true,
      partner: { name: "Nașul Rusu", menu_type: "standard" },
    });
    expect(await tables()).toMatchObject([{ table_type: "wedding_party", capacity: 6, occupied: 6 }]);
  });

  it("gets one when the couple is edited, as the form sends it: with no table", async () => {
    const bride = await addCouple();
    await removeTable();
    const edited = await edit(bride.id, { name: "Maria Rusu", table_id: null });
    expect(edited.status, JSON.stringify(edited.body)).toBe(200);
    const table = itemAt(await tables(), 0);
    expect(table).toMatchObject({ table_type: "wedding_party", occupied: 2 });
    expect(edited.body).toMatchObject({ name: "Maria Rusu", table_id: table.id });
    // Both changes can be taken back, the latest first.
    await undo(2);
    expect(await get(bride.id)).toMatchObject({ name: "Maria Pop", table_id: null });
    expect(await tables()).toEqual([]);
  });

  it("gets one when a guest becomes a godparent, by an edit or by pairing, or a godparent is confirmed", async () => {
    const ana = await add("Ana Pop");
    expect((await edit(ana.id, { guest_type: "godparent", table_id: null })).body).toMatchObject({
      table_id: itemAt(await tables(), 0).id,
    });

    await removeTable();
    const dan = await add("Dan Pop");
    expect((await pair(dan.id, { partner_guest_id: ana.id })).body).toMatchObject({
      guest_type: "godparent",
      table_id: itemAt(await tables(), 0).id,
    });
    await undo(2);
    expect(await get(dan.id)).toMatchObject({ guest_type: "friend", table_id: null });
    expect(await get(ana.id)).toMatchObject({ table_id: null });

    expect(
      (await call("guestRsvp", "PATCH", { params: { id: String(ana.id) }, body: { status: "yes" } })).body,
    ).toMatchObject({ table_id: itemAt(await tables(), 0).id });
  });
});
