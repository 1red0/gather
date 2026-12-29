/**
 * On an RSVP link each person invited answers for themselves: both come, one
 * of them (alone, or with another plus-one named there), or nobody. The one
 * who stays home is unlinked and marked "no", but stays on the link.
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { call as callRoute, signIn, type Routes } from "./helpers";

let routes: Record<string, Routes>;

beforeAll(async () => {
  routes = {
    guests: await import("@/app/api/v1/guests/route"),
    guest: await import("@/app/api/v1/guests/[id]/route"),
    rsvpLink: await import("@/app/api/v1/guests/[id]/rsvp-link/route"),
    publicRsvp: await import("@/app/api/rsvp/[token]/route"),
    partner: await import("@/app/api/v1/guests/[id]/partner/route"),
    tables: await import("@/app/api/v1/tables/route"),
    venues: await import("@/app/api/v1/venues/route"),
    event: await import("@/app/api/v1/event/route"),
    history: await import("@/app/api/v1/history/route"),
    undo: await import("@/app/api/v1/history/[id]/undo/route"),
  } as Record<string, Routes>;
});

beforeEach(signIn);

const call = (route: string, method: keyof Routes, options?: Parameters<typeof callRoute>[2]) =>
  callRoute(routes[route], method, options);

type Rec = Record<string, unknown> & { id: number };

const getGuest = async (id: number) => (await call("guest", "GET", { params: { id: String(id) } })).body as Rec;
const guestExists = async (id: number) => (await call("guest", "GET", { params: { id: String(id) } })).status === 200;
const allGuests = async () => (await call("guests", "GET", { query: "limit=1000" })).body as Rec[];
const linkFor = async (id: number) =>
  ((await call("rsvpLink", "POST", { params: { id: String(id) } })).body as { token: string }).token;
const open = async (token: string) => (await call("publicRsvp", "GET", { params: { token } })).body as Rec;
const answer = (token: string, body: Record<string, unknown>) =>
  call("publicRsvp", "POST", { params: { token }, body: { menus: {}, ...body } });
const lastEntry = async () =>
  ((await call("history", "GET", { query: "limit=1" })).body as Array<{ id: number; summary: string }>)[0];
const plusOne = (name: string) => ({ name, menu_type: "standard" });

/** Dan Ion brings Ioana Ion (added by the couple), both at a table and invited to church. */
async function setUp() {
  const church = (await call("venues", "POST", { body: { name: "St. Nicholas", venue_type: "church" } })).body as Rec;
  await call("event", "PUT", {
    body: {
      event_date: null,
      event_time: null,
      venue_id: null,
      church_venue_id: church.id,
      church_date: null,
      church_time: "13:00",
      city_hall_venue_id: null,
      city_hall_date: null,
      city_hall_time: null,
    },
  });
  const table = (await call("tables", "POST", { body: { table_type: "guests" } })).body as Rec;
  const created = await call("guests", "POST", {
    body: {
      name: "Dan Ion",
      guest_side: "bride",
      guest_type: "friend",
      menu_type: "standard",
      table_id: table.id,
      attends_church: true,
      plus_one: true,
      partner: { name: "Ioana Ion", menu_type: "vegetarian" },
    },
  });
  expect(created.status, JSON.stringify(created.body)).toBe(200);
  const dan = created.body as Rec;
  const ioanaId = dan.partner_id as number;
  return { dan: dan.id, ioana: ioanaId, table: table.id, token: await linkFor(dan.id) };
}

