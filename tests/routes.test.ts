/**
 * Every API route answers, including the lookup and per-type routes the UI
 * doesn't use but the API contract keeps.
 */
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { call as callRoute, signIn, type Routes } from "./helpers";

let routes: Record<string, Routes>;

beforeAll(async () => {
  routes = {
    guests: await import("@/app/api/v1/guests/route"),
    guest: await import("@/app/api/v1/guests/[id]/route"),
    bySide: await import("@/app/api/v1/guests/by-side/[side]/route"),
    byMenu: await import("@/app/api/v1/guests/by-menu-type/[menuType]/route"),
    byExactName: await import("@/app/api/v1/guests/by-exact-name/[name]/route"),
    tables: await import("@/app/api/v1/tables/route"),
    table: await import("@/app/api/v1/tables/[id]/route"),
    tableAvailable: await import("@/app/api/v1/tables/available/[id]/route"),
    tableGuests: await import("@/app/api/v1/tables/guests/[id]/route"),
    tableOccupancy: await import("@/app/api/v1/tables/occupancy/[id]/route"),
    entertainments: await import("@/app/api/v1/entertainments/route"),
    entertainment: await import("@/app/api/v1/entertainments/[id]/route"),
    entertainmentsByType: await import("@/app/api/v1/entertainments/by-type/[type]/route"),
    photoVideos: await import("@/app/api/v1/photo-videos/route"),
    photoVideo: await import("@/app/api/v1/photo-videos/[id]/route"),
    photoVideosByType: await import("@/app/api/v1/photo-videos/by-type/[type]/route"),
    decorations: await import("@/app/api/v1/decorations/route"),
    decoration: await import("@/app/api/v1/decorations/[id]/route"),
    decorationsByType: await import("@/app/api/v1/decorations/by-type/[type]/route"),
    attires: await import("@/app/api/v1/attires/route"),
    attire: await import("@/app/api/v1/attires/[id]/route"),
    tasks: await import("@/app/api/v1/tasks/route"),
    task: await import("@/app/api/v1/tasks/[id]/route"),
    otherExpenses: await import("@/app/api/v1/other-expenses/route"),
    otherExpense: await import("@/app/api/v1/other-expenses/[id]/route"),
  } as Record<string, Routes>;
});

beforeEach(signIn);

const call = (route: string, method: keyof Routes, options?: Parameters<typeof callRoute>[2]) =>
  callRoute(routes[route], method, options);

async function ok(route: string, method: keyof Routes, options?: Parameters<typeof callRoute>[2]) {
  const result = await call(route, method, options);
  expect(result.status, `${method} ${route}: ${JSON.stringify(result.body)}`).toBe(200);
  return result.body;
}

async function addGuest(name: string, extra: Record<string, unknown> = {}) {
  return ok("guests", "POST", {
    body: { name, guest_type: "friend", guest_side: "bride", menu_type: "standard", ...extra },
  });
}

describe("guest lookups", () => {
  it("lists guests by side and by menu, and finds one by exact name", async () => {
    await addGuest("Ana Pop");
    await addGuest("Dan Ionescu", { guest_side: "groom", menu_type: "vegetarian" });

    expect((await ok("bySide", "GET", { params: { side: "groom" } })).map((g: { name: string }) => g.name)).toEqual([
      "Dan Ionescu",
    ]);
    expect(
      (await ok("byMenu", "GET", { params: { menuType: "standard" } })).map((g: { name: string }) => g.name),
    ).toEqual(["Ana Pop"]);
    expect(await ok("byExactName", "GET", { params: { name: "Dan Ionescu" } })).toMatchObject({ name: "Dan Ionescu" });

    expect((await call("bySide", "GET", { params: { side: "left" } })).status).toBe(422);
    expect((await call("byMenu", "GET", { params: { menuType: "vegan" } })).status).toBe(422);
    expect((await call("byExactName", "GET", { params: { name: "dan" } })).status).toBe(404);
  });
});

