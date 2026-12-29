/**
 * View-only accounts (the godparents'): they can open every page and export,
 * but every change is refused on the server, whatever route it comes from.
 */
import { beforeEach, describe, expect, it } from "vitest";

import { createUser } from "@/server/auth/new-accounts";
import { listUsers, setRole } from "@/server/auth/memberships";
import { getDb } from "@/server/db";

import { TEST_EVENT_ID, call, cookieJar, signIn, type Routes } from "./helpers";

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

const r = async () => ({
  login: (await import("@/app/api/auth/login/route")) as Routes,
  logout: (await import("@/app/api/auth/logout/route")) as Routes,
  me: (await import("@/app/api/auth/me/route")) as Routes,
  guests: (await import("@/app/api/v1/guests/route")) as Routes,
  guest: (await import("@/app/api/v1/guests/[id]/route")) as Routes,
  guestRsvp: (await import("@/app/api/v1/guests/[id]/rsvp/route")) as Routes,
  guestLink: (await import("@/app/api/v1/guests/[id]/rsvp-link/route")) as Routes,
  guestPartner: (await import("@/app/api/v1/guests/[id]/partner/route")) as Routes,
  tables: (await import("@/app/api/v1/tables/route")) as Routes,
  table: (await import("@/app/api/v1/tables/[id]/route")) as Routes,
  venues: (await import("@/app/api/v1/venues/route")) as Routes,
  venue: (await import("@/app/api/v1/venues/[id]/route")) as Routes,
  tasks: (await import("@/app/api/v1/tasks/route")) as Routes,
  task: (await import("@/app/api/v1/tasks/[id]/route")) as Routes,
  attires: (await import("@/app/api/v1/attires/route")) as Routes,
  otherExpenses: (await import("@/app/api/v1/other-expenses/route")) as Routes,
  event: (await import("@/app/api/v1/event/route")) as Routes,
  palette: (await import("@/app/api/v1/palette/route")) as Routes,
  look: (await import("@/app/api/v1/look/route")) as Routes,
  lettering: (await import("@/app/api/v1/lettering/route")) as Routes,
  material: (await import("@/app/api/v1/material/route")) as Routes,
  budget: (await import("@/app/api/v1/budget/route")) as Routes,
  ceremonyGuests: (await import("@/app/api/v1/event/ceremony-guests/route")) as Routes,
  history: (await import("@/app/api/v1/history/route")) as Routes,
  undo: (await import("@/app/api/v1/history/[id]/undo/route")) as Routes,
  overview: (await import("@/app/api/v1/overview/route")) as Routes,
  exportGuests: (await import("@/app/api/v1/export/guests/route")) as Routes,
  exportSeating: (await import("@/app/api/v1/export/seating/route")) as Routes,
  exportChildren: (await import("@/app/api/v1/export/children/route")) as Routes,
});

async function ok(routes: Routes, method: keyof Routes, options?: Parameters<typeof call>[2]) {
  const result = await call(routes, method, options);
  expect(result.status, `${method}: ${JSON.stringify(result.body)}`).toBe(200);
  return result.body;
}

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
  const routes = await r();
  await signIn();
  const venue = await ok(routes.venues, "POST", { body: { name: "Lake house", venue_type: "restaurant" } });
  const table = await ok(routes.tables, "POST", { body: { table_type: "guests" } });
  const guest = await ok(routes.guests, "POST", {
    body: { name: "Ana Pop", guest_type: "friend", guest_side: "bride", menu_type: "standard", table_id: table.id },
  });
  const loner = await ok(routes.guests, "POST", {
    body: { name: "Dan Ionescu", guest_type: "friend", guest_side: "groom", menu_type: "standard" },
  });
  const task = await ok(routes.tasks, "POST", { body: { title: "Book the band" } });
  await ok(routes.event, "PUT", { body: { ...EVENT, venue_id: venue.id } });
  const history = await ok(routes.history, "GET", { query: "offset=0&limit=1" });

  cookieJar.clear();
  await createUser(await getDb(), VIEWER.username, VIEWER.password, { role: "viewer" });
  await ok(routes.login, "POST", { body: VIEWER });
  return { routes, venue, table, guest, loner, task, entry: history[0] };
}

