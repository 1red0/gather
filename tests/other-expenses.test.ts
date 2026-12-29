/**
 * Other expenses (costs outside the vendor categories) and venue fees:
 * the API, the change history with undo, the overview, backups, and the
 * migration that turns a venue's old single fee into its first fee.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { Migrator } from "kysely/migration";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { call as callRoute, signIn, type Routes } from "./helpers";

let routes: Record<string, Routes>;

beforeAll(async () => {
  routes = {
    expenses: await import("@/app/api/v1/other-expenses/route"),
    expense: await import("@/app/api/v1/other-expenses/[id]/route"),
    venues: await import("@/app/api/v1/venues/route"),
    venue: await import("@/app/api/v1/venues/[id]/route"),
    history: await import("@/app/api/v1/history/route"),
    undo: await import("@/app/api/v1/history/[id]/undo/route"),
    overview: await import("@/app/api/v1/overview/route"),
  } as Record<string, Routes>;
});

beforeEach(signIn);

const call = (name: string, method: "GET" | "POST" | "PATCH" | "DELETE", options?: Parameters<typeof callRoute>[2]) =>
  callRoute(routes[name], method, options);
const history = async () =>
  (await call("history", "GET")).body as Array<{ id: number; summary: string; entity: string }>;

describe("other expenses", () => {
  it("are created, listed, edited and deleted like any vendor, with payments", async () => {
    const payment = (amount: number) => ({ paid_on: "2026-12-01", amount, currency: "RON" });
    const created = await call("expenses", "POST", {
      body: {
        name: "Verighete",
        description: "Aur alb",
        price: 2400,
        payments: [payment(1000)],
        due_date: "2027-03-01",
        notes: "Comandate",
      },
    });
    expect(created.status).toBe(200);
    expect(created.body).toMatchObject({
      name: "Verighete",
      price: 2400,
      payments: [payment(1000)],
      due_date: "2027-03-01",
    });
    const id = String(created.body.id);

    expect((await call("expenses", "GET")).body).toEqual([expect.objectContaining({ name: "Verighete" })]);
    expect(
      (await call("expense", "PATCH", { params: { id }, body: { payments: [payment(2400)] } })).body,
    ).toMatchObject({ price: 2400, payments: [payment(2400)] });

    // The name is optional for a category that says what it is: the category names the expense.
    expect((await call("expenses", "POST", { body: { category: "rings", price: 5 } })).body).toMatchObject({
      name: "",
      category: "rings",
    });
    expect((await call("expenses", "POST", { body: { name: "X", price: -1 } })).status).toBe(422);
    expect((await call("expense", "PATCH", { params: { id }, body: { unknown: 1 } })).status).toBe(422);

    expect((await call("expense", "DELETE", { params: { id } })).body).toEqual({ ok: true });
    expect((await call("expense", "GET", { params: { id } })).status).toBe(404);
  });

  it('need details in the "other" category, which says nothing by itself', async () => {
    const refused = {
      status: 422,
      body: { detail: 'name: Fill in the details of an expense in the "Other" category' },
    };
    expect(await call("expenses", "POST", { body: { category: "other", price: 5 } })).toMatchObject(refused);
    expect(await call("expenses", "POST", { body: { name: "  " } })).toMatchObject(refused);
    // The description stays optional.
    const other = await call("expenses", "POST", { body: { category: "other", name: "Artificii" } });
    expect(other.body).toMatchObject({ name: "Artificii", description: null });
    const rings = await call("expenses", "POST", { body: { category: "rings" } });

    const change = (saved: typeof other, body: Record<string, unknown>) =>
      call("expense", "PATCH", { params: { id: String(saved.body.id) }, body });
    expect(await change(other, { name: null })).toMatchObject(refused);
    expect(await change(rings, { category: "other" })).toMatchObject(refused);
    expect((await change(rings, { category: "other", name: "Cutie" })).body).toMatchObject({
      category: "other",
      name: "Cutie",
    });
    expect((await change(other, { category: "favors", name: null })).body).toMatchObject({
      category: "favors",
      name: "",
    });
  });

  it("keep a link to a web page, which can be taken off", async () => {
    const link = "https://magazin.example.com/verighete?culoare=alb";
    const created = await call("expenses", "POST", { body: { category: "rings", link } });
    expect(created.body).toMatchObject({ link });
    const params = { id: String(created.body.id) };
    expect((await call("expense", "PATCH", { params, body: { price: 10 } })).body).toMatchObject({ link });
    // It is opened from the list, so nothing that could run script.
    for (const bad of ["javascript:alert(1)", "magazin.example.com"]) {
      expect(await call("expense", "PATCH", { params, body: { link: bad } })).toMatchObject({
        status: 422,
        body: { detail: "link: The link must start with http:// or https://" },
      });
    }
    expect((await call("expense", "PATCH", { params, body: { link: null } })).body).toMatchObject({ link: null });
    expect((await call("expenses", "POST", { body: { category: "rings" } })).body).toMatchObject({ link: null });
  });

  it("saved without details before they were asked for can still be paid", async () => {
    const { getDb } = await import("@/lib/db");
    const { id } = (await call("expenses", "POST", { body: { category: "rings", price: 100 } })).body;
    const { acrossEvents } = await import("@/lib/db/event-scope");
    await acrossEvents(await getDb())
      .updateTable("other_expenses")
      .set({ category: "other" })
      .where("id", "=", id)
      .execute();
    const paid = await call("expense", "PATCH", {
      params: { id: String(id) },
      body: { price: 120, payments: [{ paid_on: "2026-12-01", amount: 50, currency: "RON" }] },
    });
    expect(paid).toMatchObject({ status: 200, body: { name: "", category: "other", price: 120 } });
  });

  it("are in the change history, and a delete can be undone", async () => {
    const created = await call("expenses", "POST", { body: { name: "Invitații", price: 600 } });
    const id = String(created.body.id);
    await call("expense", "DELETE", { params: { id } });
    const entries = await history();
    expect(entries.map((entry) => entry.summary)).toEqual([
      'Deleted other expense "Invitații"',
      'Added other expense "Invitații"',
    ]);
    expect(entries[0].entity).toBe("other_expenses");
    expect((await call("undo", "POST", { params: { id: String(entries[0].id) } })).status).toBe(200);
    expect((await call("expense", "GET", { params: { id } })).body).toMatchObject({ name: "Invitații", price: 600 });
  });

  it("come with the overview the budget loads", async () => {
    await call("expenses", "POST", { body: { name: "Transport", price: 900 } });
    const overview = (await call("overview", "GET")).body as Record<string, unknown[]>;
    expect(overview["other-expenses"]).toEqual([expect.objectContaining({ name: "Transport", price: 900 })]);
  });

  it("are copied into backups", async () => {
    const { getDb, createDb, migrateToLatest } = await import("@/lib/db");
    const { copyAllData, countRows } = await import("@/lib/db/copy");
    await call("expenses", "POST", { body: { name: "Coafor", price: 500 } });
    await call("venues", "POST", {
      body: { name: "Biserica", venue_type: "church", fees: [{ name: "Slujba", amount: 800 }] },
    });
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wedding-backup-"));
    const backup = createDb({ dialect: "sqlite", location: path.join(dir, "backup.db") });
    try {
      await migrateToLatest(backup, "sqlite");
      await copyAllData(await getDb(), backup, "sqlite");
      expect(await countRows(backup)).toMatchObject({ other_expenses: 1, venues: 1 });
      const venue = await backup.selectFrom("venues").select("fees").executeTakeFirstOrThrow();
      expect(JSON.parse(String(venue.fees))).toEqual([{ name: "Slujba", amount: 800 }]);
    } finally {
      await backup.destroy();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("venue fees", () => {
  it("can be undone like any venue edit", async () => {
    const created = await call("venues", "POST", {
      body: { name: "Primăria", venue_type: "city_hall", fees: [{ name: "Taxă oficiere", amount: 150 }] },
    });
    const id = String(created.body.id);
    await call("venue", "PATCH", {
      params: { id },
      body: {
        fees: [
          { name: "Taxă oficiere", amount: 150 },
          { name: "Fotografii", amount: 200 },
        ],
      },
    });
    const entries = await history();
    expect(entries[0].summary).toBe('Edited venue "Primăria"');
    expect((await call("undo", "POST", { params: { id: String(entries[0].id) } })).status).toBe(200);
    expect((await call("venue", "GET", { params: { id } })).body).toMatchObject({
      fees: [{ name: "Taxă oficiere", amount: 150 }],
    });
  });
});

describe("migration to fees", () => {
  it("turns an existing single fee into the first fee and keeps venues without one empty", async () => {
    const { createDb } = await import("@/lib/db");
    const { buildMigrations } = await import("@/lib/db/migrations");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wedding-migrate-"));
    const db = createDb({ dialect: "sqlite", location: path.join(dir, "old.db") }).withoutPlugins();
    const migrator = new Migrator({ db, provider: { getMigrations: async () => buildMigrations("sqlite") } });
    try {
      expect((await migrator.migrateTo("2026_12_17_0013_children_menus")).error).toBeUndefined();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const old = db as any;
      await old
        .insertInto("venues")
        .values({ name: "Biserica", venue_type: "church", drinks_price_mode: "fixed_per_person", price: 700 })
        .execute();
      await old
        .insertInto("venues")
        .values({ name: "Primăria", venue_type: "city_hall", drinks_price_mode: "fixed_per_person" })
        .execute();

      expect((await migrator.migrateToLatest()).error).toBeUndefined();
      const rows = await old.selectFrom("venues").selectAll().orderBy("id").execute();
      expect(rows.map((row: Record<string, unknown>) => row.fees)).toEqual([
        JSON.stringify([{ name: "Taxă", amount: 700 }]),
        null,
      ]);
      expect(rows[0]).not.toHaveProperty("price");
      await old.insertInto("other_expenses").values({ name: "Verighete", price: 100 }).execute();

      // And back: the fees are summed into the single fee again.
      await old
        .updateTable("venues")
        .set({
          fees: JSON.stringify([
            { name: "A", amount: 700 },
            { name: "B", amount: 50 },
          ]),
        })
        .where("name", "=", "Biserica")
        .execute();
      expect((await migrator.migrateTo("2026_12_17_0013_children_menus")).error).toBeUndefined();
      const back = await old.selectFrom("venues").select(["name", "price"]).orderBy("id").execute();
      expect(back).toEqual([
        { name: "Biserica", price: 750 },
        { name: "Primăria", price: null },
      ]);
    } finally {
      await db.destroy();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