describe("one table", () => {
  it("is read, renamed, checked for free seats, listed and deleted", async () => {
    const table = await ok("tables", "POST", { body: { table_type: "guests", name: "Friends" } });
    const id = String(table.id);
    expect(await ok("table", "GET", { params: { id } })).toMatchObject({ id: table.id, capacity: 10, name: "Friends" });
    expect(await ok("tableAvailable", "GET", { params: { id } })).toBe(true);

    for (let n = 1; n <= 10; n++) await addGuest(`Guest Number${n}`, { table_id: table.id });
    expect(await ok("tableAvailable", "GET", { params: { id } })).toBe(false);
    expect(await ok("tableGuests", "GET", { params: { id }, query: "limit=4" })).toHaveLength(4);
    expect(await ok("tableGuests", "GET", { params: { id }, query: "offset=8" })).toHaveLength(2);

    // Smaller than its guests: refused.
    expect((await call("table", "PATCH", { params: { id }, body: { capacity: 9 } })).status).toBe(409);
    expect((await call("table", "PATCH", { params: { id }, body: { table_type: null } })).status).toBe(422);
    expect((await call("table", "PATCH", { params: { id }, body: { capacity: 16 } })).status).toBe(422);
    expect(await ok("table", "PATCH", { params: { id }, body: { name: "", notes: "Near the stage" } })).toMatchObject({
      name: null,
      notes: "Near the stage",
    });
    expect(await ok("table", "PATCH", { params: { id }, body: { table_type: "guests", capacity: 10 } })).toMatchObject({
      capacity: 10,
    });

    expect(await ok("table", "DELETE", { params: { id } })).toEqual({ ok: true });
    for (const route of ["table", "tableAvailable", "tableGuests", "tableOccupancy"]) {
      expect((await call(route, "GET", { params: { id } })).status, route).toBe(404);
    }
    expect((await call("table", "GET", { params: { id: "abc" } })).status).toBe(422);
  });
});

describe("vendor resources", () => {
  const cases: Array<[list: string, one: string, byType: string, body: Record<string, unknown>, otherType: string]> = [
    [
      "entertainments",
      "entertainment",
      "entertainmentsByType",
      { type: "music", description: "Band", price: 5000 },
      "objects",
    ],
    [
      "photoVideos",
      "photoVideo",
      "photoVideosByType",
      { type: "photography", description: "Studio", price: 3000, contact_email: "foto@example.com" },
      "videography",
    ],
    [
      "decorations",
      "decoration",
      "decorationsByType",
      { name: "Roses", decoration_type: "flowers", quantity: 20, price: 800 },
      "lighting",
    ],
  ];

  for (const [list, one, byType, body, otherType] of cases) {
    it(`${list}: create, read, filter by type, update, delete`, async () => {
      const created = await ok(list, "POST", { body });
      const id = String(created.id);
      expect(await ok(one, "GET", { params: { id } })).toMatchObject(body);
      expect(await ok(list, "GET")).toHaveLength(1);
      expect(await ok(byType, "GET", { params: { type: String(body.type ?? body.decoration_type) } })).toHaveLength(1);
      expect(await ok(byType, "GET", { params: { type: otherType } })).toHaveLength(0);
      expect((await call(byType, "GET", { params: { type: "nonsense" } })).status).toBe(422);

      expect(
        await ok(one, "PATCH", {
          params: { id },
          body: { price: 100, payments: [{ paid_on: "2026-12-01", amount: 50, currency: "RON" }] },
        }),
      ).toMatchObject({ price: 100, payments: [{ amount: 50 }] });
      expect((await call(one, "PATCH", { params: { id }, body: { unknown: 1 } })).status).toBe(422);
      expect(await ok(one, "DELETE", { params: { id } })).toEqual({ ok: true });
      expect((await call(one, "GET", { params: { id } })).status).toBe(404);
      expect((await call(one, "DELETE", { params: { id } })).status).toBe(404);
    });
  }

  it("attires, tasks and other expenses: update and delete one", async () => {
    for (const [list, one, body] of [
      ["attires", "attire", { attire_type: "bride", description: "Dress", price: 4000 }],
      ["tasks", "task", { title: "Book the band", due_date: "2027-03-01" }],
      ["otherExpenses", "otherExpense", { name: "Rings", price: 2500 }],
    ] as const) {
      const created = await ok(list, "POST", { body });
      const id = String(created.id);
      expect(await ok(one, "GET", { params: { id } })).toMatchObject(body);
      expect(await ok(one, "PATCH", { params: { id }, body: { notes: "Checked" } })).toMatchObject({
        notes: "Checked",
      });
      expect(await ok(one, "DELETE", { params: { id } })).toEqual({ ok: true });
      expect((await call(one, "GET", { params: { id } })).status, list).toBe(404);
    }
  });
});

describe("guest edits that are refused", () => {
  it("rejects bad ids, missing guests and invalid JSON", async () => {
    expect((await call("guest", "GET", { params: { id: "-1" } })).status).toBe(422);
    expect((await call("guest", "GET", { params: { id: "999999" } })).status).toBe(404);
    const response = await (routes.guests.POST as NonNullable<Routes["POST"]>)(
      new Request("http://test.local/api", { method: "POST", body: "{not json" }),
      { params: Promise.resolve({}) },
    );
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ detail: "Request body must be valid JSON" });
  });
});
