/**
 * API tests. They call the route handlers directly against a throwaway
 * SQLite database, or against PostgreSQL when TEST_DATABASE_URL is set:
 *
 *   pnpm test
 *   TEST_DATABASE_URL=postgres://wedding:wedding@localhost:5432/wedding_planner_test pnpm test
 *
 * Every table is emptied before each test, so never point TEST_DATABASE_URL
 * at a database whose data you want to keep.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

const tempDir = fs.mkdtempSync(path.join(os.tmpdir(), "wedding-planner-test-"));
process.env.DATABASE_URL = process.env.TEST_DATABASE_URL || `file:${path.join(tempDir, "test.db")}`;

type Handler = (request: Request, context: { params: Promise<Record<string, string>> }) => Promise<Response>;
type Routes = Partial<Record<"GET" | "POST" | "PATCH" | "DELETE", Handler>>;

let routes: Record<string, Routes>;

beforeAll(async () => {
  routes = {
    guests: await import("@/app/api/v1/guests/route"),
    guest: await import("@/app/api/v1/guests/[id]/route"),
    guestPartner: await import("@/app/api/v1/guests/[id]/partner/route"),
    guestRsvp: await import("@/app/api/v1/guests/[id]/rsvp/route"),
    guestsByName: await import("@/app/api/v1/guests/by-name/[name]/route"),
    guestsByType: await import("@/app/api/v1/guests/by-type/[type]/route"),
    tables: await import("@/app/api/v1/tables/route"),
    table: await import("@/app/api/v1/tables/[id]/route"),
    availableTables: await import("@/app/api/v1/tables/available/route"),
    venues: await import("@/app/api/v1/venues/route"),
    venue: await import("@/app/api/v1/venues/[id]/route"),
    attires: await import("@/app/api/v1/attires/route"),
    attiresByType: await import("@/app/api/v1/attires/by-type/[type]/route"),
  } as Record<string, Routes>;
});

beforeEach(async () => {
  const { getDb } = await import("@/lib/db");
  const db = await getDb();
  await db.updateTable("guests").set({ partner_id: null }).execute();
  for (const table of ["guests", "tables", "venues", "attires", "decorations", "entertainments", "photo_videos"] as const) {
    await db.deleteFrom(table).execute();
  }
});

afterAll(async () => {
  const { getDb } = await import("@/lib/db");
  await (await getDb()).destroy();
  fs.rmSync(tempDir, { recursive: true, force: true });
});

async function call(
  route: string,
  method: keyof Routes,
  options: { body?: unknown; params?: Record<string, string>; query?: string } = {},
) {
  const handler = routes[route][method];
  if (!handler) throw new Error(`${route} has no ${method} handler`);
  const request = new Request(`http://test.local/api${options.query ? `?${options.query}` : ""}`, {
    method,
    headers: { "content-type": "application/json" },
    body: options.body === undefined ? undefined : JSON.stringify(options.body),
  });
  const response = await handler(request, { params: Promise.resolve(options.params ?? {}) });
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  return { status: response.status, body: (await response.json()) as any };
}

async function weddingPartyTable() {
  const { status, body } = await call("tables", "POST", { body: { table_type: "wedding_party" } });
  expect(status).toBe(200);
  return body.id as number;
}

async function listGuests() {
  return (await call("guests", "GET", { query: "limit=1000" })).body as Array<Record<string, unknown>>;
}

describe("simple resources", () => {
  it("creates, reads, updates and deletes a venue", async () => {
    const created = await call("venues", "POST", { body: { name: "Lake house", price_drinks: 120 } });
    expect(created.status).toBe(200);
    expect(created.body).toMatchObject({ name: "Lake house", price_drinks: 120, drinks_price_mode: "fixed_per_person" });

    const id = String(created.body.id);
    const patched = await call("venue", "PATCH", { params: { id }, body: { price_menu_standard: 350.5 } });
    expect(patched.body).toMatchObject({ price_menu_standard: 350.5, price_drinks: 120, drinks_price_mode: "fixed_per_person" });

    expect((await call("venue", "PATCH", { params: { id }, body: { name: null } })).status).toBe(422);
    expect((await call("venue", "PATCH", { params: { id }, body: { unknown: 1 } })).status).toBe(422);

    expect((await call("venue", "DELETE", { params: { id } })).body).toEqual({ ok: true });
    expect((await call("venue", "GET", { params: { id } })).status).toBe(404);
  });

  it("filters by type and validates the type", async () => {
    await call("attires", "POST", { body: { attire_type: "bride", price: 100 } });
    await call("attires", "POST", { body: { attire_type: "groom" } });
    const brides = await call("attiresByType", "GET", { params: { type: "bride" } });
    expect(brides.body).toHaveLength(1);
    expect((await call("attiresByType", "GET", { params: { type: "dog" } })).status).toBe(422);
  });

  it("bounds pagination", async () => {
    expect((await call("attires", "GET", { query: "limit=0" })).status).toBe(422);
    expect((await call("attires", "GET", { query: "offset=-1" })).status).toBe(422);
    expect((await call("attires", "GET", { query: "limit=1001" })).status).toBe(422);
  });
});

describe("tables", () => {
  it("enforces fixed capacities and single special tables", async () => {
    const created = await call("tables", "POST", { body: { table_type: "guests_8" } });
    expect(created.body).toMatchObject({ capacity: 8, occupied: 0, available_seats: 8 });
    expect((await call("tables", "POST", { body: { table_type: "guests_8", capacity: 10 } })).status).toBe(422);

    await weddingPartyTable();
    expect((await call("tables", "POST", { body: { table_type: "wedding_party" } })).status).toBe(409);

    const changed = await call("table", "PATCH", { params: { id: String(created.body.id) }, body: { table_type: "guests_10" } });
    expect(changed.body).toMatchObject({ table_type: "guests_10", capacity: 10 });
  });

  it("unassigns guests when their table is deleted", async () => {
    const table = await call("tables", "POST", { body: { table_type: "guests_10" } });
    const guest = await call("guests", "POST", {
      body: { name: "Ana", guest_type: "friend", guest_side: "bride", menu_type: "standard", table_id: table.body.id },
    });
    expect((await call("availableTables", "GET")).body[0]).toMatchObject({ occupied: 1, available_seats: 9 });

    await call("table", "DELETE", { params: { id: String(table.body.id) } });
    expect((await call("guest", "GET", { params: { id: String(guest.body.id) } })).body.table_id).toBeNull();
  });
});

describe("guests", () => {
  it("creates the couple as a pair at the wedding party table", async () => {
    const tableId = await weddingPartyTable();
    expect(
      (await call("guests", "POST", { body: { name: "Maria", guest_type: "bride", guest_side: "none", menu_type: "standard" } })).status,
    ).toBe(422);

    const bride = await call("guests", "POST", {
      body: {
        name: "Maria",
        guest_type: "bride",
        guest_side: "none",
        menu_type: "standard",
        plus_one: true,
        partner: { name: "Andrei", menu_type: "vegetarian" },
      },
    });
    expect(bride.status).toBe(200);
    expect(bride.body).toMatchObject({ guest_type: "bride", rsvp_status: "yes", table_id: tableId, plus_one: true });

    const groom = (await listGuests()).find((guest) => guest.guest_type === "groom");
    expect(groom).toMatchObject({ name: "Andrei", partner_id: bride.body.id, plus_one: true, rsvp_status: "yes", table_id: tableId });

    const second = await call("guests", "POST", {
      body: { name: "X", guest_type: "bride", guest_side: "none", menu_type: "standard", plus_one: true, partner: { name: "Y", menu_type: "standard" } },
    });
    expect(second.status).toBe(409);

    expect((await call("guestPartner", "DELETE", { params: { id: String(bride.body.id) } })).status).toBe(409);
    expect((await call("guestRsvp", "PATCH", { params: { id: String(bride.body.id) }, body: { status: "no" } })).status).toBe(422);
  });

  it("requires the wedding party table for godparents", async () => {
    const body = { name: "Nas", guest_type: "godparent", guest_side: "both", menu_type: "standard" };
    expect((await call("guests", "POST", { body })).status).toBe(409);
    const tableId = await weddingPartyTable();
    expect((await call("guests", "POST", { body })).body).toMatchObject({ rsvp_status: "yes", table_id: tableId });
  });

  it("keeps a plus-one aligned with their guest", async () => {
    const table = await call("tables", "POST", { body: { table_type: "guests_10" } });
    const other = await call("tables", "POST", { body: { table_type: "guests_8" } });
    const guest = await call("guests", "POST", {
      body: {
        name: "Ioana",
        guest_type: "friend",
        guest_side: "groom",
        menu_type: "standard",
        table_id: table.body.id,
        plus_one: true,
        partner: { name: "Mihai", menu_type: "standard", phone: "+40 712 345 678" },
      },
    });
    const id = String(guest.body.id);
    const partnerId = guest.body.partner_id as number;
    expect(partnerId).toBeTypeOf("number");

    await call("guest", "PATCH", { params: { id }, body: { table_id: other.body.id, guest_type: "family" } });
    await call("guestRsvp", "PATCH", { params: { id }, body: { status: "no" } });
    const partner = await call("guest", "GET", { params: { id: String(partnerId) } });
    expect(partner.body).toMatchObject({ table_id: other.body.id, guest_type: "family", guest_side: "groom", rsvp_status: "no", plus_one: false });

    await call("guestPartner", "DELETE", { params: { id } });
    expect((await call("guest", "GET", { params: { id } })).body).toMatchObject({ partner_id: null, plus_one: false });

    const relinked = await call("guestPartner", "PATCH", { params: { id }, body: { partner_guest_id: partnerId } });
    expect(relinked.body.partner_id).toBe(partnerId);

    await call("guest", "DELETE", { params: { id } });
    expect(await listGuests()).toHaveLength(0);
  });

  it("validates phones, sides and unknown fields", async () => {
    const base = { name: "Dan", guest_type: "friend", guest_side: "bride", menu_type: "standard" };
    expect((await call("guests", "POST", { body: { ...base, phone: "12" } })).status).toBe(422);
    expect((await call("guests", "POST", { body: { ...base, phone: "abc-1234567" } })).status).toBe(422);
    expect((await call("guests", "POST", { body: { ...base, guest_side: "none" } })).status).toBe(422);
    expect((await call("guests", "POST", { body: { ...base, extra: true } })).status).toBe(422);
    expect((await call("guests", "POST", { body: { ...base, table_id: 999 } })).status).toBe(422);
  });

  it("searches names case-insensitively and treats wildcards literally", async () => {
    const base = { guest_type: "friend", guest_side: "bride", menu_type: "standard" };
    await call("guests", "POST", { body: { ...base, name: "Elena Popescu" } });
    await call("guests", "POST", { body: { ...base, name: "100% Fun" } });
    expect((await call("guestsByName", "GET", { params: { name: "popes" } })).body).toHaveLength(1);
    expect((await call("guestsByName", "GET", { params: { name: "%" } })).body).toHaveLength(1);
    expect((await call("guestsByType", "GET", { params: { type: "friend" } })).body).toHaveLength(2);
  });
});
