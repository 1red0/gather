/**
 * Every API route answers, including the lookup and per-type routes the UI
 * doesn't use but the API contract keeps.
 */
import { beforeEach, describe, expect, it } from "vitest";

import { call, ok } from "../support/api";
import { routeNamed, type RouteName } from "../support/routes";
import { signIn } from "../support/accounts";

beforeEach(signIn);

async function addGuest(name: string, extra: Record<string, unknown> = {}) {
  return ok("guests", "POST", {
    body: { name, guest_type: "friend", guest_side: "bride", menu_type: "standard", ...extra },
  });
}

describe("guest lookups", () => {
  it("lists guests by side and by menu, and finds one by exact name", async () => {
    await addGuest("Ana Pop");
    await addGuest("Dan Ionescu", { guest_side: "groom", menu_type: "vegetarian" });

    expect(
      (await ok("guestsBySide", "GET", { params: { side: "groom" } })).map((g: { name: string }) => g.name),
    ).toEqual(["Dan Ionescu"]);
    expect(
      (await ok("guestsByMenu", "GET", { params: { menuType: "standard" } })).map((g: { name: string }) => g.name),
    ).toEqual(["Ana Pop"]);
    expect(await ok("guestsByExactName", "GET", { params: { name: "Dan Ionescu" } })).toMatchObject({
      name: "Dan Ionescu",
    });

    expect((await call("guestsBySide", "GET", { params: { side: "left" } })).status).toBe(422);
    expect((await call("guestsByMenu", "GET", { params: { menuType: "vegan" } })).status).toBe(422);
    expect((await call("guestsByExactName", "GET", { params: { name: "dan" } })).status).toBe(404);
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
    for (const route of ["table", "tableAvailable", "tableGuests", "tableOccupancy"] as const) {
      expect((await call(route, "GET", { params: { id } })).status, route).toBe(404);
    }
    expect((await call("table", "GET", { params: { id: "abc" } })).status).toBe(422);
  });
});

describe("vendor resources", () => {
  const cases: Array<
    [list: RouteName, one: RouteName, byType: RouteName, body: Record<string, unknown>, otherType: string]
  > = [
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
    const response = await (
      await routeNamed("guests")
    ).POST!(new Request("http://test.local/api", { method: "POST", body: "{not json" }), {
      params: Promise.resolve({}),
    });
    expect(response.status).toBe(422);
    expect(await response.json()).toEqual({ detail: "Request body must be valid JSON" });
  });
});
