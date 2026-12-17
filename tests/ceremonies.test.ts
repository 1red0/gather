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
  const result = await call("guests", "POST", { body: { guest_side: "bride", guest_type: "friend", menu_type: "standard", ...body } });
  expect(result.status, JSON.stringify(result.body)).toBe(200);
  return result.body;
}

async function addVenue(body: Record<string, unknown>): Promise<Record_> {
  const result = await call("venues", "POST", { body });
  expect(result.status, JSON.stringify(result.body)).toBe(200);
  return result.body;
}

const getGuest = async (id: number) => (await call("guest", "GET", { params: { id: String(id) } })).body as Record_;
const patchGuest = (id: number, body: Record<string, unknown>) => call("guest", "PATCH", { params: { id: String(id) }, body });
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

describe("venue types", () => {
  it("defaults venues to a restaurant and accepts church and City Hall", async () => {
    expect((await addVenue({ name: "Grand Ballroom" })).venue_type).toBe("restaurant");
    expect((await addVenue({ name: "St. Nicholas", venue_type: "church" })).venue_type).toBe("church");
    const hall = await addVenue({ name: "Primăria Brașov", venue_type: "city_hall" });
    expect(hall.venue_type).toBe("city_hall");
    expect((await call("venues", "POST", { body: { name: "Barn", venue_type: "barn" } })).status).toBe(422);

    // Editing other fields keeps the type (no default on update).
    const edited = await call("venue", "PATCH", { params: { id: String(hall.id) }, body: { address: "Bd. Eroilor 8" } });
    expect(edited.body).toMatchObject({ venue_type: "city_hall", address: "Bd. Eroilor 8" });
    const retyped = await call("venue", "PATCH", { params: { id: String(hall.id) }, body: { venue_type: "church" } });
    expect(retyped.body.venue_type).toBe("church");
  });

  it("keeps the type of a venue the event uses", async () => {
    const church = await addVenue({ name: "St. Nicholas", venue_type: "church" });
    await call("event", "PUT", { body: { ...EVENT, church_venue_id: church.id } });
    const blocked = await call("venue", "PATCH", { params: { id: String(church.id) }, body: { venue_type: "restaurant" } });
    expect(blocked.status).toBe(409);
    // Same type, or other fields: fine.
    expect((await call("venue", "PATCH", { params: { id: String(church.id) }, body: { venue_type: "church", name: "Sf. Nicolae" } })).status).toBe(200);
  });
});

describe("event ceremonies", () => {
  it("stores a church and a City Hall ceremony, each with a venue of its type", async () => {
    const restaurant = await addVenue({ name: "Grand Ballroom", address: "Str. Florilor 1" });
    const church = await addVenue({ name: "St. Nicholas", venue_type: "church", map_url: "https://maps.app.goo.gl/church" });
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
      church: { venue_id: church.id, date: null, time: "14:00", location_name: "St. Nicholas", location_url: "https://maps.app.goo.gl/church" },
      city_hall: { venue_id: hall.id, date: "2027-09-04", time: "11:30", location_name: "Primăria Brașov", location_address: "Bd. Eroilor 8" },
    });
    expect((await call("event", "GET")).body).toEqual(saved.body);

    // Leaving the ceremony fields out of the PUT clears them (whole replace).
    const cleared = await call("event", "PUT", { body: { event_date: "2027-09-11", venue_id: restaurant.id } });
    expect(cleared.body.church).toMatchObject({ venue_id: null, time: null, location_name: null });

    // A deleted venue drops out of the ceremony.
    await call("event", "PUT", { body: details });
    await call("venue", "DELETE", { params: { id: String(hall.id) } });
    expect((await call("event", "GET")).body.city_hall).toMatchObject({ venue_id: null, date: "2027-09-04", location_name: null });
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
    expect(await getGuest(groom.partner_id as number)).toMatchObject({ guest_type: "bride", attends_church: true, attends_city_hall: true });

    const godparent = await addGuest({ name: "Nașul", guest_type: "godparent" });
    expect(godparent).toMatchObject({ attends_church: true, attends_city_hall: true });
    // Godparents can be left out of a ceremony; the couple can't.
    expect((await patchGuest(godparent.id, { attends_city_hall: false })).body).toMatchObject({ attends_church: true, attends_city_hall: false });
    expect((await patchGuest(groom.id, { attends_church: false })).body.attends_church).toBe(true);
    expect((await addGuest({ name: "Nașa", guest_type: "godparent", attends_church: false })).attends_church).toBe(false);
  });

  it("sets each guest on their own, and a new plus-one starts with the guest's choice", async () => {
    const dan = await addGuest({ name: "Dan", attends_church: true, plus_one: true, partner: { name: "Ana", menu_type: "vegetarian" } });
    const ana = await getGuest(dan.partner_id as number);
    expect(dan).toMatchObject({ attends_church: true, attends_city_hall: false });
    expect(ana).toMatchObject({ attends_church: true, attends_city_hall: false });

    // Individually: changing Dan leaves Ana as she is.
    await patchGuest(dan.id, { attends_city_hall: true, attends_church: false });
    expect(await getGuest(dan.id)).toMatchObject({ attends_church: false, attends_city_hall: true });
    expect(await getGuest(ana.id)).toMatchObject({ attends_church: true, attends_city_hall: false });
    // Other edits leave the ceremonies alone.
    await patchGuest(dan.id, { name: "Dan P." });
    expect(await getGuest(dan.id)).toMatchObject({ name: "Dan P.", attends_city_hall: true });
    expect((await patchGuest(dan.id, { attends_church: null })).status).toBe(422);
    expect((await patchGuest(dan.id, { attends_church: "yes" })).status).toBe(422);

    // A plus-one added later takes the guest's current choice.
    const solo = await addGuest({ name: "Vlad", attends_city_hall: true });
    const paired = await call("partner", "PATCH", { params: { id: String(solo.id) }, body: { new_partner: { name: "Irina", menu_type: "standard" } } });
    expect(paired.status).toBe(200);
    expect(await getGuest(paired.body.partner_id)).toMatchObject({ name: "Irina", attends_city_hall: true, attends_church: false });
  });

  it("ticks exactly the chosen guests for a ceremony, keeps the couple, and can be undone", async () => {
    await call("tables", "POST", { body: { table_type: "wedding_party" } });
    const bride = await addGuest({ name: "Maria", guest_type: "bride", guest_side: "none", plus_one: true, partner: { name: "Andrei", menu_type: "standard" } });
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
    expect(((await call("history", "GET", { query: "limit=5" })).body as Array<{ id: number }>)[0].id).toBe(entries[0].id);

    // Undo brings back the previous list.
    expect((await call("undo", "POST", { params: { id: String(entries[0].id) } })).status).toBe(200);
    expect(await getGuest(b.id)).toMatchObject({ attends_church: true });
    expect(await getGuest(a.id)).toMatchObject({ attends_church: false });

    await setCeremony("city_hall", [b.id]);
    expect(await getGuest(b.id)).toMatchObject({ attends_church: true, attends_city_hall: true });
    expect(((await call("history", "GET", { query: "limit=1" })).body as Array<{ summary: string }>)[0].summary).toBe(
      "Invited 3 guests to the City Hall ceremony",
    );

    expect((await setCeremony("city_hall", [9999])).status).toBe(422);
    expect((await setCeremony("restaurant", [a.id])).status).toBe(422);
    expect((await call("ceremonyGuests", "PUT", { body: { ceremony: "church", guest_ids: [a.id], extra: 1 } })).status).toBe(422);
    cookieJar.clear();
    expect((await setCeremony("church", [])).status).toBe(401);
  });

  it("adds the ceremonies to the guest list CSV", async () => {
    await addGuest({ name: "Ioana", attends_city_hall: true });
    const csv = (await call("exportGuests", "GET")).body as string;
    expect(csv).toContain("Ioana,friend,bride,Awaiting reply,standard,,,Yes,,,");
  });
});