describe("an RSVP link for a pair", () => {
  it("lets one come alone: the other is unlinked, marked no and stays on the link", async () => {
    const { dan, ioana, table, token } = await setUp();
    const result = await answer(token, { status: "yes", coming: [dan] });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    expect(result.body).toMatchObject({
      plus_one_allowed: true,
      plus_one: null,
      ceremony_answers: { church: "yes" },
      guests: [
        { id: dan, rsvp_status: "yes" },
        { id: ioana, rsvp_status: "no" },
      ],
    });
    expect(await getGuest(dan)).toMatchObject({
      partner_id: null,
      plus_one: false,
      rsvp_status: "yes",
      church_answer: "yes",
      rsvp_group_id: null,
    });
    // Kept on the list and at the table, as when the couple sets "no" by hand.
    expect(await getGuest(ioana)).toMatchObject({
      partner_id: null,
      rsvp_status: "no",
      church_answer: "no",
      rsvp_group_id: dan,
      table_id: table,
      added_by_rsvp: false,
    });
    expect((await getGuest(ioana)).rsvp_responded_at).not.toBeNull();
    expect((await lastEntry()).summary).toBe(
      "Dan Ion replied through their RSVP link: will attend; Ioana Ion can't attend",
    );
    // Her link is still the pair's link.
    expect(await linkFor(ioana)).toBe(token);
    expect((await open(token)).guests).toHaveLength(2);
  });

  it("lets the one who comes alone bring someone else, and the other bring their own instead", async () => {
    const { dan, ioana, table, token } = await setUp();
    let result = await answer(token, { status: "yes", coming: [dan], plus_one: plusOne("Vlad Pop") });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    const vlad = result.body.plus_one as Rec;
    expect(vlad).toMatchObject({ name: "Vlad Pop", with_guest_id: dan });
    expect((result.body.guests as Rec[]).map((guest) => guest.id)).toEqual([dan, ioana]);
    expect(await getGuest(dan)).toMatchObject({ partner_id: vlad.id, rsvp_status: "yes" });
    expect(await getGuest(vlad.id)).toMatchObject({
      added_by_rsvp: true,
      rsvp_status: "yes",
      table_id: table,
      attends_church: true,
      church_answer: "yes",
    });
    expect(await getGuest(ioana)).toMatchObject({ partner_id: null, rsvp_status: "no", rsvp_group_id: dan });
    expect((await lastEntry()).summary).toBe(
      "Dan Ion replied through their RSVP link: will attend; Ioana Ion can't attend; brings plus-one Vlad Pop",
    );

    // Now Ioana comes with Mihai, without Dan: Vlad leaves the list, Dan is a no.
    result = await answer(token, { status: "yes", coming: [ioana], plus_one: plusOne("Mihai Radu") });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    const mihai = result.body.plus_one as Rec;
    expect(mihai).toMatchObject({ name: "Mihai Radu", with_guest_id: ioana });
    expect(await guestExists(vlad.id)).toBe(false);
    expect(await getGuest(dan)).toMatchObject({
      partner_id: null,
      plus_one: false,
      rsvp_status: "no",
      church_answer: "no",
      rsvp_token: token,
    });
    expect(await getGuest(ioana)).toMatchObject({
      partner_id: mihai.id,
      plus_one: true,
      rsvp_status: "yes",
      rsvp_group_id: dan,
    });
    expect(await getGuest(mihai.id)).toMatchObject({ added_by_rsvp: true, rsvp_status: "yes", table_id: table });
    expect((await lastEntry()).summary).toBe(
      "Ioana Ion replied through their RSVP link: will attend; Dan Ion can't attend; removed plus-one (deleted guest); brings plus-one Mihai Radu",
    );
    // Her plus-one is renamed in place, and the link opens with both of them.
    result = await answer(token, { status: "yes", coming: [ioana], plus_one: plusOne("Mihai Radu-Pop") });
    expect(result.body.plus_one).toMatchObject({ id: mihai.id, name: "Mihai Radu-Pop" });
    expect(await linkFor(mihai.id)).toBe(token);
    expect((await allGuests()).map((guest) => guest.name).sort()).toEqual(["Dan Ion", "Ioana Ion", "Mihai Radu-Pop"]);
  });

  it("links the pair again when both come, and drops the plus-one named on the link", async () => {
    const { dan, ioana, token } = await setUp();
    const first = await answer(token, { status: "yes", coming: [ioana], plus_one: plusOne("Mihai Radu") });
    const mihai = (first.body.plus_one as Rec).id;

    const result = await answer(token, { status: "yes" });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    expect(result.body).toMatchObject({
      plus_one: null,
      guests: [
        { id: dan, rsvp_status: "yes" },
        { id: ioana, rsvp_status: "yes" },
      ],
    });
    expect(await guestExists(mihai)).toBe(false);
    expect(await getGuest(dan)).toMatchObject({ partner_id: ioana, plus_one: true, rsvp_status: "yes" });
    expect(await getGuest(ioana)).toMatchObject({
      partner_id: null,
      rsvp_status: "yes",
      church_answer: "yes",
      rsvp_group_id: null,
    });
    expect((await lastEntry()).summary).toBe(
      "Dan Ion replied through their RSVP link: will attend; removed plus-one (deleted guest); Dan Ion and Ioana Ion come together",
    );
  });

  it("marks everyone no when nobody comes, keeping the couple's pairing", async () => {
    const { dan, ioana, token } = await setUp();
    await answer(token, { status: "yes", coming: [dan], plus_one: plusOne("Vlad Pop"), children: 2 });
    const result = await answer(token, { status: "yes", coming: [] });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    expect(result.body).toMatchObject({
      plus_one: null,
      children_count: 0,
      guests: [{ rsvp_status: "no" }, { rsvp_status: "no" }],
    });
    expect((await allGuests()).length).toBe(2);
    expect(await getGuest(dan)).toMatchObject({ rsvp_status: "no", church_answer: "no", partner_id: null });
    expect(await getGuest(ioana)).toMatchObject({ rsvp_status: "no", church_answer: "no", rsvp_group_id: dan });
    expect((await lastEntry()).summary).toBe(
      "Dan Ion replied through their RSVP link: can't attend; removed plus-one (deleted guest)",
    );

    // A pair still linked stays linked when neither comes.
    const other = (
      await call("guests", "POST", {
        body: {
          name: "Ana Pop",
          guest_side: "groom",
          guest_type: "family",
          menu_type: "standard",
          plus_one: true,
          partner: { name: "Radu Pop", menu_type: "standard" },
        },
      })
    ).body as Rec;
    expect((await answer(await linkFor(other.id), { status: "yes", coming: [] })).status).toBe(200);
    expect(await getGuest(other.id)).toMatchObject({ partner_id: other.partner_id, rsvp_status: "no" });
  });

  it("refuses guests who are not on the invitation, and a plus-one when both come", async () => {
    const { dan, ioana, token } = await setUp();
    const stranger = (
      await call("guests", "POST", {
        body: { name: "Ana Pop", guest_side: "groom", guest_type: "family", menu_type: "standard" },
      })
    ).body as Rec;
    let refused = await answer(token, { status: "yes", coming: [dan, stranger.id] });
    expect(refused.status).toBe(422);
    expect(refused.body).toMatchObject({ detail: "Some of these guests are not on this invitation" });
    refused = await answer(token, { status: "yes", coming: [dan, ioana], plus_one: plusOne("Vlad Pop") });
    expect(refused.status).toBe(422);
    expect(refused.body).toMatchObject({ detail: "Only a guest who comes alone can bring a plus-one" });
    expect((await answer(token, { status: "yes", coming: ["x"] })).status).toBe(422);
    // Nothing changed.
    expect(await getGuest(dan)).toMatchObject({ partner_id: ioana, rsvp_status: "pending" });
  });

  it("keeps the children on the first guest who comes", async () => {
    const { dan, ioana, token } = await setUp();
    await answer(token, { status: "yes", children: 2 });
    expect(await getGuest(dan)).toMatchObject({ children_count: 2 });

    // Dan stays home: the children come with Ioana, without being asked again.
    let result = await answer(token, { status: "yes", coming: [ioana] });
    expect(result.body).toMatchObject({ children_count: 2 });
    expect(await getGuest(dan)).toMatchObject({ children_count: 0 });
    expect(await getGuest(ioana)).toMatchObject({ children_count: 2 });

    // Both come again: back on Dan, who holds the link.
    result = await answer(token, { status: "yes", children: 1 });
    expect(result.body).toMatchObject({ children_count: 1 });
    expect(await getGuest(dan)).toMatchObject({ children_count: 1 });
    expect(await getGuest(ioana)).toMatchObject({ children_count: 0 });

    // Nobody comes: no children either.
    result = await answer(token, { status: "no" });
    expect(result.body).toMatchObject({ children_count: 0 });
  });

  it("says who comes when the one who comes goes only to the ceremony", async () => {
    const { dan, ioana, token } = await setUp();
    expect(((await open(token)).guests as Rec[]).map((guest) => guest.coming)).toEqual([true, true]);

    const result = await answer(token, { status: "no", coming: [dan], ceremonies: { church: "yes" } });
    expect(result.status, JSON.stringify(result.body)).toBe(200);
    expect(result.body).toMatchObject({
      ceremony_answers: { church: "yes" },
      guests: [
        { id: dan, rsvp_status: "no", coming: true },
        { id: ioana, rsvp_status: "no", coming: false },
      ],
    });

    await answer(token, { status: "no", coming: [] });
    expect(((await open(token)).guests as Rec[]).map((guest) => guest.coming)).toEqual([false, false]);
  });

  it("can be undone from the history", async () => {
    const { dan, ioana, token } = await setUp();
    await answer(token, { status: "yes" });
    const result = await answer(token, { status: "yes", coming: [ioana], plus_one: plusOne("Mihai Radu") });
    const mihai = (result.body.plus_one as Rec).id;

    expect((await call("undo", "POST", { params: { id: String((await lastEntry()).id) } })).status).toBe(200);
    expect(await guestExists(mihai)).toBe(false);
    expect(await getGuest(dan)).toMatchObject({
      partner_id: ioana,
      plus_one: true,
      rsvp_status: "yes",
      church_answer: "yes",
    });
    expect(await getGuest(ioana)).toMatchObject({ partner_id: null, rsvp_status: "yes", rsvp_group_id: null });
    expect(await open(token)).toMatchObject({ plus_one: null, guests: [{ id: dan }, { id: ioana }] });
  });
});

