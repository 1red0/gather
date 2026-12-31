/** Children take seats, but aren't guests on the list. */
import { beforeEach, describe, expect, it } from "vitest";
import { call } from "../support/api";
import { signIn } from "../support/accounts";
import { type Rec, addGuest, getGuest, patchGuest, linkFor, openLink, answerLink } from "../support/guests";
import { lastChange } from "../support/history";

beforeEach(signIn);

describe("children", () => {
  it("can be counted by the couple on any guest, from 0 to 10", async () => {
    const ana = await addGuest({ name: "Ana Pop", children_count: 2 });
    expect(ana).toMatchObject({ children_count: 2, added_by_rsvp: false });
    expect(ana).not.toHaveProperty("children_allowed");
    expect(ana).not.toHaveProperty("plus_one_allowed");

    const dan = await addGuest({ name: "Dan Ion" });
    expect(dan).toMatchObject({ children_count: 0 });
    expect((await patchGuest(dan.id, { children_count: -1 })).status).toBe(422);
    expect((await patchGuest(dan.id, { children_count: 11 })).status).toBe(422);
    expect((await patchGuest(dan.id, { children_count: 3 })).body).toMatchObject({ children_count: 3 });
    // The old switches are gone from the API.
    expect((await patchGuest(dan.id, { children_allowed: true })).status).toBe(422);
    expect((await patchGuest(dan.id, { plus_one_allowed: true })).status).toBe(422);

    // Other edits keep the count.
    expect((await patchGuest(ana.id, { name: "Ana Popescu" })).body).toMatchObject({ children_count: 2 });
  });

  const tooMany = (total: number) => ({
    status: 422,
    body: {
      detail: `That makes ${total} children, and a guest and their plus-one can bring at most 10 together. Lower the number of children first.`,
    },
  });
  const pair = (id: number, partnerId: number) =>
    call("guestPartner", "PATCH", { params: { id: String(id) }, body: { partner_guest_id: partnerId } });

  it("are at most 10 for a couple together, whichever of the two they are entered on", async () => {
    const dan = await addGuest({
      name: "Dan Ion",
      children_count: 6,
      plus_one: true,
      partner: { name: "Ioana Ion", menu_type: "standard" },
    });
    const ioanaId = dan.partner_id as number;

    expect(await patchGuest(ioanaId, { children_count: 5 })).toMatchObject(tooMany(11));
    expect((await patchGuest(ioanaId, { children_count: 4 })).status).toBe(200);
    expect(await patchGuest(dan.id, { children_menus: Array(7).fill("child") })).toMatchObject(tooMany(11));
    // Saving the same count again, with another change, is fine.
    expect((await patchGuest(dan.id, { name: "Dan Ionescu", children_count: 6 })).status).toBe(200);
  });

  it("keep two guests with 10 each from being linked until there are 10 in all", async () => {
    const ana = await addGuest({ name: "Ana Pop", children_count: 10 });
    const radu = await addGuest({ name: "Radu Mic", children_count: 10 });
    expect(await pair(ana.id, radu.id)).toMatchObject(tooMany(20));
    // Nothing changed: no child is dropped to make them fit.
    expect(await getGuest(ana.id)).toMatchObject({ partner_id: null, children_count: 10 });
    expect(await getGuest(radu.id)).toMatchObject({ partner_id: null, children_count: 10 });

    await patchGuest(radu.id, { children_count: 0 });
    expect((await pair(ana.id, radu.id)).body).toMatchObject({ partner_id: radu.id, children_count: 10 });
  });

  it("are not added up past 10 when two who answered apart come together again", async () => {
    const dan = await addGuest({
      name: "Dan Ion",
      plus_one: true,
      partner: { name: "Ioana Ion", menu_type: "standard" },
    });
    const ioanaId = dan.partner_id as number;
    const token = await linkFor(dan.id);
    await answerLink(token, { status: "yes", coming: [dan.id], children: 10 });
    await patchGuest(ioanaId, { children_count: 10 });
    expect(await answerLink(token, { status: "yes", coming: [dan.id, ioanaId] })).toMatchObject(tooMany(20));
    expect(await getGuest(dan.id)).toMatchObject({ partner_id: null, children_count: 10 });
    expect((await answerLink(token, { status: "yes", coming: [dan.id, ioanaId], children: 3 })).body).toMatchObject({
      children_count: 3,
    });
  });

  it("of a couple with more than 10 from before the limit was shared can still be lowered", async () => {
    const { getDb } = await import("@/server/db");
    const { acrossEvents } = await import("@/server/db/event-scope");
    const dan = await addGuest({
      name: "Dan Ion",
      children_count: 8,
      plus_one: true,
      partner: { name: "Ioana Ion", menu_type: "standard" },
    });
    const ioanaId = dan.partner_id as number;
    await acrossEvents(await getDb())
      .updateTable("guests")
      .set({ children_count: 8 })
      .where("id", "=", ioanaId)
      .execute();
    expect((await patchGuest(dan.id, { name: "Dan Ionescu", children_count: 8 })).status).toBe(200);
    expect((await patchGuest(dan.id, { children_count: 7 })).status).toBe(200);
    expect((await patchGuest(dan.id, { children_count: 8 })).status).toBe(422);
  });

  it("take seats at their guest's table", async () => {
    const table = (await call("tables", "POST", { body: { table_type: "guests", capacity: 8 } })).body as Rec;
    await addGuest({ name: "Ana Pop", table_id: table.id, children_count: 3 });
    await addGuest({
      name: "Dan Ion",
      table_id: table.id,
      plus_one: true,
      partner: { name: "Ioana Ion", menu_type: "standard" },
    });

    const [summary] = (await call("tables", "GET")).body as Rec[];
    expect(summary).toMatchObject({ occupied: 6, available_seats: 2 });
    expect((await call("tableOccupancy", "GET", { params: { id: String(table.id) } })).body).toBe(6);

    // Two free seats left: still offered; full once two more children come.
    expect(((await call("availableTables", "GET")).body as Rec[]).map((item) => item.id)).toEqual([table.id]);
    await addGuest({ name: "Radu Mic", table_id: table.id, children_count: 1 });
    expect((await call("availableTables", "GET")).body).toEqual([]);

    // Children count as taken seats in the table summary too.
    expect((await call("tables", "GET")).body[0]).toMatchObject({ occupied: 8, available_seats: 0 });
  });

  it("are asked on every RSVP link", async () => {
    const ana = await addGuest({ name: "Ana Pop" });
    const token = await linkFor(ana.id);
    const invitation = await openLink(token);
    expect(invitation).toMatchObject({ children_count: 0, plus_one: null });
    expect(invitation).not.toHaveProperty("children_allowed");

    let result = await answerLink(token, { status: "yes", children: 2 });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    expect(result.body).toMatchObject({ children_count: 2 });
    expect(await getGuest(ana.id)).toMatchObject({ rsvp_status: "yes", children_count: 2 });
    expect((await lastChange()).summary).toBe("Ana Pop replied through their RSVP link: will attend; 2 children");

    // Left out, the count stays; too many is refused.
    expect((await answerLink(token, { status: "yes" })).body).toMatchObject({ children_count: 2 });
    expect((await answerLink(token, { status: "yes", children: 11 })).status).toBe(422);

    // Not coming: no children either.
    result = await answerLink(token, { status: "no", children: 2 });
    expect(result.body).toMatchObject({ children_count: 0 });
    expect(await getGuest(ana.id)).toMatchObject({ rsvp_status: "no", children_count: 0 });
  });

  it("shows the couple's count on the RSVP link, and the guest can change it", async () => {
    const ana = await addGuest({ name: "Ana Pop", children_count: 3 });
    const token = await linkFor(ana.id);
    expect(await openLink(token)).toMatchObject({ children_count: 3, answered: false });
    expect((await answerLink(token, { status: "yes", children: 1 })).body).toMatchObject({ children_count: 1 });
    expect(await getGuest(ana.id)).toMatchObject({ children_count: 1 });
    // Not a whole number: refused.
    expect((await answerLink(token, { status: "yes", children: 1.5 })).status).toBe(422);
    expect((await answerLink(token, { status: "yes", children: "2" })).status).toBe(422);
  });

  it("are counted once for a couple, on the guest holding the link", async () => {
    const dan = await addGuest({
      name: "Dan Ion",
      plus_one: true,
      partner: { name: "Ioana Ion", menu_type: "vegetarian" },
    });
    const ioanaId = dan.partner_id as number;
    // The couple entered them on the plus-one: the invitation shows them.
    await patchGuest(ioanaId, { children_count: 2 });
    const token = await linkFor(dan.id);
    expect(await openLink(token)).toMatchObject({ children_count: 2, plus_one_allowed: true });

    expect((await answerLink(token, { status: "yes", children: 1 })).body).toMatchObject({ children_count: 1 });
    expect(await getGuest(dan.id)).toMatchObject({ children_count: 1 });
    expect(await getGuest(ioanaId)).toMatchObject({ children_count: 0 });
  });

  it("are listed in the CSV exports", async () => {
    const table = (await call("tables", "POST", { body: { table_type: "guests" } })).body as {
      id: number;
      table_number: number;
    };
    await addGuest({
      name: "Ana Pop",
      table_id: table.id,
      rsvp_status: "yes",
      children_menus: ["child", "vegetarian"],
    });
    const guests = ((await call("exportGuests", "GET")).body as string)
      .replace(/^\uFEFF/, "")
      .trim()
      .split("\r\n");
    expect(guests[1]).toBe(`Ana Pop,friend,bride,Yes,standard,${table.table_number},,,,2,"child, vegetarian",,,,,`);
    const seating = ((await call("exportSeating", "GET")).body as string)
      .replace(/^\uFEFF/, "")
      .trim()
      .split("\r\n");
    expect(seating[0]).toBe("Table,Table name,Table type,Guest,Menu,RSVP,Children,Children's menus,Allergies or diet");
    expect(seating[1]).toBe(`${table.table_number},,guests,Ana Pop,standard,Yes,2,"child, vegetarian",`);
  });
});