describe("view-only account", () => {
  beforeEach(() => cookieJar.clear());

  it("signs in and is reported as a viewer", async () => {
    const { routes } = await seedAndSignInViewer();
    expect((await call(routes.me, "GET")).body).toEqual({
      id: expect.any(Number),
      username: VIEWER.username,
      email: null,
      role: "viewer",
      receipts: "none",
      wedding: { id: TEST_EVENT_ID, name: "Nunta" },
      weddings: 1,
    });
  });

  it("sees every page's data and can download every export", async () => {
    const { routes, guest, table } = await seedAndSignInViewer();
    const before = await everything();

    expect((await ok(routes.guests, "GET")).map((item: { name: string }) => item.name)).toContain("Ana Pop");
    await ok(routes.guest, "GET", { params: { id: String(guest.id) } });
    await ok(routes.tables, "GET");
    await ok(routes.table, "GET", { params: { id: String(table.id) } });
    await ok(routes.venues, "GET");
    await ok(routes.tasks, "GET");
    await ok(routes.attires, "GET");
    await ok(routes.otherExpenses, "GET");
    await ok(routes.event, "GET");
    await ok(routes.palette, "GET");
    await ok(routes.look, "GET");
    await ok(routes.lettering, "GET");
    await ok(routes.material, "GET");
    await ok(routes.budget, "GET");
    await ok(routes.overview, "GET");
    expect((await ok(routes.history, "GET")).length).toBeGreaterThan(0);
    expect(await ok(routes.exportGuests, "GET")).toContain("Ana Pop");
    expect(await ok(routes.exportSeating, "GET")).toContain("Ana Pop");
    await ok(routes.exportChildren, "GET");

    // Looking around changes nothing.
    expect(await everything()).toEqual(before);
  });

  it("is refused every change, and nothing is written", async () => {
    const { routes, venue, table, guest, loner, task, entry } = await seedAndSignInViewer();
    const before = await everything();
    const id = (value: { id: number }) => ({ id: String(value.id) });

    const attempts: Array<[string, Routes, keyof Routes, Parameters<typeof call>[2]]> = [
      [
        "add guest",
        routes.guests,
        "POST",
        { body: { name: "Mara", guest_type: "friend", guest_side: "bride", menu_type: "standard" } },
      ],
      ["edit guest", routes.guest, "PATCH", { params: id(guest), body: { name: "Changed" } }],
      ["delete guest", routes.guest, "DELETE", { params: id(guest) }],
      ["change RSVP", routes.guestRsvp, "PATCH", { params: id(guest), body: { status: "no" } }],
      ["create RSVP link", routes.guestLink, "POST", { params: id(guest) }],
      ["pair guests", routes.guestPartner, "PATCH", { params: id(guest), body: { partner_guest_id: loner.id } }],
      ["unpair guest", routes.guestPartner, "DELETE", { params: id(guest) }],
      ["add table", routes.tables, "POST", { body: { table_type: "guests" } }],
      ["edit table", routes.table, "PATCH", { params: id(table), body: { name: "Changed" } }],
      ["delete table", routes.table, "DELETE", { params: id(table) }],
      ["add venue", routes.venues, "POST", { body: { name: "Other place" } }],
      ["edit venue", routes.venue, "PATCH", { params: id(venue), body: { name: "Changed" } }],
      ["delete venue", routes.venue, "DELETE", { params: id(venue) }],
      ["tick task", routes.task, "PATCH", { params: id(task), body: { done: true } }],
      ["delete task", routes.task, "DELETE", { params: id(task) }],
      ["edit event", routes.event, "PUT", { body: { ...EVENT, venue_id: venue.id, event_date: "2027-07-01" } }],
      ["change the app's look", routes.look, "PUT", { body: { look: "plain" } }],
      ["change the title lettering", routes.lettering, "PUT", { body: { lettering: "script" } }],
      ["change the app's material", routes.material, "PUT", { body: { material: "watercolour" } }],
      ["set the budget", routes.budget, "PUT", { body: { amount: 1000, currency: "RON" } }],
      ["change the wedding colours", routes.palette, "PUT", { body: { palette: "blue" } }],
      ["ceremony guests", routes.ceremonyGuests, "PUT", { body: { ceremony: "church", guest_ids: [guest.id] } }],
      ["undo", routes.undo, "POST", { params: id(entry) }],
    ];
    for (const [what, route, method, options] of attempts) {
      const result = await call(route, method, options);
      expect(result.status, `${what}: ${JSON.stringify(result.body)}`).toBe(403);
      expect(result.body.detail).toBe("This account can only view the plan");
    }
    expect(await everything()).toEqual(before);
  });

  it("can sign out", async () => {
    const { routes } = await seedAndSignInViewer();
    await ok(routes.logout, "POST");
    expect((await call(routes.me, "GET")).status).toBe(401);
  });

  it("can be given full access, and taken back to view-only", async () => {
    const { routes } = await seedAndSignInViewer();
    const db = await getDb();
    await setRole(db, VIEWER.username, "editor");
    await ok(routes.tasks, "POST", { body: { title: "Allowed now" } });
    await setRole(db, VIEWER.username, "viewer");
    expect((await call(routes.tasks, "POST", { body: { title: "Refused again" } })).status).toBe(403);
    expect((await listUsers(db)).map((user) => [user.username, user.role])).toEqual([
      ["nasii", "viewer"],
      ["tester", "admin"],
    ]);
    await expect(setRole(db, "nobody", "viewer")).rejects.toThrow(/not found/);
    await expect(setRole(db, VIEWER.username, "owner" as "viewer")).rejects.toThrow(/Role must be/);
  });
});
