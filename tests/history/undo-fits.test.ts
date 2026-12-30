/** Undoing a change whose rows didn't change since, while the rest of the plan did. */
import { beforeEach, describe, expect, it } from "vitest";

import { itemAt } from "@/shared/item-at";

import { signIn } from "../support/accounts";
import { at, call, ok, refusedWith } from "../support/api";
import { addGuest, allGuests, getGuest, patchGuest } from "../support/guests";
import { history, lastChange, undo } from "../support/history";

beforeEach(signIn);

const addTable = async (fields: Record<string, unknown> = {}) =>
  (await ok("tables", "POST", { body: { table_type: "guests", ...fields } })) as { id: number; table_number: number };
const pair = (id: number, partner: number) => ok("guestPartner", "PATCH", at(id, { partner_guest_id: partner }));
const separate = (id: number) => ok("guestPartner", "DELETE", at(id));

describe("undoing a separation", () => {
  it("puts the pair back while both are still free", async () => {
    const [dan, ioana] = [await addGuest({ name: "Dan" }), await addGuest({ name: "Ioana" })];
    await pair(dan.id, ioana.id);
    await separate(dan.id);
    expect((await undo((await lastChange()).id)).status).toBe(200);
    expect((await getGuest(dan.id)).partner_id).toBe(ioana.id);
  });

  it.each([
    ["brings", (mihai: number, ioana: number) => pair(mihai, ioana)],
    ["is brought by", (mihai: number, ioana: number) => pair(ioana, mihai)],
  ])("refuses once the plus-one %s someone else", async (_how, pairAgain) => {
    const [dan, ioana, mihai] = [
      await addGuest({ name: "Dan" }),
      await addGuest({ name: "Ioana" }),
      await addGuest({ name: "Mihai" }),
    ];
    await pair(dan.id, ioana.id);
    await separate(dan.id);
    const separation = await lastChange();
    await pairAgain(mihai.id, ioana.id);

    const refused = await undo(separation.id);
    expect(refused.status).toBe(409);
    expect((await getGuest(dan.id)).partner_id).toBeNull();
    const holders = (await allGuests()).filter((guest) => guest.partner_id !== null);
    expect(holders).toHaveLength(1);
  });

  it("says who the plus-one comes with now", async () => {
    const [dan, ioana, mihai] = [
      await addGuest({ name: "Dan" }),
      await addGuest({ name: "Ioana" }),
      await addGuest({ name: "Mihai" }),
    ];
    await pair(dan.id, ioana.id);
    await separate(dan.id);
    const separation = await lastChange();
    await pair(mihai.id, ioana.id);
    expect((await undo(separation.id)).body).toEqual(refusedWith("pairedSince", { name: "Ioana", partner: "Mihai" }));
  });

  it("refuses when the two were paired again the other way round", async () => {
    const [dan, ioana] = [await addGuest({ name: "Dan" }), await addGuest({ name: "Ioana" })];
    await pair(dan.id, ioana.id);
    await separate(dan.id);
    const separation = await lastChange();
    await pair(ioana.id, dan.id);
    expect((await undo(separation.id)).status).toBe(409);
    expect((await getGuest(dan.id)).partner_id).toBeNull();
  });

  it("refuses once the plus-one sits at another table", async () => {
    const [dan, ioana] = [await addGuest({ name: "Dan" }), await addGuest({ name: "Ioana" })];
    await pair(dan.id, ioana.id);
    await separate(dan.id);
    const separation = await lastChange();
    const table = await addTable();
    await patchGuest(ioana.id, { table_id: table.id });
    expect((await undo(separation.id)).body).toEqual(refusedWith("namedChangedSince", { name: "Ioana" }));
  });
});

