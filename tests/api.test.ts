/**
 * API tests. They call the route handlers directly, signed in as a test
 * user, against a throwaway SQLite database (or PostgreSQL when
 * TEST_DATABASE_URL is set; see tests/setup.ts):
 *
 *   pnpm test
 *   TEST_DATABASE_URL=postgres://wedding:<password>@localhost:5432/wedding_planner_test pnpm test
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { call as callRoute, signIn, type Routes } from "./helpers";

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

beforeEach(signIn);

const call = (route: string, method: keyof Routes, options?: Parameters<typeof callRoute>[2]) =>
  callRoute(routes[route], method, options);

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
    expect(created.body).toMatchObject({
      name: "Lake house",
      price_drinks: 120,
      drinks_price_mode: "fixed_per_person",
    });

    const id = String(created.body.id);
    const patched = await call("venue", "PATCH", {
      params: { id },
      body: { price_menu_standard: 350.5, price_menu_child_vegetarian: 120 },
    });
    expect(patched.body).toMatchObject({
      price_menu_standard: 350.5,
      price_menu_child_vegetarian: 120,
      price_drinks: 120,
      drinks_price_mode: "fixed_per_person",
    });

    // The final drinks price can be entered later and cleared again.
    expect(patched.body).toMatchObject({ price_drinks_total: null });
    expect(
      (
        await call("venue", "PATCH", {
          params: { id },
          body: { drinks_price_mode: "average_per_person", price_drinks_total: 9500.5 },
        })
      ).body,
    ).toMatchObject({ price_drinks: 120, price_drinks_total: 9500.5 });
    expect((await call("venue", "PATCH", { params: { id }, body: { price_drinks_total: null } })).body).toMatchObject({
      price_drinks_total: null,
    });

    expect((await call("venue", "PATCH", { params: { id }, body: { name: null } })).status).toBe(422);
    expect((await call("venue", "PATCH", { params: { id }, body: { unknown: 1 } })).status).toBe(422);

    expect((await call("venue", "DELETE", { params: { id } })).body).toEqual({ ok: true });

    // Churches and City Halls list fees one by one; they survive an unrelated edit and can be cleared.
    const fees = [
      { name: "Slujba", amount: 800 },
      { name: "Cor", amount: 250.5 },
    ];
    const church = await call("venues", "POST", { body: { name: "Biserica", venue_type: "church", fees } });
    expect(church.status).toBe(200);
    expect(church.body).toMatchObject({ venue_type: "church", fees });
    expect(church.body).not.toHaveProperty("price");
    const churchId = String(church.body.id);
    expect((await call("venue", "GET", { params: { id: churchId } })).body).toMatchObject({ fees });
    expect(
      (await call("venue", "PATCH", { params: { id: churchId }, body: { address: "Str. Mare 1" } })).body,
    ).toMatchObject({ fees });
    expect((await call("venue", "PATCH", { params: { id: churchId }, body: { fees: [] } })).body).toMatchObject({
      fees: [],
    });
    expect((await call("venue", "PATCH", { params: { id: churchId }, body: { fees: null } })).body).toMatchObject({
      fees: [],
    });
    for (const bad of [
      [{ name: "Slujba", amount: -5 }],
      [{ name: "", amount: 5 }],
      [{ name: "Slujba" }],
      [{ name: "Slujba", amount: 5, extra: 1 }],
      Array.from({ length: 31 }, (_, index) => ({ name: `Taxa ${index}`, amount: 1 })),
    ]) {
      expect((await call("venue", "PATCH", { params: { id: churchId }, body: { fees: bad } })).status).toBe(422);
    }
    // The old single fee field is gone.
    expect((await call("venue", "PATCH", { params: { id: churchId }, body: { price: 5 } })).status).toBe(422);
    // A restaurant lists no fees.
    expect((await call("venues", "POST", { body: { name: "Restaurant" } })).body).toMatchObject({ fees: [] });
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
  it("takes 2 to 15 seats, with a usual size per type, and single special tables", async () => {
    expect((await call("tables", "POST", { body: {} })).body).toMatchObject({ table_type: "guests", capacity: 10 });
    const created = await call("tables", "POST", { body: { table_type: "guests", capacity: 2 } });
    expect(created.body).toMatchObject({ capacity: 2, occupied: 0, available_seats: 2 });
    expect((await call("tables", "POST", { body: { capacity: 15 } })).body).toMatchObject({ capacity: 15 });
    for (const capacity of [1, 16, 10.5]) {
      expect((await call("tables", "POST", { body: { capacity } })).status, String(capacity)).toBe(422);
    }
    expect((await call("tables", "POST", { body: { table_type: "guests_8" } })).status).toBe(422);

    await weddingPartyTable();
    expect((await call("tables", "POST", { body: { table_type: "wedding_party" } })).status).toBe(409);

    const id = String(created.body.id);
    expect((await call("table", "PATCH", { params: { id }, body: { capacity: 13 } })).body).toMatchObject({
      capacity: 13,
    });
    // Keeps its seats when only renamed; a new type alone brings that type's usual size.
    expect((await call("table", "PATCH", { params: { id }, body: { name: "Roses" } })).body).toMatchObject({
      capacity: 13,
    });
    expect((await call("table", "PATCH", { params: { id }, body: { table_type: "parents" } })).body).toMatchObject({
      table_type: "parents",
      capacity: 4,
    });
    expect(
      (await call("table", "PATCH", { params: { id }, body: { table_type: "guests", capacity: 6 } })).body,
    ).toMatchObject({ table_type: "guests", capacity: 6 });
    expect((await call("table", "PATCH", { params: { id }, body: { capacity: 16 } })).status).toBe(422);
  });

  it("seats the couple and godparents at a new wedding party table, and keeps it one while they sit there", async () => {
    const first = await weddingPartyTable();
    const couple = await call("guests", "POST", {
      body: {
        name: "Maria",
        guest_type: "bride",
        guest_side: "none",
        menu_type: "standard",
        plus_one: true,
        partner: { name: "Ion", menu_type: "standard" },
      },
    });
    expect(couple.status).toBe(200);
    expect(
      (
        await call("guests", "POST", {
          body: { name: "Nașa", guest_type: "godparent", guest_side: "bride", menu_type: "standard" },
        })
      ).status,
    ).toBe(200);
    const seatsOf = async () =>
      (await listGuests()).filter((guest) => guest.guest_type !== "friend").map((guest) => guest.table_id);
    expect(await seatsOf()).toEqual([first, first, first]);

    // Deleted, the couple and godparents have no table; a new one seats them at once.
    await call("table", "DELETE", { params: { id: String(first) } });
    expect(await seatsOf()).toEqual([null, null, null]);
    expect((await call("tables", "POST", { body: { table_type: "wedding_party", capacity: 2 } })).status).toBe(409);
    const second = await weddingPartyTable();
    expect(await seatsOf()).toEqual([second, second, second]);
    expect((await call("table", "GET", { params: { id: String(second) } })).body).toMatchObject({
      occupied: 3,
      available_seats: 1,
    });

    // It can't stop being the wedding party table while they sit there.
    expect(
      (await call("table", "PATCH", { params: { id: String(second) }, body: { table_type: "guests" } })).status,
    ).toBe(409);
    // Turning another table into it moves them there.
    await call("table", "DELETE", { params: { id: String(second) } });
    const other = await call("tables", "POST", { body: { table_type: "guests" } });
    expect(
      (
        await call("table", "PATCH", {
          params: { id: String(other.body.id) },
          body: { table_type: "wedding_party", capacity: 5 },
        })
      ).body,
    ).toMatchObject({ occupied: 3 });
    expect(await seatsOf()).toEqual([other.body.id, other.body.id, other.body.id]);
  });

  it("lists the wedding party table first and the parents' table second, even when added last", async () => {
    const friends = (await call("tables", "POST", { body: { name: "Prieteni" } })).body.id;
    const parents = (await call("tables", "POST", { body: { table_type: "parents" } })).body.id;
    const colleagues = (await call("tables", "POST", { body: { name: "Colegi" } })).body.id;
    const wedding = await weddingPartyTable();
    const order = [wedding, parents, friends, colleagues];
    expect(((await call("tables", "GET")).body as Array<{ id: number }>).map((table) => table.id)).toEqual(order);
    expect(((await call("availableTables", "GET")).body as Array<{ id: number }>).map((table) => table.id)).toEqual(
      order,
    );
  });

  it("unassigns guests when their table is deleted", async () => {
    const table = await call("tables", "POST", { body: { table_type: "guests" } });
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
      (
        await call("guests", "POST", {
          body: { name: "Maria", guest_type: "bride", guest_side: "none", menu_type: "standard" },
        })
      ).status,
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
    expect(groom).toMatchObject({
      name: "Andrei",
      partner_id: bride.body.id,
      plus_one: true,
      rsvp_status: "yes",
      table_id: tableId,
    });

    const second = await call("guests", "POST", {
      body: {
        name: "X",
        guest_type: "bride",
        guest_side: "none",
        menu_type: "standard",
        plus_one: true,
        partner: { name: "Y", menu_type: "standard" },
      },
    });
    expect(second.status).toBe(409);

    expect((await call("guestPartner", "DELETE", { params: { id: String(bride.body.id) } })).status).toBe(409);
    expect(
      (await call("guestRsvp", "PATCH", { params: { id: String(bride.body.id) }, body: { status: "no" } })).status,
    ).toBe(422);
  });

  it("seats godparents at the wedding party table", async () => {
    const body = { name: "Nas", guest_type: "godparent", guest_side: "both", menu_type: "standard" };
    const tableId = await weddingPartyTable();
    expect((await call("guests", "POST", { body })).body).toMatchObject({ rsvp_status: "yes", table_id: tableId });
  });

  it("keeps a plus-one aligned with their guest", async () => {
    const table = await call("tables", "POST", { body: { table_type: "guests" } });
    const other = await call("tables", "POST", { body: { table_type: "guests" } });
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
    expect(partner.body).toMatchObject({
      table_id: other.body.id,
      guest_type: "family",
      guest_side: "groom",
      rsvp_status: "no",
      plus_one: false,
    });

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
