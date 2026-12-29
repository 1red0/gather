/** Private notes on guests, tables, venues and vendors: kept for the couple, never shown to guests. */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { call as callRoute, signIn, type Routes } from "./helpers";

let routes: Record<string, Routes>;

beforeAll(async () => {
  routes = {
    guests: await import("@/app/api/v1/guests/route"),
    guest: await import("@/app/api/v1/guests/[id]/route"),
    tables: await import("@/app/api/v1/tables/route"),
    table: await import("@/app/api/v1/tables/[id]/route"),
    venues: await import("@/app/api/v1/venues/route"),
    venue: await import("@/app/api/v1/venues/[id]/route"),
    decorations: await import("@/app/api/v1/decorations/route"),
    decoration: await import("@/app/api/v1/decorations/[id]/route"),
    event: await import("@/app/api/v1/event/route"),
    rsvpLink: await import("@/app/api/v1/guests/[id]/rsvp-link/route"),
    publicRsvp: await import("@/app/api/rsvp/[token]/route"),
    history: await import("@/app/api/v1/history/route"),
    undo: await import("@/app/api/v1/history/[id]/undo/route"),
    exportGuests: await import("@/app/api/v1/export/guests/route"),
  } as Record<string, Routes>;
});

beforeEach(signIn);

const call = (route: string, method: keyof Routes, options?: Parameters<typeof callRoute>[2]) =>
  callRoute(routes[route], method, options);

type Rec = Record<string, unknown> & { id: number };

const NOTE = "Allergic to nuts. Sit far from the speakers.";

async function created(route: string, body: Record<string, unknown>): Promise<Rec> {
  const result = await call(route, "POST", { body });
  expect(result.status, JSON.stringify(result.body)).toBe(200);
  return result.body;
}

describe("private notes", () => {
  it("are saved on guests, kept on unrelated edits, cleared with an empty value and undone", async () => {
    const ana = await created("guests", {
      name: "Ana Pop",
      guest_side: "bride",
      guest_type: "friend",
      menu_type: "standard",
      notes: `  ${NOTE}  `,
    });
    expect(ana.notes).toBe(NOTE);
    const patch = (body: Record<string, unknown>) => call("guest", "PATCH", { params: { id: String(ana.id) }, body });

    expect((await patch({ menu_type: "vegetarian" })).body).toMatchObject({ notes: NOTE, menu_type: "vegetarian" });
    expect((await patch({ notes: "Call her mother first" })).body).toMatchObject({ notes: "Call her mother first" });
    expect((await patch({ notes: "   " })).body).toMatchObject({ notes: null });

    const [entry] = (await call("history", "GET", { query: "limit=1" })).body as Rec[];
    expect((await call("undo", "POST", { params: { id: String(entry.id) } })).status).toBe(200);
    expect((await call("guest", "GET", { params: { id: String(ana.id) } })).body).toMatchObject({
      notes: "Call her mother first",
    });

    expect((await patch({ notes: "x".repeat(5001) })).status).toBe(422);
  });

  it("are saved on tables, venues and vendors", async () => {
    const table = await created("tables", { table_type: "guests", notes: "Near the dance floor" });
    expect(table.notes).toBe("Near the dance floor");
    const renamed = await call("table", "PATCH", { params: { id: String(table.id) }, body: { name: "Roses" } });
    expect(renamed.body).toMatchObject({ name: "Roses", notes: "Near the dance floor" });
    expect(
      (await call("table", "PATCH", { params: { id: String(table.id) }, body: { notes: null } })).body,
    ).toMatchObject({ notes: null });

    const venue = await created("venues", { name: "Grand Hall", notes: "Ask about the parking" });
    expect(venue.notes).toBe("Ask about the parking");
    const updated = await call("venue", "PATCH", { params: { id: String(venue.id) }, body: { capacity: 200 } });
    expect(updated.body).toMatchObject({ capacity: 200, notes: "Ask about the parking" });

    const flowers = await created("decorations", {
      name: "Peonies",
      decoration_type: "flowers",
      notes: "Florist prefers WhatsApp",
    });
    expect(flowers.notes).toBe("Florist prefers WhatsApp");
  });

  it("never reach a guest's RSVP link, and are in the guest CSV", async () => {
    const venue = await created("venues", { name: "Grand Hall", address: "Main St 1", notes: "Secret venue note" });
    const event = await call("event", "PUT", {
      body: {
        event_date: "2027-09-11",
        event_time: "17:00",
        venue_id: venue.id,
        church_venue_id: null,
        church_date: null,
        church_time: null,
        city_hall_venue_id: null,
        city_hall_date: null,
        city_hall_time: null,
      },
    });
    expect(event.status, JSON.stringify(event.body)).toBe(200);
    const table = await created("tables", { table_type: "guests", notes: "Secret table note" });
    const dan = await created("guests", {
      name: "Dan Ion",
      guest_side: "groom",
      guest_type: "friend",
      menu_type: "standard",
      table_id: table.id,
      notes: "Secret guest note",
    });

    const { token } = (await call("rsvpLink", "POST", { params: { id: String(dan.id) } })).body as { token: string };
    const invitation = await call("publicRsvp", "GET", { params: { token } });
    expect(invitation.status).toBe(200);
    expect(JSON.stringify(invitation.body)).toContain("Grand Hall");
    expect(JSON.stringify(invitation.body)).not.toMatch(/Secret|notes/);

    const answered = await call("publicRsvp", "POST", { params: { token }, body: { status: "yes", menus: {} } });
    expect(answered.status, JSON.stringify(answered.body)).toBe(200);
    expect(JSON.stringify(answered.body)).not.toMatch(/Secret|notes/);

    const csv = await routes.exportGuests.GET!(new Request("http://localhost/api/v1/export/guests"), {
      params: Promise.resolve({}),
    });
    expect(await csv.text()).toContain("Secret guest note");
  });
});
