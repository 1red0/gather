/**
 * View-only accounts (the godparents'): they can open every page and export,
 * but every change is refused on the server, whatever route it comes from.
 */
import { beforeEach, describe, expect, it } from "vitest";

import { createUser } from "@/server/auth/new-accounts";
import { listUsers, setRole } from "@/server/auth/memberships";
import { getDb } from "@/server/db";

import { call, ok, cookieJar, type Method, type CallOptions } from "../support/api";
import type { RouteName } from "../support/routes";
import { TEST_EVENT_ID, TEST_USER, signIn } from "../support/accounts";

const EVENT = {
  event_date: "2027-06-12",
  event_time: "17:00",
  church_venue_id: null,
  church_date: null,
  church_time: null,
  city_hall_venue_id: null,
  city_hall_date: null,
  city_hall_time: null,
};

const VIEWER = { username: "nasii", password: "godparents password" };

/** Everything the planner holds, to check that a refused change left no trace. */
async function everything() {
  const db = await getDb();
  const out: Record<string, unknown[]> = {};
  for (const table of [
    "guests",
    "tables",
    "venues",
    "tasks",
    "attires",
    "other_expenses",
    "event_details",
    "audit_log",
  ] as const) {
    out[table] = await db.selectFrom(table).selectAll().orderBy("id").execute();
  }
  return out;
}

/** The couple's planner, filled in by an editor; then the godparents sign in. */
async function seedAndSignInViewer() {
  await signIn();
  const venue = await ok("venues", "POST", { body: { name: "Lake house", venue_type: "restaurant" } });
  const table = await ok("tables", "POST", { body: { table_type: "guests" } });
  const guest = await ok("guests", "POST", {
    body: { name: "Ana Pop", guest_type: "friend", guest_side: "bride", menu_type: "standard", table_id: table.id },
  });
  const loner = await ok("guests", "POST", {
    body: { name: "Dan Ionescu", guest_type: "friend", guest_side: "groom", menu_type: "standard" },
  });
  const task = await ok("tasks", "POST", { body: { title: "Book the band" } });
  await ok("event", "PUT", { body: { ...EVENT, venue_id: venue.id } });
  const history = await ok("history", "GET", { query: "offset=0&limit=1" });

  cookieJar.clear();
  await createUser(await getDb(), VIEWER.username, VIEWER.password, { role: "viewer" });
  await ok("login", "POST", { body: VIEWER });
  return { venue, table, guest, loner, task, entry: history[0] };
}

