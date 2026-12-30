/** Tables with as many people as chairs: what is refused there, and what an answer may still do. */
import { beforeEach, describe, expect, it } from "vitest";

import { crowdedTables } from "@/features/dashboard/model/crowded-tables";
import type { Guest, SeatingTable } from "@/shared/domain/records";

import { signIn } from "../support/accounts";
import { at, call, ok } from "../support/api";
import {
  addGuest,
  allGuests,
  answerLink,
  getGuest,
  linkFor,
  patchGuest,
  type Rec,
  weddingPartyTable,
} from "../support/guests";

beforeEach(signIn);

const addTable = (capacity: number) => ok("tables", "POST", { body: { capacity } }) as Promise<Rec>;
const tableNow = async (id: number) => (await call("table", "GET", at(id))).body as Rec;
const answer = (id: number, status: string) => call("guestRsvp", "PATCH", at(id, { status }));
const isFull = (result: { status: number; body: unknown }) => {
  expect(result.status).toBe(409);
  expect(result.body).toMatchObject({ refusals: [{ code: "tableFull" }] });
};

describe("a full table", () => {
  it("refuses one more guest, with their name still where it was", async () => {
    const table = await addTable(2);
    await addGuest({ name: "Ana Pop", table_id: table.id });
    await addGuest({ name: "Dan Pop", table_id: table.id });
    const eva = await addGuest({ name: "Eva Pop" });
    const refused = await patchGuest(eva.id, { table_id: table.id });
    isFull(refused);
    expect(refused.body).toMatchObject({
      detail: `Table ${String(table.table_number)} has no room: it would be 3 people on 2 chairs`,
    });
    expect(await getGuest(eva.id)).toMatchObject({ table_id: null });
    isFull(
      await call("guests", "POST", {
        body: { name: "Ion Pop", guest_type: "friend", guest_side: "bride", menu_type: "standard", table_id: table.id },
      }),
    );
  });

  it("refuses more children and a plus-one, but takes any other change", async () => {
    const table = await addTable(2);
    const ana = await addGuest({ name: "Ana Pop", table_id: table.id });
    await addGuest({ name: "Dan Pop", table_id: table.id });
    const eva = await addGuest({ name: "Eva Pop" });
    isFull(await patchGuest(ana.id, { children_menus: ["child"] }));
    isFull(await call("guestPartner", "PATCH", at(ana.id, { partner_guest_id: eva.id })));
    expect((await patchGuest(ana.id, { notes: "Stă la geam" })).status).toBe(200);
  });

  it("gives the last chair to one of two who are seated at the same moment", async () => {
    const table = await addTable(2);
    await addGuest({ name: "Ana Pop", table_id: table.id });
    const [dan, eva] = [await addGuest({ name: "Dan Pop" }), await addGuest({ name: "Eva Pop" })];
    const results = await Promise.all([dan, eva].map(({ id }) => patchGuest(id, { table_id: table.id })));
    expect(results.map(({ status }) => status).sort()).toEqual([200, 409]);
    expect(await tableNow(table.id)).toMatchObject({ occupied: 2 });
  });

  it("has a chair again once somebody there says no", async () => {
    const table = await addTable(2);
    const ana = await addGuest({ name: "Ana Pop", table_id: table.id });
    await addGuest({ name: "Dan Pop", table_id: table.id });
    await answer(ana.id, "no");
    expect(await tableNow(table.id)).toMatchObject({ occupied: 1, available_seats: 1 });
    expect((await call("availableTables", "GET")).body).toMatchObject([{ id: table.id }]);
    const eva = await addGuest({ name: "Eva Pop" });
    expect((await patchGuest(eva.id, { table_id: table.id })).status).toBe(200);
  });

  it("refuses an undo that would bring back somebody whose chair was taken", async () => {
    const table = await addTable(2);
    const ana = await addGuest({ name: "Ana Pop", table_id: table.id });
    await addGuest({ name: "Dan Pop", table_id: table.id });
    await patchGuest(ana.id, { table_id: null });
    const [moved] = (await call("history", "GET")).body as Rec[];
    const eva = await addGuest({ name: "Eva Pop" });
    await patchGuest(eva.id, { table_id: table.id });
    isFull(await call("undo", "POST", at(moved!.id)));
  });
});

describe("a table with too many people", () => {
  async function crowded() {
    const table = await addTable(2);
    const ana = await addGuest({ name: "Ana Pop", table_id: table.id });
    await addGuest({ name: "Dan Pop", table_id: table.id });
    const token = await linkFor(ana.id);
    const answered = await answerLink(token, {
      status: "yes",
      plus_one: { name: "Sever Pop", menu_type: "standard" },
    });
    expect(answered.status, JSON.stringify(answered.body)).toBe(200);
    return table;
  }

  it("comes from an answer, which is always taken, and the couple is told whose", async () => {
    const table = await crowded();
    const now = (await tableNow(table.id)) as unknown as SeatingTable;
    expect(now).toMatchObject({ occupied: 3 });
    const told = crowdedTables([now], (await allGuests()) as unknown as Guest[]);
    expect(told).toMatchObject([{ extra: 1, lastAnswer: expect.stringMatching(/Ana Pop|Sever Pop/) }]);
  });

  it("can still be renamed, but not have fewer seats", async () => {
    const { id, table_number } = await crowded();
    const patch = (body: object) => call("table", "PATCH", at(id, body));
    expect((await patch({ name: "Familia" })).status).toBe(200);
    expect((await patch({ capacity: 3 })).status).toBe(200);
    const refused = await patch({ capacity: 2 });
    expect(refused.status).toBe(409);
    expect(refused.body).toMatchObject({
      detail: `3 people sit at table ${String(table_number)}, children included, so it can't have fewer seats`,
    });
  });
});

it("gives the wedding table a chair for each new godparent", async () => {
  const table = await weddingPartyTable();
  for (const name of ["Ana", "Dan", "Eva"])
    await addGuest({
      name: `${name} Pop`,
      guest_type: "godparent",
      plus_one: true,
      partner: { name: `${name} Doi`, menu_type: "standard" },
    });
  expect(await tableNow(table)).toMatchObject({ capacity: 6, occupied: 6 });
});