describe("guests who answered apart from their pair", () => {
  it("leave the link when the couple pairs them with someone else", async () => {
    const { dan, ioana, token } = await setUp();
    await answer(token, { status: "yes", coming: [dan] });
    const radu = (
      await call("guests", "POST", {
        body: { name: "Radu Pop", guest_side: "groom", guest_type: "friend", menu_type: "standard" },
      })
    ).body as Rec;
    const paired = await call("partner", "PATCH", {
      params: { id: String(ioana) },
      body: { partner_guest_id: radu.id },
    });
    expect(paired.status, JSON.stringify(paired.body)).toBe(200);

    expect(await getGuest(ioana)).toMatchObject({ partner_id: radu.id, rsvp_group_id: null });
    // Dan's link no longer opens for Ioana, nor for Radu.
    expect(((await open(token)).guests as Rec[]).map((guest) => guest.id)).toEqual([dan]);
    expect(await linkFor(ioana)).not.toBe(token);
  });

  it("don't bring a partner the couple paired them with onto the link", async () => {
    const { dan, ioana, token } = await setUp();
    await answer(token, { status: "yes", coming: [dan] });
    const radu = (
      await call("guests", "POST", {
        body: { name: "Radu Pop", guest_side: "groom", guest_type: "friend", menu_type: "standard" },
      })
    ).body as Rec;
    // Even if the group were left behind (an older pairing), Radu is not on Dan's link.
    const { getDb } = await import("@/lib/db");
    await (
      await getDb()
    )
      .updateTable("guests")
      .set({ partner_id: radu.id, plus_one: 1 })
      .where("id", "=", ioana)
      .execute();
    const ids = ((await open(token)).guests as Rec[]).map((guest) => guest.id);
    expect(ids).toEqual([dan, ioana]);
    expect((await open(token)).plus_one).toBeNull();
  });

  it("leave the link when it is unpaired by hand", async () => {
    const { dan, ioana, token } = await setUp();
    const result = await answer(token, { status: "yes", coming: [ioana], plus_one: plusOne("Mihai Radu") });
    const mihai = (result.body.plus_one as Rec).id as number;
    expect((await call("partner", "DELETE", { params: { id: String(ioana) } })).status).toBe(200);
    expect(await getGuest(ioana)).toMatchObject({ partner_id: null, rsvp_group_id: null });
    expect(await getGuest(mihai)).toMatchObject({ added_by_rsvp: false });
    expect(((await open(token)).guests as Rec[]).map((guest) => guest.id)).toEqual([dan]);
  });

  it("are not left pointing at a deleted link holder", async () => {
    const { dan, ioana, token } = await setUp();
    await answer(token, { status: "yes", coming: [dan] });
    expect((await call("guest", "DELETE", { params: { id: String(dan) } })).status).toBe(200);
    expect(await getGuest(ioana)).toMatchObject({ rsvp_group_id: null });
    expect((await open(token)).guests).toBeUndefined();
  });

  it("count as having an RSVP link in the guest list filter", async () => {
    const { rsvpLinkState } = await import("@/lib/client/filters");
    const separated = { id: 2, partner_id: null, rsvp_token: null, rsvp_group_id: 1, rsvp_responded_at: null };
    const theirPlusOne = { id: 3, partner_id: null, rsvp_token: null, rsvp_group_id: null, rsvp_responded_at: null };
    const records = [{ ...separated, partner_id: 3 }, theirPlusOne];
    expect(rsvpLinkState(separated, [separated])).toBe("sent");
    expect(rsvpLinkState(theirPlusOne, records)).toBe("sent");
  });

  it("show the new notes in the history in Romanian", async () => {
    const { setCurrentLang, DEFAULT_LANG } = await import("@/lib/i18n");
    const { translateSummary } = await import("@/lib/client/history-text");
    setCurrentLang("ro");
    try {
      expect(
        translateSummary(
          "Ioana Ion replied through their RSVP link: will attend; Dan Ion can't attend; brings plus-one Mihai Radu",
        ),
      ).toBe("Ioana Ion a răspuns prin link: vine; Dan Ion nu poate veni; vine cu însoțitorul Mihai Radu");
      expect(
        translateSummary("Dan Ion replied through their RSVP link: will attend; Dan Ion and Ioana Ion come together"),
      ).toBe("Dan Ion a răspuns prin link: vine; Dan Ion și Ioana Ion vin împreună");
    } finally {
      setCurrentLang(DEFAULT_LANG);
    }
  });
});