describe("view-only account", () => {
  beforeEach(() => cookieJar.clear());

  it("signs in and is reported as a viewer", async () => {
    await seedAndSignInViewer();
    expect((await call("me", "GET")).body).toEqual({
      id: expect.any(Number),
      username: VIEWER.username,
      email: null,
      role: "viewer",
      receipts: "none",
      budget: "see",
      wedding: { id: TEST_EVENT_ID, name: "Nunta", cancelled_at: null },
      weddings: 1,
      ask: TEST_USER.username,
    });
  });

  it("is told to ask nobody when no admin can sign in", async () => {
    await seedAndSignInViewer();
    const db = await getDb();
    await db.updateTable("users").set({ blocked_at: Date.now() }).where("username", "!=", VIEWER.username).execute();
    expect((await call("me", "GET")).body).toMatchObject({ ask: null });
  });

  it("sees every page's data and can download every export", async () => {
    const { guest, table } = await seedAndSignInViewer();
    const before = await everything();

    expect((await ok("guests", "GET")).map((item: { name: string }) => item.name)).toContain("Ana Pop");
    await ok("guest", "GET", { params: { id: String(guest.id) } });
    await ok("tables", "GET");
    await ok("table", "GET", { params: { id: String(table.id) } });
    await ok("venues", "GET");
    await ok("tasks", "GET");
    await ok("attires", "GET");
    await ok("otherExpenses", "GET");
    await ok("event", "GET");
    await ok("palette", "GET");
    await ok("look", "GET");
    await ok("lettering", "GET");
    await ok("material", "GET");
    await ok("budget", "GET");
    await ok("overview", "GET");
    expect((await ok("history", "GET")).length).toBeGreaterThan(0);
    expect(await ok("exportGuests", "GET")).toContain("Ana Pop");
    expect(await ok("exportSeating", "GET")).toContain("Ana Pop");
    await ok("exportChildren", "GET");

    // Looking around changes nothing.
    expect(await everything()).toEqual(before);
  });

  it("is refused every change, and nothing is written", async () => {
    const { venue, table, guest, loner, task, entry } = await seedAndSignInViewer();
    const before = await everything();
    const id = (value: { id: number }) => ({ id: String(value.id) });

    const attempts: Array<[string, RouteName, Method, CallOptions]> = [
      [
        "add guest",
        "guests",
        "POST",
        { body: { name: "Mara", guest_type: "friend", guest_side: "bride", menu_type: "standard" } },
      ],
      ["edit guest", "guest", "PATCH", { params: id(guest), body: { name: "Changed" } }],
      ["delete guest", "guest", "DELETE", { params: id(guest) }],
      ["change RSVP", "guestRsvp", "PATCH", { params: id(guest), body: { status: "no" } }],
      ["create RSVP link", "rsvpLink", "POST", { params: id(guest) }],
      ["pair guests", "guestPartner", "PATCH", { params: id(guest), body: { partner_guest_id: loner.id } }],
      ["unpair guest", "guestPartner", "DELETE", { params: id(guest) }],
      ["add table", "tables", "POST", { body: { table_type: "guests" } }],
      ["edit table", "table", "PATCH", { params: id(table), body: { name: "Changed" } }],
      ["delete table", "table", "DELETE", { params: id(table) }],
      ["add venue", "venues", "POST", { body: { name: "Other place" } }],
      ["edit venue", "venue", "PATCH", { params: id(venue), body: { name: "Changed" } }],
      ["delete venue", "venue", "DELETE", { params: id(venue) }],
      ["tick task", "task", "PATCH", { params: id(task), body: { done: true } }],
      ["delete task", "task", "DELETE", { params: id(task) }],
      ["edit event", "event", "PUT", { body: { ...EVENT, venue_id: venue.id, event_date: "2027-07-01" } }],
      ["change the app's look", "look", "PUT", { body: { look: "plain" } }],
      ["change the title lettering", "lettering", "PUT", { body: { lettering: "script" } }],
      ["change the app's material", "material", "PUT", { body: { material: "watercolour" } }],
      ["set the budget", "budget", "PUT", { body: { amount: 1000, currency: "RON" } }],
      ["change the wedding colours", "palette", "PUT", { body: { palette: "blue" } }],
      ["ceremony guests", "ceremonyGuests", "PUT", { body: { ceremony: "church", guest_ids: [guest.id] } }],
      ["undo", "undo", "POST", { params: id(entry) }],
    ];
    for (const [what, route, method, options] of attempts) {
      const result = await call(route, method, options);
      expect(result.status, `${what}: ${JSON.stringify(result.body)}`).toBe(403);
      expect(result.body.detail).toBe("This account can only view the plan");
    }
    expect(await everything()).toEqual(before);
  });

  it("can sign out", async () => {
    await seedAndSignInViewer();
    await ok("logout", "POST");
    expect((await call("me", "GET")).status).toBe(401);
  });

  it("can be given full access, and taken back to view-only", async () => {
    await seedAndSignInViewer();
    const db = await getDb();
    await setRole(db, VIEWER.username, "editor");
    await ok("tasks", "POST", { body: { title: "Allowed now" } });
    await setRole(db, VIEWER.username, "viewer");
    expect((await call("tasks", "POST", { body: { title: "Refused again" } })).status).toBe(403);
    expect((await listUsers(db)).map((user) => [user.username, user.role])).toEqual([
      ["nasii", "viewer"],
      ["tester", "admin"],
    ]);
    await expect(setRole(db, "nobody", "viewer")).rejects.toThrow(/not found/);
    await expect(setRole(db, VIEWER.username, "owner" as "viewer")).rejects.toThrow(/Role must be/);
  });
});
