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
const history = async () => (await call("history", "GET")).body as Array<{ id: number; summary: string; entity: string }>;

describe("other expenses", () => {
  it("are created, listed, edited and deleted like any vendor, with payments", async () => {
    const payment = (amount: number) => ({ paid_on: "2026-12-01", amount, currency: "RON" });
    const created = await call("expenses", "POST", {
      body: { name: "Verighete", description: "Aur alb", price: 2400, payments: [payment(1000)], due_date: "2027-03-01", notes: "Comandate" },
    });
    expect(created.status).toBe(200);
    expect(created.body).toMatchObject({ name: "Verighete", price: 2400, payments: [payment(1000)], due_date: "2027-03-01" });
    const id = String(created.body.id);

    expect((await call("expenses", "GET")).body).toEqual([expect.objectContaining({ name: "Verighete" })]);
    expect((await call("expense", "PATCH", { params: { id }, body: { payments: [payment(2400)] } })).body).toMatchObject({ price: 2400, payments: [payment(2400)] });

    // The name is optional: the category names the expense.
    expect((await call("expenses", "POST", { body: { category: "rings", price: 5 } })).body).toMatchObject({ name: "", category: "rings" });
    expect((await call("expenses", "POST", { body: { name: "X", price: -1 } })).status).toBe(422);
    expect((await call("expense", "PATCH", { params: { id }, body: { name: null } })).body).toMatchObject({ name: "" });
    expect((await call("expense", "PATCH", { params: { id }, body: { unknown: 1 } })).status).toBe(422);

    expect((await call("expense", "DELETE", { params: { id } })).body).toEqual({ ok: true });
    expect((await call("expense", "GET", { params: { id } })).status).toBe(404);
  });

  it("are in the change history, and a delete can be undone", async () => {
    const created = await call("expenses", "POST", { body: { name: "Invitații", price: 600 } });
    const id = String(created.body.id);
    await call("expense", "DELETE", { params: { id } });
    const entries = await history();
    expect(entries.map((entry) => entry.summary)).toEqual(['Deleted other expense "Invitații"', 'Added other expense "Invitații"']);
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
    await call("venues", "POST", { body: { name: "Biserica", venue_type: "church", fees: [{ name: "Slujba", amount: 800 }] } });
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
    const created = await call("venues", "POST", { body: { name: "Primăria", venue_type: "city_hall", fees: [{ name: "Taxă oficiere", amount: 150 }] } });
    const id = String(created.body.id);
    await call("venue", "PATCH", { params: { id }, body: { fees: [{ name: "Taxă oficiere", amount: 150 }, { name: "Fotografii", amount: 200 }] } });
    const entries = await history();
    expect(entries[0].summary).toBe('Edited venue "Primăria"');
    expect((await call("undo", "POST", { params: { id: String(entries[0].id) } })).status).toBe(200);
    expect((await call("venue", "GET", { params: { id } })).body).toMatchObject({ fees: [{ name: "Taxă oficiere", amount: 150 }] });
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
      await old.insertInto("venues").values({ name: "Biserica", venue_type: "church", drinks_price_mode: "fixed_per_person", price: 700 }).execute();
      await old.insertInto("venues").values({ name: "Primăria", venue_type: "city_hall", drinks_price_mode: "fixed_per_person" }).execute();

      expect((await migrator.migrateToLatest()).error).toBeUndefined();
      const rows = await old.selectFrom("venues").selectAll().orderBy("id").execute();
      expect(rows.map((row: Record<string, unknown>) => row.fees)).toEqual([JSON.stringify([{ name: "Taxă", amount: 700 }]), null]);
      expect(rows[0]).not.toHaveProperty("price");
      await old.insertInto("other_expenses").values({ name: "Verighete", price: 100 }).execute();

      // And back: the fees are summed into the single fee again.
      await old.updateTable("venues").set({ fees: JSON.stringify([{ name: "A", amount: 700 }, { name: "B", amount: 50 }]) }).where("name", "=", "Biserica").execute();
      expect((await migrator.migrateTo("2026_12_17_0013_children_menus")).error).toBeUndefined();
      const back = await old.selectFrom("venues").select(["name", "price"]).orderBy("id").execute();
      expect(back).toEqual([{ name: "Biserica", price: 750 }, { name: "Primăria", price: null }]);
    } finally {
      await db.destroy();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
