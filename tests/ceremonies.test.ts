/**
 * Venue types (restaurant, church, City Hall), the church and City Hall
 * ceremonies on the event, who attends them, and what invitations show.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { sql } from "kysely";
import { Migrator } from "kysely/migration";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { call as callRoute, cookieJar, signIn, type Routes } from "./helpers";

let routes: Record<string, Routes>;

beforeAll(async () => {
  routes = {
    guests: await import("@/app/api/v1/guests/route"),
    guest: await import("@/app/api/v1/guests/[id]/route"),
    partner: await import("@/app/api/v1/guests/[id]/partner/route"),
    rsvpLink: await import("@/app/api/v1/guests/[id]/rsvp-link/route"),
    event: await import("@/app/api/v1/event/route"),
    ceremonyGuests: await import("@/app/api/v1/event/ceremony-guests/route"),
    publicRsvp: await import("@/app/api/rsvp/[token]/route"),
    tables: await import("@/app/api/v1/tables/route"),
    venues: await import("@/app/api/v1/venues/route"),
    venue: await import("@/app/api/v1/venues/[id]/route"),
    history: await import("@/app/api/v1/history/route"),
    undo: await import("@/app/api/v1/history/[id]/undo/route"),
    exportGuests: await import("@/app/api/v1/export/guests/route"),
  } as Record<string, Routes>;
});

beforeEach(signIn);

const call = (route: string, method: keyof Routes, options?: Parameters<typeof callRoute>[2]) =>
  callRoute(routes[route], method, options);

type Record_ = Record<string, unknown> & { id: number };

async function addGuest(body: Record<string, unknown>): Promise<Record_> {
  const result = await call("guests", "POST", {
    body: { guest_side: "bride", guest_type: "friend", menu_type: "standard", ...body },
  });
  expect(result.status, JSON.stringify(result.body)).toBe(200);
  return result.body;
}

async function addVenue(body: Record<string, unknown>): Promise<Record_> {
  const result = await call("venues", "POST", { body });
  expect(result.status, JSON.stringify(result.body)).toBe(200);
  return result.body;
}

const getGuest = async (id: number) => (await call("guest", "GET", { params: { id: String(id) } })).body as Record_;
const patchGuest = (id: number, body: Record<string, unknown>) =>
  call("guest", "PATCH", { params: { id: String(id) }, body });
const setCeremony = (ceremony: string, guestIds: number[]) =>
  call("ceremonyGuests", "PUT", { body: { ceremony, guest_ids: guestIds } });

const EVENT = {
  event_date: "2027-09-11",
  event_time: "17:00",
  venue_id: null,
  church_venue_id: null,
  church_date: null,
  church_time: null,
  city_hall_venue_id: null,
  city_hall_date: null,
  city_hall_time: null,
};

describe("picking the event's venues", () => {
  const pick = (body: Record<string, unknown>) => call("event", "PATCH", { body });

  it("changes only the venue given, so two people can change the event at once", async () => {
    const church = await addVenue({ name: "St. Nicholas", venue_type: "church" });
    const hall = await addVenue({ name: "Grand Ballroom" });
    await call("event", "PUT", { body: { ...EVENT, church_venue_id: church.id, church_time: "15:00" } });
    const picked = await pick({ venue_id: hall.id });
    expect(picked.status, JSON.stringify(picked.body)).toBe(200);
    expect(picked.body).toMatchObject({
      event_date: "2027-09-11",
      event_time: "17:00",
      venue_id: hall.id,
      church: { venue_id: church.id, time: "15:00" },
    });
    expect((await pick({ church_venue_id: null })).body).toMatchObject({
      venue_id: hall.id,
      church: { venue_id: null, time: "15:00" },
    });
  });

  it("works before anything is known about the event", async () => {
    const church = await addVenue({ name: "St. Nicholas", venue_type: "church" });
    expect((await pick({ church_venue_id: church.id })).body).toMatchObject({
      event_date: null,
      venue_id: null,
      church: { venue_id: church.id },
    });
  });

  it("refuses a venue of another type, one that isn't there, and an empty change", async () => {
    const church = await addVenue({ name: "St. Nicholas", venue_type: "church" });
    for (const body of [{ venue_id: church.id }, { venue_id: 9999 }, {}, { event_date: "2027-01-01" }])
      expect((await pick(body)).status, JSON.stringify(body)).toBe(422);
  });
});

describe("venue types", () => {
  it("defaults venues to a restaurant and accepts church and City Hall", async () => {
    expect((await addVenue({ name: "Grand Ballroom" })).venue_type).toBe("restaurant");
    expect((await addVenue({ name: "St. Nicholas", venue_type: "church" })).venue_type).toBe("church");
    const hall = await addVenue({ name: "Primăria Brașov", venue_type: "city_hall" });
    expect(hall.venue_type).toBe("city_hall");
    expect((await call("venues", "POST", { body: { name: "Barn", venue_type: "barn" } })).status).toBe(422);

    // Editing other fields keeps the type (no default on update).
    const edited = await call("venue", "PATCH", {
      params: { id: String(hall.id) },
      body: { address: "Bd. Eroilor 8" },
    });
    expect(edited.body).toMatchObject({ venue_type: "city_hall", address: "Bd. Eroilor 8" });
    const retyped = await call("venue", "PATCH", { params: { id: String(hall.id) }, body: { venue_type: "church" } });
    expect(retyped.body.venue_type).toBe("church");
  });

  it("keeps the type of a venue the event uses", async () => {
    const church = await addVenue({ name: "St. Nicholas", venue_type: "church" });
    await call("event", "PUT", { body: { ...EVENT, church_venue_id: church.id } });
    const blocked = await call("venue", "PATCH", {
      params: { id: String(church.id) },
      body: { venue_type: "restaurant" },
    });
    expect(blocked.status).toBe(409);
    // Same type, or other fields: fine.
    expect(
      (
        await call("venue", "PATCH", {
          params: { id: String(church.id) },
          body: { venue_type: "church", name: "Sf. Nicolae" },
        })
      ).status,
    ).toBe(200);
  });
});

describe("event ceremonies", () => {
  it("stores a church and a City Hall ceremony, each with a venue of its type", async () => {
    const restaurant = await addVenue({ name: "Grand Ballroom", address: "Str. Florilor 1" });
    const church = await addVenue({
      name: "St. Nicholas",
      venue_type: "church",
      map_url: "https://maps.app.goo.gl/church",
    });
    const hall = await addVenue({ name: "Primăria Brașov", venue_type: "city_hall", address: "Bd. Eroilor 8" });

    const details = {
      ...EVENT,
      venue_id: restaurant.id,
      church_venue_id: church.id,
      church_time: "14:00",
      city_hall_venue_id: hall.id,
      city_hall_date: "2027-09-04",
      city_hall_time: "11:30",
    };
    // Each slot takes only its own venue type.
    expect((await call("event", "PUT", { body: { ...details, venue_id: church.id } })).status).toBe(422);
    expect((await call("event", "PUT", { body: { ...details, church_venue_id: restaurant.id } })).status).toBe(422);
    expect((await call("event", "PUT", { body: { ...details, city_hall_venue_id: church.id } })).status).toBe(422);
    expect((await call("event", "PUT", { body: { ...details, church_venue_id: 9999 } })).status).toBe(422);
    expect((await call("event", "PUT", { body: { ...details, church_time: "2pm" } })).status).toBe(422);
    expect((await call("event", "PUT", { body: { ...details, city_hall_date: "4 Sept" } })).status).toBe(422);

    const saved = await call("event", "PUT", { body: details });
    expect(saved.status).toBe(200);
    expect(saved.body).toMatchObject({
      venue_id: restaurant.id,
      location_name: "Grand Ballroom",
      church: {
        venue_id: church.id,
        date: null,
        time: "14:00",
        location_name: "St. Nicholas",
        location_url: "https://maps.app.goo.gl/church",
      },
      city_hall: {
        venue_id: hall.id,
        date: "2027-09-04",
        time: "11:30",
        location_name: "Primăria Brașov",
        location_address: "Bd. Eroilor 8",
      },
    });
    expect((await call("event", "GET")).body).toEqual(saved.body);

    // Leaving the ceremony fields out of the PUT clears them (whole replace).
    const cleared = await call("event", "PUT", { body: { event_date: "2027-09-11", venue_id: restaurant.id } });
    expect(cleared.body.church).toMatchObject({ venue_id: null, time: null, location_name: null });

    // A deleted venue drops out of the ceremony.
    await call("event", "PUT", { body: details });
    await call("venue", "DELETE", { params: { id: String(hall.id) } });
    expect((await call("event", "GET")).body.city_hall).toMatchObject({
      venue_id: null,
      date: "2027-09-04",
      location_name: null,
    });
  });
});

describe("who attends which ceremony", () => {
  it("starts friends at the restaurant only and the couple and godparents at both ceremonies", async () => {
    await call("tables", "POST", { body: { table_type: "wedding_party" } });
    const friend = await addGuest({ name: "Ioana" });
    expect(friend).toMatchObject({ attends_church: false, attends_city_hall: false });

    const groom = await addGuest({
      name: "Andrei",
      guest_type: "groom",
      guest_side: "none",
      plus_one: true,
      partner: { name: "Maria", menu_type: "standard" },
    });
    expect(groom).toMatchObject({ attends_church: true, attends_city_hall: true });
    expect(await getGuest(groom.partner_id as number)).toMatchObject({
      guest_type: "bride",
      attends_church: true,
      attends_city_hall: true,
    });

    const godparent = await addGuest({ name: "Nașul", guest_type: "godparent" });
    expect(godparent).toMatchObject({ attends_church: true, attends_city_hall: true });
    // Neither the couple nor godparents can be left out of a ceremony.
    expect((await patchGuest(godparent.id, { attends_city_hall: false })).body).toMatchObject({
      attends_church: true,
      attends_city_hall: true,
    });
    expect((await patchGuest(groom.id, { attends_church: false })).body.attends_church).toBe(true);
    expect((await addGuest({ name: "Nașa", guest_type: "godparent", attends_church: false })).attends_church).toBe(
      true,
    );
    // Nor through the Event page lists.
    await setCeremony("church", []);
    await setCeremony("city_hall", []);
    for (const id of [godparent.id, groom.id])
      expect(await getGuest(id)).toMatchObject({ attends_church: true, attends_city_hall: true });
    // A friend who becomes a godparent is ticked for both.
    await call("tables", "POST", { body: { table_type: "guests" } });
    const friend2 = await addGuest({ name: "Radu" });
    expect((await patchGuest(friend2.id, { guest_type: "godparent" })).body).toMatchObject({
      attends_church: true,
      attends_city_hall: true,
    });
  });

  it("brings a plus-one along to every ceremony their guest attends, and back", async () => {
    const dan = await addGuest({
      name: "Dan",
      attends_church: true,
      plus_one: true,
      partner: { name: "Ana", menu_type: "vegetarian" },
    });
    const ana = await getGuest(dan.partner_id as number);
    expect(dan).toMatchObject({ attends_church: true, attends_city_hall: false });
    expect(ana).toMatchObject({ attends_church: true, attends_city_hall: false });

    // Changing either one changes both.
    await patchGuest(dan.id, { attends_city_hall: true, attends_church: false });
    expect(await getGuest(dan.id)).toMatchObject({ attends_church: false, attends_city_hall: true });
    expect(await getGuest(ana.id)).toMatchObject({ attends_church: false, attends_city_hall: true });
    await patchGuest(ana.id, { attends_church: true });
    expect(await getGuest(dan.id)).toMatchObject({ attends_church: true, attends_city_hall: true });
    await patchGuest(ana.id, { attends_city_hall: false, attends_church: false });
    expect(await getGuest(dan.id)).toMatchObject({ attends_church: false, attends_city_hall: false });
    // Other edits leave the ceremonies alone.
    await patchGuest(dan.id, { attends_city_hall: true });
    await patchGuest(dan.id, { name: "Dan P." });
    expect(await getGuest(ana.id)).toMatchObject({ attends_city_hall: true });
    expect((await patchGuest(dan.id, { attends_church: null })).status).toBe(422);
    expect((await patchGuest(dan.id, { attends_church: "yes" })).status).toBe(422);

    // A plus-one added later takes the guest's choice.
    const solo = await addGuest({ name: "Vlad", attends_city_hall: true });
    const paired = await call("partner", "PATCH", {
      params: { id: String(solo.id) },
      body: { new_partner: { name: "Irina", menu_type: "standard" } },
    });
    expect(paired.status).toBe(200);
    expect(await getGuest(paired.body.partner_id)).toMatchObject({
      name: "Irina",
      attends_city_hall: true,
      attends_church: false,
    });

    // Pairing two guests already on the list ticks both for what either had.
    const mihai = await addGuest({ name: "Mihai", attends_church: true });
    const oana = await addGuest({ name: "Oana", attends_city_hall: true });
    expect(
      (await call("partner", "PATCH", { params: { id: String(mihai.id) }, body: { partner_guest_id: oana.id } }))
        .status,
    ).toBe(200);
    expect(await getGuest(mihai.id)).toMatchObject({ attends_church: true, attends_city_hall: true });
    expect(await getGuest(oana.id)).toMatchObject({ attends_church: true, attends_city_hall: true });
    // Unpaired, each keeps their ticks and is edited alone again.
    expect((await call("partner", "DELETE", { params: { id: String(mihai.id) } })).status).toBe(200);
    await patchGuest(mihai.id, { attends_church: false });
    expect(await getGuest(oana.id)).toMatchObject({ attends_church: true });
  });

  it("ticks exactly the chosen guests for a ceremony, keeps the couple, and can be undone", async () => {
    await call("tables", "POST", { body: { table_type: "wedding_party" } });
    const bride = await addGuest({
      name: "Maria",
      guest_type: "bride",
      guest_side: "none",
      plus_one: true,
      partner: { name: "Andrei", menu_type: "standard" },
    });
    const a = await addGuest({ name: "A" });
    const b = await addGuest({ name: "B", attends_church: true });
    const c = await addGuest({ name: "C" });

    const result = await setCeremony("church", [a.id, c.id]);
    expect(result.status).toBe(200);
    const ids = (result.body as Record_[]).map((guest) => guest.id).sort((x, y) => x - y);
    expect(ids).toEqual([bride.id, bride.partner_id, a.id, c.id].sort((x, y) => Number(x) - Number(y)));
    expect(await getGuest(b.id)).toMatchObject({ attends_church: false });
    expect(await getGuest(a.id)).toMatchObject({ attends_church: true, attends_city_hall: false });

    const entries = (await call("history", "GET", { query: "limit=5" })).body as Array<{ id: number; summary: string }>;
    expect(entries[0].summary).toBe("Invited 4 guests to the church ceremony");

    // Nothing changes: no history entry.
    await setCeremony("church", [a.id, c.id]);
    expect(((await call("history", "GET", { query: "limit=5" })).body as Array<{ id: number }>)[0].id).toBe(
      entries[0].id,
    );

    // Undo brings back the previous list.
    expect((await call("undo", "POST", { params: { id: String(entries[0].id) } })).status).toBe(200);
    expect(await getGuest(b.id)).toMatchObject({ attends_church: true });
    expect(await getGuest(a.id)).toMatchObject({ attends_church: false });

    await setCeremony("city_hall", [b.id]);
    expect(await getGuest(b.id)).toMatchObject({ attends_church: true, attends_city_hall: true });
    expect(((await call("history", "GET", { query: "limit=1" })).body as Array<{ summary: string }>)[0].summary).toBe(
      "Invited 3 guests to the City Hall ceremony",
    );

    // Listing either half of a pair brings the other along.
    const dan = await addGuest({ name: "Dan", plus_one: true, partner: { name: "Ana", menu_type: "standard" } });
    await setCeremony("city_hall", [b.id, dan.partner_id as number]);
    expect(await getGuest(dan.id)).toMatchObject({ attends_city_hall: true });
    await setCeremony("city_hall", [b.id, dan.id]);
    expect(await getGuest(dan.partner_id as number)).toMatchObject({ attends_city_hall: true });
    await setCeremony("city_hall", [b.id]);
    expect(await getGuest(dan.id)).toMatchObject({ attends_city_hall: false });
    expect(await getGuest(dan.partner_id as number)).toMatchObject({ attends_city_hall: false });

    expect((await setCeremony("city_hall", [9999])).status).toBe(422);
    expect((await setCeremony("restaurant", [a.id])).status).toBe(422);
    expect(
      (await call("ceremonyGuests", "PUT", { body: { ceremony: "church", guest_ids: [a.id], extra: 1 } })).status,
    ).toBe(422);
    cookieJar.clear();
    expect((await setCeremony("church", [])).status).toBe(401);
  });

  it("adds the ceremonies to the guest list CSV", async () => {
    await addGuest({ name: "Ioana", attends_city_hall: true });
    const csv = (await call("exportGuests", "GET")).body as string;
    expect(csv).toContain("Ioana,friend,bride,Awaiting reply,standard,,,Invited,,,");
  });
});

describe("the invitation", () => {
  async function setUp() {
    const restaurant = await addVenue({ name: "Grand Ballroom", address: "Str. Florilor 1" });
    const church = await addVenue({ name: "St. Nicholas", venue_type: "church", address: "Piața Sfatului" });
    const hall = await addVenue({
      name: "Primăria Brașov",
      venue_type: "city_hall",
      map_url: "https://maps.app.goo.gl/hall",
    });
    await call("event", "PUT", {
      body: {
        ...EVENT,
        venue_id: restaurant.id,
        church_venue_id: church.id,
        church_time: "14:00",
        city_hall_venue_id: hall.id,
        city_hall_date: "2027-09-04",
        city_hall_time: "11:30",
      },
    });
  }

  async function open(guestId: number) {
    const { token } = (await call("rsvpLink", "POST", { params: { id: String(guestId) } })).body as { token: string };
    const jar = new Map(cookieJar);
    cookieJar.clear();
    const invitation = await call("publicRsvp", "GET", { params: { token } });
    for (const [key, value] of jar) cookieJar.set(key, value);
    expect(invitation.status).toBe(200);
    return invitation.body as { places: Array<Record<string, unknown>>; event: Record<string, unknown> };
  }

  it("shows only the restaurant to guests who attend no ceremony", async () => {
    await setUp();
    const guest = await addGuest({ name: "Ioana" });
    const invitation = await open(guest.id);
    expect(invitation.places).toEqual([
      {
        kind: "restaurant",
        date: "2027-09-11",
        time: "17:00",
        location_name: "Grand Ballroom",
        location_address: "Str. Florilor 1",
        location_url: null,
      },
    ]);
  });

  it("shows City Hall and the church, in the order of the day, to the guests invited there", async () => {
    await setUp();
    const guest = await addGuest({ name: "Dan", plus_one: true, partner: { name: "Ana", menu_type: "standard" } });
    // Only the plus-one is invited to City Hall: the shared invitation shows it.
    await patchGuest(guest.partner_id as number, { attends_city_hall: true });
    await patchGuest(guest.id, { attends_church: true });
    const invitation = await open(guest.id);
    expect(invitation.places.map((place) => place.kind)).toEqual(["city_hall", "church", "restaurant"]);
    expect(invitation.places[0]).toEqual({
      kind: "city_hall",
      date: "2027-09-04",
      time: "11:30",
      location_name: "Primăria Brașov",
      location_address: null,
      location_url: "https://maps.app.goo.gl/hall",
    });
    // The church has no date of its own: it is on the event date.
    expect(invitation.places[1]).toMatchObject({
      kind: "church",
      date: "2027-09-11",
      time: "14:00",
      location_name: "St. Nicholas",
    });
    // Guests never get the planner's venue ids.
    expect(JSON.stringify(invitation)).not.toContain("venue_id");
  });

  async function answer(guestId: number, body: Record<string, unknown>) {
    const { token } = (await call("rsvpLink", "POST", { params: { id: String(guestId) } })).body as { token: string };
    const jar = new Map(cookieJar);
    cookieJar.clear();
    const result = await call("publicRsvp", "POST", { params: { token }, body: { menus: {}, ...body } });
    for (const [key, value] of jar) cookieJar.set(key, value);
    return result;
  }

  it("lets guests answer each place on its own", async () => {
    await setUp();
    const dan = await addGuest({
      name: "Dan",
      attends_church: true,
      attends_city_hall: true,
      plus_one: true,
      partner: { name: "Ana", menu_type: "standard" },
    });
    expect((await open(dan.id)) as unknown).toMatchObject({ ceremony_answers: { church: null, city_hall: null } });

    // Church yes, City Hall no, party no.
    const result = await answer(dan.id, { status: "no", ceremonies: { church: "yes", city_hall: "no" } });
    expect(result.status).toBe(200);
    expect(result.body).toMatchObject({
      answered: true,
      ceremony_answers: { church: "yes", city_hall: "no" },
      guests: [{ rsvp_status: "no" }, { rsvp_status: "no" }],
    });
    for (const id of [dan.id, dan.partner_id as number]) {
      expect(await getGuest(id)).toMatchObject({ rsvp_status: "no", church_answer: "yes", city_hall_answer: "no" });
    }
    // The opposite: party yes, ceremonies no.
    await answer(dan.id, { status: "yes", ceremonies: { church: "no", city_hall: "no" } });
    expect(await getGuest(dan.id)).toMatchObject({ rsvp_status: "yes", church_answer: "no", city_hall_answer: "no" });
    // Left out, a ceremony takes the party's answer (older clients).
    await answer(dan.id, { status: "yes" });
    expect(await getGuest(dan.id)).toMatchObject({ church_answer: "yes", city_hall_answer: "yes" });
    expect((await answer(dan.id, { status: "yes", ceremonies: { church: "maybe" } })).status).toBe(422);
    expect((await answer(dan.id, { status: "yes", ceremonies: { restaurant: "yes" } })).status).toBe(422);

    // Unticked from a ceremony, the answer goes too.
    await patchGuest(dan.id, { attends_church: false });
    expect(await getGuest(dan.partner_id as number)).toMatchObject({
      attends_church: false,
      church_answer: null,
      city_hall_answer: "yes",
    });
    await setCeremony("city_hall", []);
    expect(await getGuest(dan.id)).toMatchObject({ city_hall_answer: null });

    const csv = (await call("exportGuests", "GET")).body as string;
    expect(csv).toContain("Dan,friend,bride,Yes,standard,,,,Ana");
  });

  it("keeps ceremony answers in step when the planner changes the RSVP by hand", async () => {
    await setUp();
    const rsvpRoute = (await import("@/app/api/v1/guests/[id]/rsvp/route")) as Routes;
    const setRsvp = (id: number, status: string) =>
      callRoute(rsvpRoute, "PATCH", { params: { id: String(id) }, body: { status } });
    const dan = await addGuest({
      name: "Dan",
      attends_church: true,
      plus_one: true,
      partner: { name: "Ana", menu_type: "standard" },
    });
    const ana = dan.partner_id as number;
    await answer(dan.id, { status: "yes", ceremonies: { church: "yes" } });
    expect(await getGuest(ana)).toMatchObject({ church_answer: "yes" });

    // Back to "awaiting reply": the church no longer shows them as confirmed.
    expect((await setRsvp(dan.id, "pending")).status).toBe(200);
    for (const id of [dan.id, ana])
      expect(await getGuest(id)).toMatchObject({ rsvp_status: "pending", church_answer: null, city_hall_answer: null });
    // Yes / no by hand covers the ceremonies they are invited to, and no others.
    await setRsvp(dan.id, "no");
    expect(await getGuest(ana)).toMatchObject({ church_answer: "no", city_hall_answer: null });
    await setRsvp(ana, "yes");
    expect(await getGuest(dan.id)).toMatchObject({ church_answer: "yes", city_hall_answer: null });
    // The Event page list returns the answers with the guests.
    const listed = (await setCeremony("church", [dan.id])).body as Record_[];
    expect(listed.find((guest) => guest.id === ana)).toMatchObject({ church_answer: "yes" });
  });

  it("ignores ceremony answers for a ceremony the guest is not invited to", async () => {
    await setUp();
    const ioana = await addGuest({ name: "Ioana", attends_church: true });
    const result = await answer(ioana.id, { status: "yes", ceremonies: { church: "no", city_hall: "yes" } });
    expect(result.body.ceremony_answers).toEqual({ church: "no" });
    expect(await getGuest(ioana.id)).toMatchObject({ church_answer: "no", city_hall_answer: null });
  });

  it("leaves out a ceremony that is not set up yet", async () => {
    await call("event", "PUT", { body: { ...EVENT } });
    const guest = await addGuest({ name: "Ioana", attends_church: true, attends_city_hall: true });
    expect((await open(guest.id)).places.map((place) => place.kind)).toEqual(["restaurant"]);
  });
});

describe("migration", () => {
  it("adds the columns to an existing database and puts the couple and godparents at both ceremonies", async () => {
    // A separate SQLite file migrated in two steps, like a live database.
    if (process.env.TEST_DATABASE_URL) return;
    const { createDb } = await import("@/lib/db");
    const { buildMigrations } = await import("@/lib/db/migrations");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gather-migration-"));
    const db = createDb({ dialect: "sqlite", location: path.join(dir, "old.db") }).withoutPlugins();
    try {
      const migrator = new Migrator({ db, provider: { getMigrations: async () => buildMigrations("sqlite") } });
      expect((await migrator.migrateTo("2026_12_17_0005_event_venue")).error).toBeUndefined();
      await sql`INSERT INTO venues (name) VALUES ('Hall')`.execute(db);
      await sql`INSERT INTO event_details (event_date, venue_id) VALUES ('2027-09-11', 1)`.execute(db);
      for (const [name, type, side] of [
        ["Maria", "bride", "none"],
        ["Andrei", "groom", "none"],
        ["Nașul", "godparent", "bride"],
        ["Ioana", "friend", "bride"],
      ]) {
        await sql`INSERT INTO guests (name, guest_type, guest_side, menu_type) VALUES (${name}, ${type}, ${side}, 'standard')`.execute(
          db,
        );
      }
      expect((await migrator.migrateToLatest()).error).toBeUndefined();

      const guests = await db
        .selectFrom("guests")
        .select(["name", "attends_church", "attends_city_hall"])
        .orderBy("id")
        .execute();
      expect(
        guests.map((guest) => [guest.name, Boolean(guest.attends_church), Boolean(guest.attends_city_hall)]),
      ).toEqual([
        ["Maria", true, true],
        ["Andrei", true, true],
        ["Nașul", true, true],
        ["Ioana", false, false],
      ]);
      expect((await db.selectFrom("venues").select("venue_type").executeTakeFirstOrThrow()).venue_type).toBe(
        "restaurant",
      );
      expect(
        await db
          .selectFrom("event_details")
          .select(["venue_id", "church_venue_id", "city_hall_date"])
          .executeTakeFirstOrThrow(),
      ).toEqual({
        venue_id: 1,
        church_venue_id: null,
        city_hall_date: null,
      });
    } finally {
      await db.destroy();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("ticks both halves of a pair that were ticked differently", async () => {
    if (process.env.TEST_DATABASE_URL) return;
    const { createDb } = await import("@/lib/db");
    const { buildMigrations } = await import("@/lib/db/migrations");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gather-migration-"));
    const db = createDb({ dialect: "sqlite", location: path.join(dir, "old.db") }).withoutPlugins();
    try {
      const migrator = new Migrator({ db, provider: { getMigrations: async () => buildMigrations("sqlite") } });
      expect((await migrator.migrateTo("2026_12_17_0006_ceremonies")).error).toBeUndefined();
      const insert = (name: string, church: number, hall: number, partner: number | null) =>
        sql`INSERT INTO guests (name, guest_type, guest_side, menu_type, attends_church, attends_city_hall, partner_id, plus_one)
            VALUES (${name}, 'friend', 'bride', 'standard', ${church}, ${hall}, ${partner}, ${partner ? 1 : 0})`.execute(
          db,
        );
      await insert("Ana", 0, 1, null); // id 1, plus-one of Dan
      await insert("Dan", 1, 0, 1); // id 2
      await insert("Ioana", 1, 0, null); // id 3, alone
      await insert("Radu", 0, 0, null); // id 4, plus-one of Vlad
      await insert("Vlad", 0, 0, 4); // id 5
      expect((await migrator.migrateToLatest()).error).toBeUndefined();
      const rows = await db
        .selectFrom("guests")
        .select(["name", "attends_church", "attends_city_hall"])
        .orderBy("id")
        .execute();
      expect(rows.map((row) => [row.name, Number(row.attends_church), Number(row.attends_city_hall)])).toEqual([
        ["Ana", 1, 1],
        ["Dan", 1, 1],
        ["Ioana", 1, 0],
        ["Radu", 0, 0],
        ["Vlad", 0, 0],
      ]);
    } finally {
      await db.destroy();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("ticks godparents unticked before for both ceremonies", async () => {
    if (process.env.TEST_DATABASE_URL) return;
    const { createDb } = await import("@/lib/db");
    const { buildMigrations } = await import("@/lib/db/migrations");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gather-migration-"));
    const db = createDb({ dialect: "sqlite", location: path.join(dir, "old.db") }).withoutPlugins();
    try {
      const migrator = new Migrator({ db, provider: { getMigrations: async () => buildMigrations("sqlite") } });
      expect((await migrator.migrateTo("2026_12_17_0007_ceremony_pairs_and_answers")).error).toBeUndefined();
      await sql`INSERT INTO guests (name, guest_type, guest_side, menu_type, attends_church, attends_city_hall) VALUES ('Nașul', 'godparent', 'bride', 'standard', 1, 0), ('Ioana', 'friend', 'bride', 'standard', 0, 0)`.execute(
        db,
      );
      expect((await migrator.migrateToLatest()).error).toBeUndefined();
      const rows = await db
        .selectFrom("guests")
        .select(["name", "attends_church", "attends_city_hall"])
        .orderBy("id")
        .execute();
      expect(rows.map((row) => [row.name, Number(row.attends_church), Number(row.attends_city_hall)])).toEqual([
        ["Nașul", 1, 1],
        ["Ioana", 0, 0],
      ]);
    } finally {
      await db.destroy();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
