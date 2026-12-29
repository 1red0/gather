/**
 * Tests for payments, tasks, gifts, change history with undo, RSVP links,
 * per-network throttling, CSV exports and backups.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { beforeAll, beforeEach, describe, expect, it, vi } from "vitest";

import { call as callRoute, cookieJar, signIn, TEST_USER, type Routes } from "./helpers";
import { undoSummary } from "@/lib/domain/undo-summary";

let routes: Record<string, Routes>;

beforeAll(async () => {
  routes = {
    guests: await import("@/app/api/v1/guests/route"),
    guest: await import("@/app/api/v1/guests/[id]/route"),
    rsvpLink: await import("@/app/api/v1/guests/[id]/rsvp-link/route"),
    rsvp: await import("@/app/api/v1/guests/[id]/rsvp/route"),
    event: await import("@/app/api/v1/event/route"),
    publicRsvp: await import("@/app/api/rsvp/[token]/route"),
    tables: await import("@/app/api/v1/tables/route"),
    table: await import("@/app/api/v1/tables/[id]/route"),
    venues: await import("@/app/api/v1/venues/route"),
    venue: await import("@/app/api/v1/venues/[id]/route"),
    attires: await import("@/app/api/v1/attires/route"),
    attire: await import("@/app/api/v1/attires/[id]/route"),
    tasks: await import("@/app/api/v1/tasks/route"),
    task: await import("@/app/api/v1/tasks/[id]/route"),
    history: await import("@/app/api/v1/history/route"),
    undo: await import("@/app/api/v1/history/[id]/undo/route"),
    exportGuests: await import("@/app/api/v1/export/guests/route"),
    exportSeating: await import("@/app/api/v1/export/seating/route"),
    login: await import("@/app/api/auth/login/route"),
  } as Record<string, Routes>;
});

beforeEach(signIn);

const call = (route: string, method: keyof Routes, options?: Parameters<typeof callRoute>[2]) =>
  callRoute(routes[route], method, options);

async function history() {
  return (await call("history", "GET", { query: "limit=100" })).body as Array<Record<string, unknown>>;
}

async function addGuest(body: Record<string, unknown>) {
  const result = await call("guests", "POST", {
    body: { guest_side: "bride", guest_type: "friend", menu_type: "standard", ...body },
  });
  expect(result.status).toBe(200);
  return result.body as Record<string, unknown> & { id: number };
}

describe("payments, tasks and gifts", () => {
  it("stores what was paid and when the rest is due", async () => {
    const payment = (amount: number) => ({ paid_on: "2026-12-01", amount, currency: "RON" });
    const created = await call("venues", "POST", {
      body: { name: "Hall", price_menu_standard: 90, payments: [payment(5000)], due_date: "2027-05-01" },
    });
    expect(created.body).toMatchObject({ payments: [payment(5000)], due_date: "2027-05-01" });
    const id = String(created.body.id);
    expect((await call("venue", "PATCH", { params: { id }, body: { due_date: "1 May" } })).status).toBe(422);
    expect((await call("venue", "PATCH", { params: { id }, body: { payments: [payment(-1)] } })).status).toBe(422);
    const patched = await call("venue", "PATCH", { params: { id }, body: { payments: [payment(7500)] } });
    expect(patched.body).toMatchObject({ payments: [payment(7500)], due_date: "2027-05-01", name: "Hall" });
  });

  it("manages tasks with a real boolean done flag", async () => {
    const created = await call("tasks", "POST", { body: { title: "Book the band", due_date: "2027-01-15" } });
    expect(created.body).toMatchObject({ title: "Book the band", done: false, due_date: "2027-01-15", notes: null });
    const id = String(created.body.id);
    const done = await call("task", "PATCH", { params: { id }, body: { done: true } });
    expect(done.body).toMatchObject({ done: true, title: "Book the band" });
    expect((await call("tasks", "GET")).body[0].done).toBe(true);
    expect((await call("tasks", "POST", { body: { title: " " } })).status).toBe(422);
  });

  it("accepts a combined photo + video package", async () => {
    const photoVideos = await import("@/app/api/v1/photo-videos/route");
    const byType = await import("@/app/api/v1/photo-videos/by-type/[type]/route");
    const created = await callRoute(photoVideos as Routes, "POST", {
      body: { type: "photo_video", description: "Shared package", price: 14000 },
    });
    expect(created.status).toBe(200);
    expect(created.body).toMatchObject({ type: "photo_video", price: 14000 });
    const listed = await callRoute(byType as Routes, "GET", { params: { type: "photo_video" } });
    expect(listed.body).toHaveLength(1);
  });

  it("records a gift on a guest", async () => {
    const guest = await addGuest({ name: "Ana", gift_amount: 500 });
    expect(guest.gift_amount).toBe(500);
    const updated = await call("guest", "PATCH", { params: { id: String(guest.id) }, body: { gift_amount: 750 } });
    expect(updated.body).toMatchObject({ gift_amount: 750, name: "Ana" });
    const cleared = await call("guest", "PATCH", { params: { id: String(guest.id) }, body: { gift_amount: null } });
    expect(cleared.body.gift_amount).toBeNull();
  });
});

describe("change history", () => {
  it("records who changed what, and undoes a delete", async () => {
    const created = await call("attires", "POST", {
      body: { attire_type: "bride", description: "Dress", price: 3000 },
    });
    const id = String(created.body.id);
    await call("attire", "PATCH", { params: { id }, body: { price: 3500 } });
    await call("attire", "DELETE", { params: { id } });

    const entries = await history();
    expect(entries.map((entry) => entry.summary)).toEqual([
      'Deleted attire "Dress"',
      'Edited attire "Dress"',
      'Added attire "Dress"',
    ]);
    expect(entries[0]).toMatchObject({ actor: TEST_USER.username, action: "delete", entity: "attires" });

    const undone = await call("undo", "POST", { params: { id: String(entries[0].id) } });
    expect(undone.status).toBe(200);
    expect(undone.body.undone_at).toEqual(expect.any(Number));
    const restored = await call("attire", "GET", { params: { id } });
    expect(restored.body).toMatchObject({ description: "Dress", price: 3500 });
    expect((await history())[0].summary).toBe('Undid: Deleted attire "Dress"');

    // Already undone.
    expect((await call("undo", "POST", { params: { id: String(entries[0].id) } })).status).toBe(409);
    // The edit can be undone too, back to the first price.
    expect((await call("undo", "POST", { params: { id: String(entries[1].id) } })).status).toBe(200);
    expect((await call("attire", "GET", { params: { id } })).body.price).toBe(3000);
    // A new attire created after the restore gets a fresh ID.
    const next = await call("attires", "POST", { body: { attire_type: "groom" } });
    expect(next.status).toBe(200);
    expect(next.body.id).toBeGreaterThan(Number(id));
  });

  it("refuses to undo a change that was edited again afterwards", async () => {
    const created = await call("attires", "POST", { body: { attire_type: "bride", price: 10 } });
    const id = String(created.body.id);
    await call("attire", "PATCH", { params: { id }, body: { price: 20 } });
    await call("attire", "PATCH", { params: { id }, body: { price: 30 } });
    const [latest, earlier] = await history();
    expect((await call("undo", "POST", { params: { id: String(earlier.id) } })).status).toBe(409);
    expect((await call("undo", "POST", { params: { id: String(latest.id) } })).status).toBe(200);
    expect((await call("undo", "POST", { params: { id: String(earlier.id) } })).status).toBe(200);
    expect((await call("attire", "GET", { params: { id } })).body.price).toBe(10);
  });

  it("forgets a deleted guest and their plus-one, and can't bring them back", async () => {
    const guest = await addGuest({ name: "Dan", plus_one: true, partner: { name: "Ioana", menu_type: "vegetarian" } });
    await call("guest", "DELETE", { params: { id: String(guest.id) } });
    expect((await call("guests", "GET")).body).toHaveLength(0);

    const entries = await history();
    expect(entries.map((entry) => entry.summary)).toEqual(["Deleted 2 guests"]);
    expect(JSON.stringify(entries)).not.toMatch(/Dan|Ioana/);
    expect((await call("undo", "POST", { params: { id: String(entries[0].id) } })).status).toBe(409);
  });

  it("re-seats guests when a deleted table is restored", async () => {
    const table = await call("tables", "POST", { body: { table_type: "guests" } });
    const guest = await addGuest({ name: "Mara", table_id: table.body.id });
    await call("table", "DELETE", { params: { id: String(table.body.id) } });
    expect((await call("guest", "GET", { params: { id: String(guest.id) } })).body.table_id).toBeNull();

    const [deletion] = await history();
    expect(deletion.summary).toContain("1 guest unseated");
    expect((await call("undo", "POST", { params: { id: String(deletion.id) } })).status).toBe(200);
    expect((await call("guest", "GET", { params: { id: String(guest.id) } })).body.table_id).toBe(table.body.id);
  });

  it("does not record edits that change nothing", async () => {
    const created = await call("attires", "POST", { body: { attire_type: "bride", price: 10 } });
    await call("attire", "PATCH", { params: { id: String(created.body.id) }, body: { price: 10 } });
    expect(await history()).toHaveLength(1);
  });
});

describe("RSVP links", () => {
  it("lets a guest answer for themselves and their plus-one without an account", async () => {
    const guest = await addGuest({ name: "Radu", plus_one: true, partner: { name: "Elena", menu_type: "standard" } });
    const partnerId = guest.partner_id as number;
    const link = await call("rsvpLink", "POST", { params: { id: String(partnerId) } });
    expect(link.body.token).toMatch(/^[A-Za-z0-9_-]{22}$/);
    // Same invitation, same link, whichever partner asks.
    expect((await call("rsvpLink", "POST", { params: { id: String(guest.id) } })).body.token).toBe(link.body.token);

    cookieJar.clear(); // Signed out, like a guest's phone.
    const token = link.body.token as string;
    const invitation = await call("publicRsvp", "GET", { params: { token } });
    expect(invitation.status).toBe(200);
    // A to Z, whoever of the two holds the link.
    expect(invitation.body.guests.map((row: { name: string }) => row.name)).toEqual(["Elena", "Radu"]);
    expect(invitation.body.guests[0]).not.toHaveProperty("phone");

    const answer = await call("publicRsvp", "POST", {
      params: { token },
      body: { status: "yes", menus: { [String(partnerId)]: "vegetarian" } },
    });
    expect(answer.status).toBe(200);
    expect(answer.body.responded_at).toEqual(expect.any(Number));
    expect(answer.body.guests).toEqual([
      expect.objectContaining({ name: "Elena", rsvp_status: "yes", menu_type: "vegetarian" }),
      expect.objectContaining({ name: "Radu", rsvp_status: "yes", menu_type: "standard" }),
    ]);

    const login = await call("login", "POST", { body: TEST_USER });
    expect(login.status).toBe(200);
    const [entry] = await history();
    expect(entry).toMatchObject({ actor: "RSVP link", summary: "Radu replied through their RSVP link: will attend" });
  });

  it("marks an answer set by hand as a reply too, and clears it back at pending", async () => {
    const guest = await addGuest({ name: "Ana", plus_one: true, partner: { name: "Mihai", menu_type: "standard" } });
    const id = String(guest.id);
    expect(guest.rsvp_responded_at).toBeNull();

    const answered = await call("rsvp", "PATCH", { params: { id }, body: { status: "no" } });
    expect(answered.status).toBe(200);
    expect(answered.body.rsvp_responded_at).toEqual(expect.any(Number));
    const partner = await call("guest", "GET", { params: { id: String(guest.partner_id) } });
    expect(partner.body).toMatchObject({ rsvp_status: "no", rsvp_responded_at: expect.any(Number) });

    // Saving the same answer again keeps the original reply time.
    const again = await call("rsvp", "PATCH", { params: { id }, body: { status: "no" } });
    expect(again.body.rsvp_responded_at).toBe(answered.body.rsvp_responded_at);

    const reset = await call("rsvp", "PATCH", { params: { id }, body: { status: "pending" } });
    expect(reset.body.rsvp_responded_at).toBeNull();
  });

  it("shows the event's date, time and venue on the link, before and after answering", async () => {
    const noCeremony = {
      venue_id: null,
      date: null,
      time: null,
      location_name: null,
      location_address: null,
      location_url: null,
    };
    expect((await call("event", "GET")).body).toEqual({
      event_date: null,
      event_time: null,
      venue_id: null,
      location_name: null,
      location_address: null,
      location_url: null,
      church: noCeremony,
      city_hall: noCeremony,
    });
    // The place is a venue, with its own map link.
    expect((await call("venues", "POST", { body: { name: "Hall", map_url: "javascript:alert(1)" } })).status).toBe(422);
    const venue = await call("venues", "POST", {
      body: { name: "Grand Ballroom", address: "Str. Florilor 1, Brașov", map_url: "https://maps.app.goo.gl/abc123" },
    });
    expect(venue.body.map_url).toBe("https://maps.app.goo.gl/abc123");
    const venueId = venue.body.id as number;

    const details = { event_date: "2027-09-11", event_time: "17:00", venue_id: venueId };
    expect((await call("event", "PUT", { body: { ...details, venue_id: 9999 } })).status).toBe(422);
    expect((await call("event", "PUT", { body: { ...details, event_time: "5pm" } })).status).toBe(422);
    expect((await call("event", "PUT", { body: { ...details, location_name: "x" } })).status).toBe(422);
    const expected = {
      ...details,
      location_name: "Grand Ballroom",
      location_address: "Str. Florilor 1, Brașov",
      location_url: "https://maps.app.goo.gl/abc123",
      church: noCeremony,
      city_hall: noCeremony,
    };
    const saved = await call("event", "PUT", { body: details });
    expect(saved.status).toBe(200);
    expect(saved.body).toEqual(expected);
    // Saving again updates the same single row.
    const moved = await call("event", "PUT", { body: { ...details, event_time: "18:30" } });
    expect(moved.body.event_time).toBe("18:30");
    expect((await history()).slice(0, 2).map((entry) => entry.summary)).toEqual([
      "Edited the event details",
      "Edited the event details",
    ]);

    // Editing the venue changes what guests see.
    await call("venue", "PATCH", { params: { id: String(venueId) }, body: { address: "Str. Lalelelor 2, Brașov" } });

    const guest = await addGuest({ name: "Ioana" });
    const { token } = (await call("rsvpLink", "POST", { params: { id: String(guest.id) } })).body as { token: string };
    cookieJar.clear();
    const before = await call("publicRsvp", "GET", { params: { token } });
    // Guests get the place itself, not the planner's venue id.
    const shown = { ...expected } as Partial<typeof expected>;
    delete shown.venue_id;
    delete shown.church;
    delete shown.city_hall;
    expect(before.body.event).toEqual({ ...shown, event_time: "18:30", location_address: "Str. Lalelelor 2, Brașov" });
    const after = await call("publicRsvp", "POST", { params: { token }, body: { status: "yes", menus: {} } });
    expect(after.body.event.location_url).toBe("https://maps.app.goo.gl/abc123");
    // Signed out, the planner's own event endpoint stays private.
    expect((await call("event", "GET")).status).toBe(401);

    // Deleting the venue leaves the date and time, without a place.
    await call("login", "POST", { body: TEST_USER });
    expect((await call("venue", "DELETE", { params: { id: String(venueId) } })).status).toBe(200);
    expect((await call("event", "GET")).body).toMatchObject({
      event_time: "18:30",
      venue_id: null,
      location_name: null,
    });
  });

  it("takes answers on the link until 30 days before the event", async () => {
    const inDays = (days: number) => new Date(Date.now() + days * 86_400_000).toISOString().slice(0, 10);
    const guest = await addGuest({ name: "Dan", plus_one: true, partner: { name: "Maria", menu_type: "standard" } });
    const { token } = (await call("rsvpLink", "POST", { params: { id: String(guest.id) } })).body as { token: string };
    const open = async () => (await call("publicRsvp", "GET", { params: { token } })).body;
    const answer = (status: string) => call("publicRsvp", "POST", { params: { token }, body: { status, menus: {} } });

    // No event date: no deadline.
    expect(await open()).toMatchObject({ answered: false, change_deadline: null, can_change: true });

    await call("event", "PUT", { body: { event_date: inDays(60), event_time: null, venue_id: null } });
    expect((await answer("yes")).status).toBe(200);
    const answered = await open();
    expect(answered).toMatchObject({ answered: true, can_change: true, change_deadline: inDays(30) });
    expect((await answer("no")).body).toMatchObject({
      answered: true,
      guests: [{ rsvp_status: "no" }, { rsvp_status: "no" }],
    });

    // Within 30 days of the event the answer is kept.
    await call("event", "PUT", { body: { event_date: inDays(10), event_time: null, venue_id: null } });
    expect(await open()).toMatchObject({ answered: true, can_change: false });
    const late = await answer("yes");
    expect(late.status).toBe(409);
    expect((await open()).guests[0].rsvp_status).toBe("no");

    // Someone who never answered can't answer late either; the couple still can.
    const other = await addGuest({ name: "Late Larry" });
    const otherToken = (await call("rsvpLink", "POST", { params: { id: String(other.id) } })).body.token as string;
    expect((await call("publicRsvp", "GET", { params: { token: otherToken } })).body).toMatchObject({
      answered: false,
      can_change: false,
    });
    const tooLate = await call("publicRsvp", "POST", {
      params: { token: otherToken },
      body: { status: "yes", menus: {} },
    });
    expect(tooLate.status).toBe(409);
    expect(tooLate.body.detail).toMatch(/date to answer here has passed/);
    expect((await call("publicRsvp", "GET", { params: { token: otherToken } })).body.guests[0].rsvp_status).toBe(
      "pending",
    );
    expect((await call("rsvp", "PATCH", { params: { id: String(other.id) }, body: { status: "yes" } })).status).toBe(
      200,
    );
    expect((await call("publicRsvp", "GET", { params: { token: otherToken } })).body).toMatchObject({
      answered: true,
      can_change: false,
    });
  });

  it("gives no RSVP link to the bride, groom or godparents", async () => {
    const table = await call("tables", "POST", { body: { table_type: "wedding_party" } });
    expect(table.status).toBe(200);
    const bride = await addGuest({
      name: "Maria",
      guest_type: "bride",
      guest_side: "none",
      plus_one: true,
      partner: { name: "Andrei", menu_type: "standard" },
    });
    const godparent = await addGuest({ name: "Nas", guest_type: "godparent", guest_side: "both" });
    for (const id of [bride.id, bride.partner_id as number, godparent.id]) {
      const link = await call("rsvpLink", "POST", { params: { id: String(id) } });
      expect(link.status).toBe(422);
      expect(link.body.detail).toBe("The bride, groom and godparents don't need an RSVP link");
    }
    const linked = await call("guests", "GET");
    const holders = (linked.body as Array<{ rsvp_token?: string | null }>).filter((guest) => guest.rsvp_token);
    expect(holders).toEqual([]);

    // A link made before the guest became a godparent stops working.
    const friend = await addGuest({ name: "Vlad" });
    const { token } = (await call("rsvpLink", "POST", { params: { id: String(friend.id) } })).body as { token: string };
    expect((await call("publicRsvp", "GET", { params: { token } })).status).toBe(200);
    const withLink = ((await call("guests", "GET")).body as Array<{ name: string; rsvp_token?: string | null }>).filter(
      (guest) => guest.rsvp_token,
    );
    expect(withLink.map((guest) => guest.name)).toEqual(["Vlad"]);
    const promoted = await call("guest", "PATCH", {
      params: { id: String(friend.id) },
      body: { guest_type: "godparent", guest_side: "both", table_id: table.body.id },
    });
    expect(promoted.status).toBe(200);
    expect((await call("publicRsvp", "GET", { params: { token } })).status).toBe(404);
    expect((await call("publicRsvp", "POST", { params: { token }, body: { status: "no", menus: {} } })).status).toBe(
      404,
    );
    expect((await call("guest", "GET", { params: { id: String(friend.id) } })).body.rsvp_status).toBe("yes");
  });

  it("rejects unknown links and slows down guessing", async () => {
    cookieJar.clear();
    const headers = { "x-forwarded-for": "203.0.113.7" };
    expect((await call("publicRsvp", "GET", { params: { token: "short" }, headers })).status).toBe(404);
    for (let attempt = 1; attempt < 30; attempt++) {
      await call("publicRsvp", "GET", { params: { token: "A".repeat(22) }, headers });
    }
    const blocked = await call("publicRsvp", "GET", { params: { token: "A".repeat(22) }, headers });
    expect(blocked.status).toBe(429);
    // Another network is not affected.
    expect(
      (
        await call("publicRsvp", "GET", {
          params: { token: "A".repeat(22) },
          headers: { "x-forwarded-for": "198.51.100.1" },
        })
      ).status,
    ).toBe(404);
  });
});

describe("login throttling per network", () => {
  it("refuses logins from a network after many failures, even for other accounts", async () => {
    cookieJar.clear();
    const headers = { "x-forwarded-for": "203.0.113.9" };
    for (let attempt = 0; attempt < 20; attempt++) {
      const result = await call("login", "POST", {
        body: { username: `nobody${attempt}`, password: "wrong" },
        headers,
      });
      expect(result.status).toBe(401);
    }
    expect((await call("login", "POST", { body: TEST_USER, headers })).status).toBe(429);
    expect(
      (await call("login", "POST", { body: TEST_USER, headers: { "x-forwarded-for": "198.51.100.2" } })).status,
    ).toBe(200);
  });
});

describe("exports", () => {
  it("downloads the guest list and seating plan as CSV, with formulas defused", async () => {
    const table = await call("tables", "POST", { body: { table_type: "guests", name: "Roses" } });
    await addGuest({ name: '=HYPERLINK("x")', table_id: table.body.id, gift_amount: 200 });
    await addGuest({ name: "Șerban, Jr.", rsvp_status: "yes", table_id: table.body.id });

    const guests = await call("exportGuests", "GET");
    expect(guests.status).toBe(200);
    const lines = (guests.body as string)
      .replace(/^\uFEFF/, "")
      .trim()
      .split("\r\n");
    expect(lines[0]).toBe(
      "Name,Type,Side,RSVP,Menu,Table,Church,City Hall,Plus-one / partner,Children,Children's menus,Phone,Gift (RON),Notes,Guest's message",
    );
    expect(lines).toContain(
      `"'=HYPERLINK(""x"")",friend,bride,Awaiting reply,standard,1 · Roses,,,,,,,200,,`.replace(
        "1 · Roses",
        `${table.body.table_number} · Roses`,
      ),
    );
    expect(lines).toContain(`"Șerban, Jr.",friend,bride,Yes,standard,${table.body.table_number} · Roses,,,,,,,,,`);

    // The gift follows the currency chosen in the app (at the last known rate: nothing is fetched).
    const { getDb } = await import("@/lib/db");
    await (
      await getDb()
    )
      .insertInto("exchange_rates")
      .values({ date: new Date(Date.now() - 4 * 86_400_000).toISOString().slice(0, 10), rate: 5 })
      .execute();
    vi.stubGlobal("fetch", async () => Promise.reject(new Error("offline")));
    const inEuros = ((await call("exportGuests", "GET", { query: "currency=EUR" })).body as string).split("\r\n");
    vi.unstubAllGlobals();
    expect(inEuros[0]).toContain("Gift (EUR)");
    expect(inEuros.find((line) => line.includes("HYPERLINK"))).toContain(",40,,");
    expect((await call("exportGuests", "GET", { query: "currency=USD" })).status).toBe(422);

    const seating = await call("exportSeating", "GET");
    expect((seating.body as string).split("\r\n")).toHaveLength(4); // header, 2 guests, final newline

    cookieJar.clear();
    expect((await call("exportGuests", "GET")).status).toBe(401);
  });
});

describe("backups", () => {
  it("copies every row into a fresh SQLite file and back", async () => {
    const { getDb, createDb, migrateToLatest } = await import("@/lib/db");
    const { copyAllData, countRows } = await import("@/lib/db/copy");
    await addGuest({ name: "Vlad", plus_one: true, partner: { name: "Irina", menu_type: "standard" } });
    await call("tasks", "POST", { body: { title: "Send invitations", done: true } });

    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wedding-backup-"));
    const backup = createDb({ dialect: "sqlite", location: path.join(dir, "backup.db") });
    try {
      await migrateToLatest(backup, "sqlite");
      const db = await getDb();
      await copyAllData(db, backup, "sqlite");
      const counts = await countRows(backup);
      expect(counts).toMatchObject({ users: 2, guests: 2, tasks: 1 });
      expect(counts.audit_log).toBeGreaterThan(0);
      const copied = await backup.selectFrom("guests").selectAll().orderBy("id").execute();
      expect(copied[0].partner_id).toBe(copied[1].id);

      // Restore over changed data.
      await call("tasks", "POST", { body: { title: "Extra" } });
      const { getDialect } = await import("@/lib/db");
      await copyAllData(backup, db, getDialect());
      // Accounts come from the backup, so sessions are gone: sign in again.
      expect((await call("login", "POST", { body: TEST_USER })).status).toBe(200);
      const tasks = (await call("tasks", "GET")).body as Array<Record<string, unknown>>;
      expect(tasks).toEqual([expect.objectContaining({ title: "Send invitations", done: true })]);
    } finally {
      await backup.destroy();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("undo summaries", () => {
  it("say Redid when an undo is undone, without stacking prefixes", () => {
    expect(undoSummary('Deleted attire "Dress"')).toBe('Undid: Deleted attire "Dress"');
    expect(undoSummary('Undid: Deleted attire "Dress"')).toBe('Redid: Deleted attire "Dress"');
    expect(undoSummary('Redid: Deleted attire "Dress"')).toBe('Undid: Deleted attire "Dress"');
  });
});
