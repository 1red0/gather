/** Two guests changing tables, with who comes with them. */
import { beforeEach, describe, expect, it } from "vitest";

import { signIn } from "../support/accounts";
import { at, call, ok } from "../support/api";
import { addGuest, getGuest, type Rec } from "../support/guests";

beforeEach(signIn);

const addTable = (capacity: number) => ok("tables", "POST", { body: { capacity } }) as Promise<Rec>;
const swap = (id: number, other: number) => call("swapSeats", "POST", at(id, { other_guest_id: other }));
const tableOf = async (id: number) => (await getGuest(id)).table_id;

describe("swapping seats", () => {
  it("moves both pairs between two full tables, and one undo puts them back", async () => {
    const [left, right] = [await addTable(2), await addTable(2)];
    const ana = await addGuest({
      name: "Ana Pop",
      table_id: left.id,
      plus_one: true,
      partner: { name: "Dan Pop", menu_type: "standard" },
    });
    const eva = await addGuest({
      name: "Eva Rusu",
      table_id: right.id,
      plus_one: true,
      partner: { name: "Ion Rusu", menu_type: "standard" },
    });
    const [dan, ion] = [ana.partner_id as number, eva.partner_id as number];

    expect((await swap(ana.id, ion)).status).toBe(200);
    expect(await Promise.all([ana.id, dan, eva.id, ion].map(tableOf))).toEqual([right.id, right.id, left.id, left.id]);

    const [entry] = (await call("history", "GET")).body as Rec[];
    expect(entry).toMatchObject({ action: "update", entity_id: ana.id });
    expect((await call("undo", "POST", at(entry!.id))).status).toBe(200);
    expect(await Promise.all([ana.id, dan, eva.id, ion].map(tableOf))).toEqual([left.id, left.id, right.id, right.id]);
  });

  it("gives a guest without a table the place of one who has it", async () => {
    const table = await addTable(2);
    const ana = await addGuest({ name: "Ana Pop", table_id: table.id });
    const eva = await addGuest({ name: "Eva Rusu" });
    await swap(eva.id, ana.id);
    expect(await Promise.all([ana.id, eva.id].map(tableOf))).toEqual([null, table.id]);
  });

  it("refuses more people than a table has chairs, the couple's godparents, and who isn't there", async () => {
    const [left, right] = [await addTable(2), await addTable(3)];
    const ana = await addGuest({ name: "Ana Pop", table_id: left.id });
    await addGuest({ name: "Dan Pop", table_id: left.id });
    const eva = await addGuest({ name: "Eva Rusu", table_id: right.id, children_menus: ["child"] });
    const refused = await swap(ana.id, eva.id);
    expect(refused).toMatchObject({ status: 409, body: { refusals: [{ code: "tableFull" }] } });
    expect(await tableOf(ana.id)).toBe(left.id);

    const nina = await addGuest({ name: "Nina Rusu", guest_type: "godparent" });
    expect(await swap(ana.id, nina.id)).toMatchObject({
      status: 422,
      body: { refusals: [{ code: "weddingPartyOnly" }] },
    });
    expect((await swap(ana.id, 999_999)).status).toBe(404);
  });
});