describe("the invitation", () => {
  async function setUp() {
    const restaurant = await addVenue({ name: "Grand Ballroom", address: "Str. Florilor 1" });
    const church = await addVenue({ name: "St. Nicholas", venue_type: "church", address: "Piața Sfatului" });
    const hall = await addVenue({ name: "Primăria Brașov", venue_type: "city_hall", map_url: "https://maps.app.goo.gl/hall" });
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
    expect(invitation.places[1]).toMatchObject({ kind: "church", date: "2027-09-11", time: "14:00", location_name: "St. Nicholas" });
    // Guests never get the planner's venue ids.
    expect(JSON.stringify(invitation)).not.toContain("venue_id");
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
    const db = createDb({ dialect: "sqlite", location: path.join(dir, "old.db") });
    try {
      const migrator = new Migrator({ db, provider: { getMigrations: async () => buildMigrations("sqlite") } });
      expect((await migrator.migrateTo("2026_12_17_0005_event_venue")).error).toBeUndefined();
      await sql`INSERT INTO venues (name) VALUES ('Hall')`.execute(db);
      await sql`INSERT INTO event_details (event_date, venue_id) VALUES ('2027-09-11', 1)`.execute(db);
      for (const [name, type, side] of [["Maria", "bride", "none"], ["Andrei", "groom", "none"], ["Nașul", "godparent", "bride"], ["Ioana", "friend", "bride"]]) {
        await sql`INSERT INTO guests (name, guest_type, guest_side, menu_type) VALUES (${name}, ${type}, ${side}, 'standard')`.execute(db);
      }
      expect((await migrator.migrateToLatest()).error).toBeUndefined();

      const guests = await db.selectFrom("guests").select(["name", "attends_church", "attends_city_hall"]).orderBy("id").execute();
      expect(guests.map((guest) => [guest.name, Boolean(guest.attends_church), Boolean(guest.attends_city_hall)])).toEqual([
        ["Maria", true, true],
        ["Andrei", true, true],
        ["Nașul", true, true],
        ["Ioana", false, false],
      ]);
      expect((await db.selectFrom("venues").select("venue_type").executeTakeFirstOrThrow()).venue_type).toBe("restaurant");
      expect(await db.selectFrom("event_details").select(["venue_id", "church_venue_id", "city_hall_date"]).executeTakeFirstOrThrow()).toEqual({
        venue_id: 1,
        church_venue_id: null,
        city_hall_date: null,
      });
    } finally {
      await db.destroy();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
