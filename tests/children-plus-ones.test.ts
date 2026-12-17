/**
 * Children (seats, not guests on the list) and plus-ones a single guest
 * names on their RSVP link (added to the list, removed again when they
 * come alone).
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { call as callRoute, cookieJar, signIn, type Routes } from "./helpers";

let routes: Record<string, Routes>;

beforeAll(async () => {
  routes = {
    guests: await import("@/app/api/v1/guests/route"),
    guest: await import("@/app/api/v1/guests/[id]/route"),
    partner: await import("@/app/api/v1/guests/[id]/partner/route"),
    rsvp: await import("@/app/api/v1/guests/[id]/rsvp/route"),
    rsvpLink: await import("@/app/api/v1/guests/[id]/rsvp-link/route"),
    publicRsvp: await import("@/app/api/rsvp/[token]/route"),
    tables: await import("@/app/api/v1/tables/route"),
    available: await import("@/app/api/v1/tables/available/route"),
    occupancy: await import("@/app/api/v1/tables/occupancy/[id]/route"),
    venues: await import("@/app/api/v1/venues/route"),
    event: await import("@/app/api/v1/event/route"),
    ceremonyGuests: await import("@/app/api/v1/event/ceremony-guests/route"),
    history: await import("@/app/api/v1/history/route"),
    undo: await import("@/app/api/v1/history/[id]/undo/route"),
    exportGuests: await import("@/app/api/v1/export/guests/route"),
    exportSeating: await import("@/app/api/v1/export/seating/route"),
  } as Record<string, Routes>;
});

beforeEach(signIn);

const call = (route: string, method: keyof Routes, options?: Parameters<typeof callRoute>[2]) =>
  callRoute(routes[route], method, options);

type Rec = Record<string, unknown> & { id: number };

async function addGuest(body: Record<string, unknown>): Promise<Rec> {
  const result = await call("guests", "POST", { body: { guest_side: "bride", guest_type: "friend", menu_type: "standard", ...body } });
  expect(result.status, JSON.stringify(result.body)).toBe(200);
  return result.body;
}

const getGuest = async (id: number) => (await call("guest", "GET", { params: { id: String(id) } })).body as Rec;
const allGuests = async () => (await call("guests", "GET", { query: "limit=1000" })).body as Rec[];
const patchGuest = (id: number, body: Record<string, unknown>) => call("guest", "PATCH", { params: { id: String(id) }, body });
const linkFor = async (id: number) => ((await call("rsvpLink", "POST", { params: { id: String(id) } })).body as { token: string }).token;
const open = async (token: string) => (await call("publicRsvp", "GET", { params: { token } })).body as Rec;
const answer = (token: string, body: Record<string, unknown>) => call("publicRsvp", "POST", { params: { token }, body: { menus: {}, ...body } });
const lastSummary = async () => ((await call("history", "GET", { query: "limit=1" })).body as Array<{ id: number; summary: string }>)[0];

describe("children", () => {
  it("are allowed per guest, counted by the couple, and only for guests allowed them", async () => {
    const ana = await addGuest({ name: "Ana Pop", children_allowed: true, children_count: 2 });
    expect(ana).toMatchObject({ children_allowed: true, children_count: 2, plus_one_allowed: false, added_by_rsvp: false });

    // Counting children without allowing them is refused, on create and on edit.
    expect((await call("guests", "POST", { body: { name: "X", guest_side: "bride", guest_type: "friend", menu_type: "standard", children_count: 1 } })).status).toBe(422);
    const dan = await addGuest({ name: "Dan Ion" });
    expect((await patchGuest(dan.id, { children_count: 1 })).status).toBe(422);
    expect((await patchGuest(dan.id, { children_count: -1 })).status).toBe(422);
    expect((await patchGuest(dan.id, { children_allowed: true, children_count: 11 })).status).toBe(422);
    expect((await patchGuest(dan.id, { children_allowed: true, children_count: 3 })).body).toMatchObject({ children_count: 3 });

    // Other edits keep the count; disallowing children clears it.
    expect((await patchGuest(ana.id, { name: "Ana Popescu" })).body).toMatchObject({ children_count: 2 });
    expect((await patchGuest(ana.id, { children_allowed: false })).body).toMatchObject({ children_allowed: false, children_count: 0 });
  });

  it("take seats at their guest's table", async () => {
    const table = (await call("tables", "POST", { body: { table_type: "guests_8" } })).body as Rec;
    await addGuest({ name: "Ana Pop", table_id: table.id, children_allowed: true, children_count: 3 });
    await addGuest({ name: "Dan Ion", table_id: table.id, plus_one: true, partner: { name: "Ioana Ion", menu_type: "standard" } });

    const [summary] = (await call("tables", "GET")).body as Rec[];
    expect(summary).toMatchObject({ occupied: 6, available_seats: 2 });
    expect((await call("occupancy", "GET", { params: { id: String(table.id) } })).body).toBe(6);

    // Two free seats left: still offered; full once two more children come.
    expect(((await call("available", "GET")).body as Rec[]).map((item) => item.id)).toEqual([table.id]);
    await addGuest({ name: "Radu Mic", table_id: table.id, children_allowed: true, children_count: 1 });
    expect((await call("available", "GET")).body).toEqual([]);

    // Children count as taken seats in the table summary too.
    expect((await call("tables", "GET")).body[0]).toMatchObject({ occupied: 8, available_seats: 0 });
  });

  it("are asked on the RSVP link when the invitation allows them", async () => {
    const ana = await addGuest({ name: "Ana Pop", children_allowed: true });
    const token = await linkFor(ana.id);
    expect(await open(token)).toMatchObject({ children_allowed: true, children_count: 0, plus_one_allowed: false, plus_one: null });

    let result = await answer(token, { status: "yes", children: 2 });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    expect(result.body).toMatchObject({ children_count: 2 });
    expect(await getGuest(ana.id)).toMatchObject({ rsvp_status: "yes", children_count: 2 });
    expect((await lastSummary()).summary).toBe("Ana Pop replied through their RSVP link: will attend; 2 children");

    // Left out, the count stays; too many is refused.
    expect((await answer(token, { status: "yes" })).body).toMatchObject({ children_count: 2 });
    expect((await answer(token, { status: "yes", children: 11 })).status).toBe(422);

    // Not coming: no children either.
    result = await answer(token, { status: "no", children: 2 });
    expect(result.body).toMatchObject({ children_count: 0 });
    expect(await getGuest(ana.id)).toMatchObject({ rsvp_status: "no", children_count: 0 });
  });

  it("shows the couple's count on the RSVP link, and the guest can change it", async () => {
    const ana = await addGuest({ name: "Ana Pop", children_allowed: true, children_count: 3 });
    const token = await linkFor(ana.id);
    expect(await open(token)).toMatchObject({ children_allowed: true, children_count: 3, answered: false });
    expect((await answer(token, { status: "yes", children: 1 })).body).toMatchObject({ children_count: 1 });
    expect(await getGuest(ana.id)).toMatchObject({ children_count: 1 });
    // Not a whole number: refused.
    expect((await answer(token, { status: "yes", children: 1.5 })).status).toBe(422);
    expect((await answer(token, { status: "yes", children: "2" })).status).toBe(422);
  });

  it("are refused on an invitation that does not include them", async () => {
    const dan = await addGuest({ name: "Dan Ion" });
    const token = await linkFor(dan.id);
    expect((await answer(token, { status: "yes", children: 1 })).status).toBe(422);
    expect((await answer(token, { status: "yes", children: 0 })).status).toBe(200);
    expect(await getGuest(dan.id)).toMatchObject({ children_count: 0 });
  });

  it("are counted once for a couple, on the guest allowed to bring them", async () => {
    const dan = await addGuest({ name: "Dan Ion", plus_one: true, partner: { name: "Ioana Ion", menu_type: "vegetarian" } });
    const ioanaId = dan.partner_id as number;
    // Only the plus-one was allowed children: the invitation is.
    await patchGuest(ioanaId, { children_allowed: true });
    const token = await linkFor(dan.id);
    expect(await open(token)).toMatchObject({ children_allowed: true });

    expect((await answer(token, { status: "yes", children: 1 })).body).toMatchObject({ children_count: 1 });
    expect(await getGuest(ioanaId)).toMatchObject({ children_count: 1 });
    expect(await getGuest(dan.id)).toMatchObject({ children_count: 0 });
  });

  it("are listed in the CSV exports", async () => {
    const table = (await call("tables", "POST", { body: { table_type: "guests_10" } })).body as Rec;
    await addGuest({ name: "Ana Pop", table_id: table.id, rsvp_status: "yes", children_allowed: true, children_count: 2 });
    const guests = ((await call("exportGuests", "GET")).body as string).replace(/^\uFEFF/, "").trim().split("\r\n");
    expect(guests[1]).toBe(`Ana Pop,friend,bride,Yes,standard,${table.id},,,,2,,,`);
    const seating = ((await call("exportSeating", "GET")).body as string).replace(/^\uFEFF/, "").trim().split("\r\n");
    expect(seating[0]).toBe("Table,Table name,Table type,Guest,Menu,RSVP,Children");
    expect(seating[1]).toBe(`${table.id},,guests 10,Ana Pop,standard,Yes,2`);
  });
});

describe("plus-ones named on the RSVP link", () => {
  it("adds the plus-one to the list, linked to their guest, and removes them again", async () => {
    const table = (await call("tables", "POST", { body: { table_type: "guests_10" } })).body as Rec;
    const mara = await addGuest({ name: "Mara Pop", guest_side: "groom", guest_type: "family", table_id: table.id, plus_one_allowed: true });
    const token = await linkFor(mara.id);
    expect(await open(token)).toMatchObject({ plus_one_allowed: true, plus_one: null });

    // A full name is needed.
    expect((await answer(token, { status: "yes", plus_one: { name: "Vlad", menu_type: "standard" } })).status).toBe(422);
    expect((await answer(token, { status: "yes", plus_one: { name: "  ", menu_type: "standard" } })).status).toBe(422);

    let result = await answer(token, { status: "yes", plus_one: { name: "Vlad Ionescu", menu_type: "vegetarian" } });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    // The plus-one is not greeted on the invitation, but shown as theirs.
    expect((result.body.guests as Rec[]).map((guest) => guest.name)).toEqual(["Mara Pop"]);
    const plusOne = result.body.plus_one as Rec;
    expect(plusOne).toMatchObject({ name: "Vlad Ionescu", menu_type: "vegetarian" });
    expect(await getGuest(plusOne.id)).toMatchObject({
      name: "Vlad Ionescu",
      menu_type: "vegetarian",
      guest_type: "family",
      guest_side: "groom",
      table_id: table.id,
      rsvp_status: "yes",
      added_by_rsvp: true,
      plus_one: false,
      partner_id: null,
    });
    expect(await getGuest(mara.id)).toMatchObject({ partner_id: plusOne.id, plus_one: true, rsvp_status: "yes" });
    expect((await lastSummary()).summary).toBe("Mara Pop replied through their RSVP link: will attend; brings plus-one Vlad Ionescu");

    // Changing the name or menu keeps the same guest.
    result = await answer(token, { status: "yes", plus_one: { name: "Vlad Ionescu-Pop", menu_type: "standard" } });
    expect(result.body.plus_one).toMatchObject({ id: plusOne.id, name: "Vlad Ionescu-Pop", menu_type: "standard" });
    expect((await allGuests()).length).toBe(2);

    // Left out, nothing changes.
    expect((await answer(token, { status: "yes" })).body.plus_one).toMatchObject({ id: plusOne.id });

    // Coming alone: the plus-one leaves the list.
    result = await answer(token, { status: "yes", plus_one: null });
    expect(result.body).toMatchObject({ plus_one: null, plus_one_allowed: true });
    expect((await call("guest", "GET", { params: { id: String(plusOne.id) } })).status).toBe(404);
    expect(await getGuest(mara.id)).toMatchObject({ partner_id: null, plus_one: false });
    expect((await lastSummary()).summary).toBe("Mara Pop replied through their RSVP link: will attend; removed plus-one Vlad Ionescu-Pop");

    // Added again, then not coming at all: removed too.
    await answer(token, { status: "yes", plus_one: { name: "Ion Ionescu", menu_type: "standard" } });
    expect((await allGuests()).length).toBe(2);
    result = await answer(token, { status: "no", plus_one: { name: "Ion Ionescu", menu_type: "standard" } });
    expect(result.status).toBe(200);
    expect(result.body.plus_one).toBeNull();
    expect((await allGuests()).map((guest) => guest.name)).toEqual(["Mara Pop"]);
  });

  it("is only offered to a single guest the couple allowed one", async () => {
    const solo = await addGuest({ name: "Solo Guest" });
    let token = await linkFor(solo.id);
    expect(await open(token)).toMatchObject({ plus_one_allowed: false });
    expect((await answer(token, { status: "yes", plus_one: { name: "Some One", menu_type: "standard" } })).status).toBe(422);
    // Saying "no plus-one" is fine where none is allowed.
    expect((await answer(token, { status: "yes", plus_one: null })).status).toBe(200);

    // A guest already invited with a partner is not single.
    const dan = await addGuest({ name: "Dan Ion", plus_one_allowed: true, plus_one: true, partner: { name: "Ioana Ion", menu_type: "standard" } });
    token = await linkFor(dan.id);
    const invitation = await open(token);
    expect(invitation).toMatchObject({ plus_one_allowed: false, plus_one: null });
    expect((invitation.guests as Rec[]).length).toBe(2);
    expect((await answer(token, { status: "yes", plus_one: { name: "Some One", menu_type: "standard" } })).status).toBe(422);
    // An empty answer never removes a partner the couple added.
    await answer(token, { status: "yes", plus_one: null });
    expect(await getGuest(dan.id)).toMatchObject({ partner_id: dan.partner_id });
  });

  it("comes along to the ceremonies with their guest, with the same answers", async () => {
    const church = (await call("venues", "POST", { body: { name: "St. Nicholas", venue_type: "church" } })).body as Rec;
    await call("event", "PUT", {
      body: {
        event_date: "2027-09-11",
        event_time: "17:00",
        venue_id: null,
        church_venue_id: church.id,
        church_date: null,
        church_time: "13:00",
        city_hall_venue_id: null,
        city_hall_date: null,
        city_hall_time: null,
      },
    });
    const mara = await addGuest({ name: "Mara Pop", attends_church: true, plus_one_allowed: true });
    const token = await linkFor(mara.id);
    const result = await answer(token, { status: "yes", ceremonies: { church: "no" }, plus_one: { name: "Vlad Ionescu", menu_type: "standard" } });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    const plusOneId = (result.body.plus_one as Rec).id;
    expect(await getGuest(plusOneId)).toMatchObject({ attends_church: true, church_answer: "no" });
    expect(await getGuest(mara.id)).toMatchObject({ attends_church: true, church_answer: "no" });
  });

  it("can be undone from the history, and an unlinked one becomes an ordinary guest", async () => {
    const mara = await addGuest({ name: "Mara Pop", plus_one_allowed: true });
    const token = await linkFor(mara.id);
    const result = await answer(token, { status: "yes", plus_one: { name: "Vlad Ionescu", menu_type: "standard" } });
    const plusOneId = (result.body.plus_one as Rec).id;

    const entry = await lastSummary();
    expect((await call("undo", "POST", { params: { id: String(entry.id) } })).status).toBe(200);
    expect((await allGuests()).map((guest) => guest.name)).toEqual(["Mara Pop"]);
    expect(await getGuest(mara.id)).toMatchObject({ partner_id: null, rsvp_status: "pending" });

    // Named again, then unlinked by the couple: the plus-one stays as a guest of their own.
    const again = await answer(token, { status: "yes", plus_one: { name: "Vlad Ionescu", menu_type: "standard" } });
    const vladId = (again.body.plus_one as Rec).id;
    expect(vladId).not.toBe(plusOneId);
    expect((await call("partner", "DELETE", { params: { id: String(mara.id) } })).status).toBe(200);
    expect(await getGuest(vladId)).toMatchObject({ added_by_rsvp: false });
    expect(await open(token)).toMatchObject({ plus_one: null, plus_one_allowed: true });
  });

  it("is deleted along with their guest", async () => {
    const mara = await addGuest({ name: "Mara Pop", plus_one_allowed: true });
    const token = await linkFor(mara.id);
    await answer(token, { status: "yes", plus_one: { name: "Vlad Ionescu", menu_type: "standard" } });
    expect((await call("guest", "DELETE", { params: { id: String(mara.id) } })).status).toBe(200);
    expect(await allGuests()).toEqual([]);
  });

  it("can't be added once answers are closed", async () => {
    // 30 days before the wedding answers can no longer change; a first answer still can.
    const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
    await call("event", "PUT", {
      body: { event_date: tomorrow, event_time: null, venue_id: null, church_venue_id: null, church_date: null, church_time: null, city_hall_venue_id: null, city_hall_date: null, city_hall_time: null },
    });
    const mara = await addGuest({ name: "Mara Pop", plus_one_allowed: true });
    const token = await linkFor(mara.id);
    expect((await answer(token, { status: "yes" })).status).toBe(200);
    expect((await answer(token, { status: "yes", plus_one: { name: "Vlad Ionescu", menu_type: "standard" } })).status).toBe(409);
    expect((await allGuests()).length).toBe(1);
  });

  it("needs a session to change who may bring someone", async () => {
    const mara = await addGuest({ name: "Mara Pop" });
    cookieJar.clear();
    expect((await patchGuest(mara.id, { plus_one_allowed: true })).status).toBe(401);
  });
});

describe("client totals", () => {
  it("count children in the seating parties, the dashboard and the budget", async () => {
    const { buildParties, seatsFor } = await import("@/lib/client/seating");
    const { buildExpenseReport } = await import("@/lib/client/expenses");
    const { setCurrentLang, DEFAULT_LANG } = await import("@/lib/i18n");
    setCurrentLang("en");
    const guest = (fields: Record<string, unknown>) => ({ guest_type: "friend", rsvp_status: "yes", menu_type: "standard", partner_id: null, table_id: null, children_count: 0, ...fields }) as unknown as Rec;
    const ana = guest({ id: 1, name: "Ana", children_count: 2, children_allowed: true });
    const dan = guest({ id: 2, name: "Dan", partner_id: 3 });
    const ioana = guest({ id: 3, name: "Ioana", menu_type: "vegetarian" });
    const radu = guest({ id: 4, name: "Radu", rsvp_status: "pending", children_count: 1, children_allowed: true });

    const parties = buildParties([ana, dan, ioana, radu]);
    expect(parties.map((party) => [party.holder.name, party.seats, party.children])).toEqual([
      ["Ana", 3, 2],
      ["Dan", 2, 0],
      ["Radu", 2, 1],
    ]);
    expect(seatsFor([ana, dan, ioana, radu])).toBe(7);

    const venue = { id: 1, name: "Hall", venue_type: "restaurant", price_menu_standard: 100, price_menu_vegetarian: 90, price_drinks: 50, drinks_price_mode: "fixed_per_person" };
    const data = { guests: [ana, dan, ioana, radu], venues: [venue], attires: [], decorations: [], entertainments: [], "photo-videos": [], tables: [], tasks: [] };
    const money = (value: number) => String(value);
    // Only confirmed guests' children: 2, at the standard rate while no children's price is set; no drinks for them.
    let report = buildExpenseReport(data as never, money);
    expect(report.childrenCount).toBe(2);
    expect(report.rows.map((row) => [row.item, row.amount])).toEqual([
      ["Hall: Standard menus", 200],
      ["Hall: Vegetarian menus", 90],
      ["Hall: Children's menus", 200],
      ["Hall: Drinks", 150],
    ]);
    report = buildExpenseReport({ ...data, venues: [{ ...venue, price_menu_child: 40 }] } as never, money);
    expect(report.rows.find((row) => row.item === "Hall: Children's menus")?.amount).toBe(80);
    expect(report.total).toBe(200 + 90 + 80 + 150);

    // Without children there is no children's row.
    report = buildExpenseReport({ ...data, guests: [dan, ioana] } as never, money);
    expect(report.rows.some((row) => row.item.includes("Children"))).toBe(false);
    setCurrentLang(DEFAULT_LANG);
  });

  it("shows the RSVP notes in the history in Romanian", async () => {
    const { setCurrentLang, DEFAULT_LANG } = await import("@/lib/i18n");
    const { translateSummary } = await import("@/lib/client/history-text");
    setCurrentLang("ro");
    try {
      expect(translateSummary("Mara Pop replied through their RSVP link: will attend; 2 children; brings plus-one Vlad Ionescu")).toBe(
        "Mara Pop a răspuns prin link: vine; 2 copii; vine cu însoțitorul Vlad Ionescu",
      );
      expect(translateSummary("Mara Pop replied through their RSVP link: can't attend; removed plus-one Vlad Ionescu")).toBe(
        "Mara Pop a răspuns prin link: nu poate veni; a renunțat la însoțitorul Vlad Ionescu",
      );
      expect(translateSummary("Ana replied through their RSVP link: will attend")).toBe("Ana a răspuns prin link: vine");
    } finally {
      setCurrentLang(DEFAULT_LANG);
    }
  });
});