describe("undoing a change of a table", () => {
  it("never gives two tables the same number", async () => {
    const table = await addTable({ table_number: 14 });
    await call("table", "PATCH", at(table.id, { table_number: 20 }));
    const renumbering = await lastChange();
    const other = await addTable({ table_number: 14 });
    expect((await undo(renumbering.id)).body).toEqual(refusedWith("numberTakenSince", { number: 14 }));

    await call("table", "PATCH", at(other.id, { table_number: 21 }));
    expect((await undo(renumbering.id)).status).toBe(200);
    expect((await call("table", "GET", at(table.id))).body.table_number).toBe(14);
  });

  it("never brings back a second table for the parents, and says so", async () => {
    const parents = await addTable({ table_type: "parents" });
    await call("table", "DELETE", at(parents.id));
    const deletion = await lastChange();
    await addTable({ table_type: "parents" });
    expect((await undo(deletion.id)).body).toEqual(refusedWith("parentsTableSince"));
  });

  it("names the deleted table a guest would go back to", async () => {
    const [first, second] = [await addTable(), await addTable()];
    const dan = await addGuest({ name: "Dan", table_id: first.id });
    await patchGuest(dan.id, { table_id: second.id });
    const move = await lastChange();
    await call("table", "DELETE", at(first.id));
    const refused = await undo(move.id);
    expect(refused.body).toEqual(refusedWith("tableDeletedSince", { number: first.table_number }));
    expect((await getGuest(dan.id)).table_id).toBe(second.id);
  });

  it("names the guest who was moved since, and the change to take back first", async () => {
    const [first, second] = [await addTable(), await addTable()];
    const dan = await addGuest({ name: "Dan", table_id: first.id });
    await addGuest({ name: "Ioana", table_id: first.id });
    await call("table", "DELETE", at(first.id));
    const deletion = await lastChange();
    await patchGuest(dan.id, { table_id: second.id });
    const move = await lastChange();

    const values = { name: "Dan", change: move.id };
    expect((await undo(deletion.id)).body).toEqual(refusedWith("namedChangedSince", values));
    expect((await undo(move.id)).status).toBe(200);
    expect((await undo(deletion.id)).status).toBe(200);
    expect((await getGuest(dan.id)).table_id).toBe(first.id);
  });
});

describe("undoing the deletion of a venue", () => {
  const addVenue = async (name: string, venue_type = "restaurant") =>
    (await ok("venues", "POST", { body: { name, venue_type } })).id as number;
  const pick = (fields: Record<string, unknown>) => ok("event", "PUT", { body: fields });
  const event = () => ok("event", "GET");

  it("puts it back on the event, and leaves the details changed since", async () => {
    const venue = await addVenue("Salonul");
    await pick({ event_date: "2027-06-05", venue_id: venue });
    await call("venue", "DELETE", at(venue));
    const deletion = await lastChange();
    expect(await event()).toMatchObject({ venue_id: null, location_name: null });

    await pick({ event_date: "2027-06-12" });
    expect((await undo(deletion.id)).status).toBe(200);
    expect(await event()).toMatchObject({ venue_id: venue, location_name: "Salonul", event_date: "2027-06-12" });

    // Taking that back again deletes it once more.
    expect((await undo((await lastChange()).id)).status).toBe(200);
    expect(await event()).toMatchObject({ venue_id: null, event_date: "2027-06-12" });
  });

  it("leaves the one picked since", async () => {
    const [first, second] = [await addVenue("Salonul"), await addVenue("Conacul")];
    await pick({ event_date: "2027-06-05", venue_id: first });
    await call("venue", "DELETE", at(first));
    const deletion = await lastChange();
    await pick({ event_date: "2027-06-05", venue_id: second });
    expect((await undo(deletion.id)).status).toBe(200);
    expect(await event()).toMatchObject({ venue_id: second });
    expect((await call("venue", "GET", at(first))).status).toBe(200);
  });

  it("names the deleted venue an older change would bring back", async () => {
    const [first, second] = [await addVenue("Salonul"), await addVenue("Conacul")];
    await pick({ event_date: "2027-06-05", venue_id: first });
    await pick({ event_date: "2027-06-05", venue_id: second });
    const change = itemAt(await history(), 0);
    await call("venue", "DELETE", at(first));
    expect((await undo(change.id)).body).toEqual(refusedWith("venueDeletedSince", { name: "Salonul" }));
  });
});
