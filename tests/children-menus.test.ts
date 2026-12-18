/**
 * A menu for each child: chosen by the couple in the guest editor or by the
 * parents on the RSVP link, and counted in the menu totals and the budget.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { sql } from "kysely";
import { Migrator } from "kysely/migration";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import { call as callRoute, cookieJar, signIn, type Routes } from "./helpers";

let routes: Record<string, Routes>;

beforeAll(async () => {
  routes = {
    guests: await import("@/app/api/v1/guests/route"),
    guest: await import("@/app/api/v1/guests/[id]/route"),
    rsvpLink: await import("@/app/api/v1/guests/[id]/rsvp-link/route"),
    publicRsvp: await import("@/app/api/rsvp/[token]/route"),
  } as Record<string, Routes>;
});

beforeEach(signIn);

const call = (route: string, method: keyof Routes, options?: Parameters<typeof callRoute>[2]) =>
  callRoute(routes[route], method, options);

type Rec = Record<string, unknown> & { id: number };

async function addGuest(body: Record<string, unknown>): Promise<Rec> {
  const result = await call("guests", "POST", { body: { guest_side: "bride", guest_type: "friend", menu_type: "standard", ...body } });
  expect(result.status, JSON.stringify(result.body)).toBe(200);
  return result.body;
}

const getGuest = async (id: number) => (await call("guest", "GET", { params: { id: String(id) } })).body as Rec;
const patchGuest = (id: number, body: Record<string, unknown>) => call("guest", "PATCH", { params: { id: String(id) }, body });
const linkFor = async (id: number) => ((await call("rsvpLink", "POST", { params: { id: String(id) } })).body as { token: string }).token;
const open = async (token: string) => (await call("publicRsvp", "GET", { params: { token } })).body as Rec;
const answer = (token: string, body: Record<string, unknown>) => call("publicRsvp", "POST", { params: { token }, body: { menus: {}, ...body } });

describe("children's menus", () => {
  it("are kept one per child in the guest editor", async () => {
    const ana = await addGuest({ name: "Ana Pop", children_menus: ["child", "vegetarian"] });
    expect(ana).toMatchObject({ children_count: 2, children_menus: ["child", "vegetarian"] });

    // A count alone keeps the menus chosen so far and gives new children the children's menu.
    await patchGuest(ana.id, { children_count: 3 });
    expect(await getGuest(ana.id)).toMatchObject({ children_count: 3, children_menus: ["child", "vegetarian", "child"] });
    await patchGuest(ana.id, { children_count: 1 });
    expect(await getGuest(ana.id)).toMatchObject({ children_count: 1, children_menus: ["child"] });

    // Menus alone set the count.
    await patchGuest(ana.id, { children_menus: ["vegetarian", "vegetarian"] });
    expect(await getGuest(ana.id)).toMatchObject({ children_count: 2, children_menus: ["vegetarian", "vegetarian"] });
    // Children only get children's menus: the adults' standard menu is refused.
    expect((await patchGuest(ana.id, { children_menus: ["standard"] })).status).toBe(422);
    await patchGuest(ana.id, { children_menus: [] });
    expect(await getGuest(ana.id)).toMatchObject({ children_count: 0, children_menus: [] });
  });

  it("refuses a count that doesn't match the menus, or an unknown menu", async () => {
    const ana = await addGuest({ name: "Ana Pop" });
    const mismatch = await patchGuest(ana.id, { children_count: 2, children_menus: ["child"] });
    expect(mismatch.status).toBe(422);
    expect(JSON.stringify(mismatch.body)).toContain("Give one menu for each child");
    expect((await patchGuest(ana.id, { children_menus: ["pizza"] })).status).toBe(422);
    expect((await patchGuest(ana.id, { children_menus: Array(11).fill("child") })).status).toBe(422);
  });

  it("are shown on the RSVP link and chosen there by the parents", async () => {
    const ana = await addGuest({ name: "Ana Pop", children_menus: ["vegetarian"] });
    const token = await linkFor(ana.id);
    cookieJar.clear();
    expect(await open(token)).toMatchObject({ children_count: 1, children_menus: ["vegetarian"] });

    const reply = await answer(token, { status: "yes", children_menus: ["vegetarian", "child", "child"] });
    expect(reply.status, JSON.stringify(reply.body)).toBe(200);
    expect(await open(token)).toMatchObject({ children_count: 3, children_menus: ["vegetarian", "child", "child"] });
    expect((await answer(token, { status: "yes", children_menus: ["standard"] })).status).toBe(422);
    expect((await answer(token, { status: "yes", children: 2, children_menus: ["child"] })).status).toBe(422);

    // Without children, or not coming: no menus.
    await answer(token, { status: "yes", children_menus: [] });
    expect(await open(token)).toMatchObject({ children_count: 0, children_menus: [] });
    await answer(token, { status: "yes", children_menus: ["child"] });
    await answer(token, { status: "no" });
    expect(await open(token)).toMatchObject({ children_count: 0, children_menus: [] });
  });

  it("are counted in the menu totals and the budget", async () => {
    const { menuCounts, describeChildMenus } = await import("@/lib/client/seating");
    const { buildExpenseReport } = await import("@/lib/client/expenses");
    const { setCurrentLang, DEFAULT_LANG } = await import("@/lib/i18n");
    setCurrentLang("en");
    const guest = (fields: Record<string, unknown>) =>
      ({ guest_type: "friend", rsvp_status: "yes", menu_type: "standard", partner_id: null, table_id: null, children_count: 0, children_menus: [], ...fields }) as unknown as Rec;
    const ana = guest({ id: 1, name: "Ana", children_count: 3, children_menus: ["child", "standard", "vegetarian"] });
    const dan = guest({ id: 2, name: "Dan", menu_type: "vegetarian" });
    const radu = guest({ id: 3, name: "Radu", rsvp_status: "pending", children_count: 1, children_menus: ["child"] });

    // An older answer's "standard" for a child is read as the children's standard menu.
    expect(menuCounts([ana, dan] as never)).toEqual({ standard: 1, vegetarian: 1, child: 2, childVegetarian: 1 });
    expect(describeChildMenus(ana as never)).toBe("2 children's standard menus, 1 vegetarian");

    const venue = { id: 1, name: "Hall", venue_type: "restaurant", price_menu_standard: 100, price_menu_vegetarian: 90, price_menu_child: 40, price_drinks: 50, drinks_price_mode: "fixed_per_person" };
    const data = { guests: [ana, dan, radu], venues: [venue], attires: [], decorations: [], entertainments: [], "photo-videos": [], tables: [], tasks: [] };
    const report = buildExpenseReport(data as never, String);
    // The vegetarian child has a row of its own, at the vegetarian rate while it has no price of its own.
    expect(report.rows.map((row) => [row.item, row.amount])).toEqual([
      ["Hall: Standard menus", 100],
      ["Hall: Vegetarian menus", 90],
      ["Hall: Children's menus", 80],
      ["Hall: Children's vegetarian menus", 90],
      ["Hall: Drinks", 100],
    ]);
    const priced = buildExpenseReport({ ...data, venues: [{ ...venue, price_menu_child_vegetarian: 35 }] } as never, String);
    expect(priced.rows.find((row) => row.item === "Hall: Children's vegetarian menus")?.amount).toBe(35);

    // Empty rates: vegetarian costs the standard menu, and so does the children's vegetarian menu through it.
    const standardOnly = { ...venue, price_menu_vegetarian: null, price_menu_child: null };
    const fallback = buildExpenseReport({ ...data, venues: [standardOnly] } as never, String);
    expect(fallback.rows.map((row) => [row.item, row.amount])).toEqual([
      ["Hall: Standard menus", 100],
      ["Hall: Vegetarian menus", 100],
      ["Hall: Children's menus", 200],
      ["Hall: Children's vegetarian menus", 100],
      ["Hall: Drinks", 100],
    ]);
    setCurrentLang(DEFAULT_LANG);
  });
});

describe("migration", () => {
  it("gives the children already counted the children's menu", async () => {
    if (process.env.TEST_DATABASE_URL) return;
    const { createDb } = await import("@/lib/db");
    const { buildMigrations } = await import("@/lib/db/migrations");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gather-children-"));
    const db = createDb({ dialect: "sqlite", location: path.join(dir, "old.db") });
    try {
      const migrator = new Migrator({ db, provider: { getMigrations: async () => buildMigrations("sqlite") } });
      expect((await migrator.migrateTo("2026_12_17_0011_one_gift_per_pair")).error).toBeUndefined();
      await sql`INSERT INTO guests (name, guest_type, guest_side, menu_type, children_count) VALUES ('Ana', 'friend', 'bride', 'standard', 2), ('Dan', 'friend', 'bride', 'standard', 0)`.execute(db);
      expect((await migrator.migrateToLatest()).error).toBeUndefined();
      const rows = await db.selectFrom("guests").select(["name", "children_menus"]).orderBy("id").execute();
      expect(rows.map((row) => [row.name, row.children_menus])).toEqual([
        ["Ana", JSON.stringify(["child", "child"])],
        ["Dan", null],
      ]);
    } finally {
      await db.destroy();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });

  it("moves children on the adults' standard menu to the children's standard menu", async () => {
    if (process.env.TEST_DATABASE_URL) return;
    const { createDb } = await import("@/lib/db");
    const { buildMigrations } = await import("@/lib/db/migrations");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "gather-children-"));
    const db = createDb({ dialect: "sqlite", location: path.join(dir, "old.db") });
    try {
      const migrator = new Migrator({ db, provider: { getMigrations: async () => buildMigrations("sqlite") } });
      expect((await migrator.migrateTo("2026_12_18_0002_child_vegetarian_menu_price")).error).toBeUndefined();
      await sql`INSERT INTO guests (name, guest_type, guest_side, menu_type, children_count, children_menus) VALUES
        ('Ana', 'friend', 'bride', 'standard', 3, ${JSON.stringify(["standard", "vegetarian", "child"])}),
        ('Dan', 'friend', 'bride', 'standard', 1, ${JSON.stringify(["vegetarian"])})`.execute(db);
      expect((await migrator.migrateToLatest()).error).toBeUndefined();
      const rows = await db.selectFrom("guests").select(["name", "children_menus"]).orderBy("id").execute();
      expect(rows.map((row) => [row.name, row.children_menus])).toEqual([
        ["Ana", JSON.stringify(["child", "vegetarian", "child"])],
        ["Dan", JSON.stringify(["vegetarian"])],
      ]);
    } finally {
      await db.destroy();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
