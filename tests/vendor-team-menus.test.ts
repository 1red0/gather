/**
 * Vendor teams (band, photographers) eat at the restaurant: their menus go
 * on the restaurant's bill in the budget. Other expenses have a category.
 */
import type { PlannerData, VenueChoice } from "@/shared/domain/records";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { Migrator } from "kysely/migration";
import { afterAll, beforeAll, beforeEach, describe, expect, it } from "vitest";

import { buildExpenseReport } from "@/features/expenses/model/expense-report";
import { buildPaymentReport } from "@/features/expenses/model/payment-report";
import { DEFAULT_LANG, setCurrentLang } from "@/shared/i18n";

import { call as callRoute, signIn, type Routes } from "./helpers";
import { aGuest, aPhotoVideo, aVenue, anEntertainment, anOtherExpense } from "./records";

const money = (value: number) => `${value} RON`;
const restaurant = (fields: Partial<VenueChoice> = {}) =>
  aVenue({
    id: 1,
    name: "Restaurant Lac",
    venue_type: "restaurant",
    price_menu_standard: 300,
    price_menu_vegetarian: 250,
    ...fields,
  });

function plannerData(overrides: Partial<PlannerData> = {}): PlannerData {
  return {
    guests: [aGuest({ id: 1, rsvp_status: "yes", menu_type: "standard" })],
    tables: [],
    venues: [restaurant()],
    attires: [],
    decorations: [],
    entertainments: [
      anEntertainment({
        id: 1,
        type: "music",
        description: "Formația Doina",
        price: 8000,
        team_menus_standard: 4,
        team_menus_vegetarian: 1,
      }),
    ],
    "photo-videos": [
      aPhotoVideo({ id: 1, type: "photo_video", description: "Studio Foto", price: 6000, team_menus_standard: 2 }),
    ],
    "other-expenses": [],
    tasks: [],
    ...overrides,
  };
}

// The report's texts are checked in English.
beforeAll(() => setCurrentLang("en"));
afterAll(() => setCurrentLang(DEFAULT_LANG));

describe("vendor team menus in the budget", () => {
  it("adds each vendor's team menus to the restaurant at its standard and vegetarian rates", () => {
    const report = buildExpenseReport(plannerData(), money);
    const teamRows = report.rows.filter((row) => row.item.includes("team menus"));
    expect(teamRows.map((row) => [row.category, row.item, row.basis, row.amount])).toEqual([
      [
        "Venue",
        "Restaurant Lac: Formația Doina team menus",
        "4 standard × 300 RON each + 1 vegetarian × 250 RON each",
        1450,
      ],
      ["Venue", "Restaurant Lac: Studio Foto team menus", "2 standard × 300 RON each", 600],
    ]);
    expect(report.teamMenus).toEqual({ standard: 6, vegetarian: 1, total: 7 });
    // Restaurant: 1 guest × 300 + team menus 2050 (no drinks rate).
    expect(report.venues[0].cost).toBe(2350);
    expect(report.total).toBe(2350 + 8000 + 6000);
    // Paid to the restaurant, so its payment line includes them.
    expect(buildPaymentReport(plannerData(), report).lines.find((line) => line.resource === "venues")?.cost).toBe(2350);
  });

  it("uses the restaurant's vendor team menu price for every team menu when set", () => {
    const report = buildExpenseReport(plannerData({ venues: [restaurant({ price_menu_vendor: 150 })] }), money);
    const teamRows = report.rows.filter((row) => row.item.includes("team menus"));
    expect(teamRows.map((row) => row.amount)).toEqual([750, 300]);
  });

  it("lists team menus unpriced when there is no restaurant or no rate yet", () => {
    const noRestaurant = buildExpenseReport(plannerData({ venues: [] }), money);
    expect(noRestaurant.rows.map((row) => [row.item, row.basis, row.amount])).toContainEqual([
      "Formația Doina team menus",
      "No restaurant yet",
      null,
    ]);
    const noRates = buildExpenseReport(
      plannerData({ venues: [restaurant({ price_menu_standard: null, price_menu_vegetarian: null })] }),
      money,
    );
    expect(noRates.rows.filter((row) => row.item.includes("team menus")).map((row) => row.amount)).toEqual([
      null,
      null,
    ]);
  });

  it("leaves vendors without team menus out", () => {
    const report = buildExpenseReport(
      plannerData({
        entertainments: [anEntertainment({ type: "music", price: 100, team_menus_standard: 0 })],
        "photo-videos": [],
      }),
      money,
    );
    expect(report.rows.some((row) => row.item.includes("team menus"))).toBe(false);
    expect(report.teamMenus.total).toBe(0);
  });
});

describe("other expense categories in the budget", () => {
  it("names the category and groups the lines by it", () => {
    const report = buildExpenseReport(
      plannerData({
        entertainments: [],
        "photo-videos": [],
        "other-expenses": [
          anOtherExpense({ id: 1, name: "Taxi", category: "transport", price: 200 }),
          anOtherExpense({ id: 2, name: "Diverse", category: "other", price: 50 }),
          anOtherExpense({ id: 3, name: "Verighete aur", category: "rings", price: 2400 }),
          anOtherExpense({ id: 4, name: "", category: "beauty", price: 600 }),
        ],
      }),
      money,
    );
    // The name alone, without repeating the category; an expense with no name is called by its category.
    expect(report.rows.filter((row) => row.category === "Other").map((row) => [row.subcategory, row.item])).toEqual([
      ["Rings", "Verighete aur"],
      [undefined, "Hair & makeup"],
      ["Transport", "Taxi"],
      ["Other", "Diverse"],
    ]);
  });
});

let routes: Record<string, Routes>;

beforeAll(async () => {
  routes = {
    entertainments: await import("@/app/api/v1/entertainments/route"),
    photoVideos: await import("@/app/api/v1/photo-videos/route"),
    venues: await import("@/app/api/v1/venues/route"),
    expenses: await import("@/app/api/v1/other-expenses/route"),
    expense: await import("@/app/api/v1/other-expenses/[id]/route"),
  };
});

beforeEach(signIn);

describe("API", () => {
  it("stores team menus on entertainment and photo + video vendors and a vendor menu price on venues", async () => {
    const band = await callRoute(routes.entertainments, "POST", {
      body: { type: "music", team_menus_standard: 4, team_menus_vegetarian: 1 },
    });
    expect(band.body).toMatchObject({ team_menus_standard: 4, team_menus_vegetarian: 1 });
    const photo = await callRoute(routes.photoVideos, "POST", {
      body: { type: "photography", team_menus_standard: 2 },
    });
    expect(photo.body).toMatchObject({ team_menus_standard: 2, team_menus_vegetarian: null });
    expect(
      (await callRoute(routes.entertainments, "POST", { body: { type: "music", team_menus_standard: 1.5 } })).status,
    ).toBe(422);
    expect(
      (await callRoute(routes.entertainments, "POST", { body: { type: "music", team_menus_standard: -1 } })).status,
    ).toBe(422);
    const venue = await callRoute(routes.venues, "POST", { body: { name: "Lac", price_menu_vendor: 150 } });
    expect(venue.body).toMatchObject({ price_menu_vendor: 150 });
  });

  it("gives other expenses a category, 'other' by default", async () => {
    const plain = await callRoute(routes.expenses, "POST", { body: { name: "Diverse" } });
    expect(plain.body).toMatchObject({ category: "other" });
    const rings = await callRoute(routes.expenses, "POST", { body: { name: "Verighete", category: "rings" } });
    expect(rings.body).toMatchObject({ category: "rings" });
    expect((await callRoute(routes.expenses, "POST", { body: { name: "X", category: "cake" } })).status).toBe(422);
    // Editing other fields keeps the category.
    const edited = await callRoute(routes.expense, "PATCH", {
      params: { id: String(rings.body.id) },
      body: { price: 10 },
    });
    expect(edited.body).toMatchObject({ category: "rings", price: 10 });
  });
});

describe("migration", () => {
  it("puts existing other expenses in the 'other' category and can be rolled back", async () => {
    const { createDb } = await import("@/server/db");
    const { buildMigrations } = await import("@/server/db/migrations");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wedding-migrate-"));
    const db = createDb({ dialect: "sqlite", location: path.join(dir, "old.db") }).withoutPlugins();
    const migrator = new Migrator({ db, provider: { getMigrations: async () => buildMigrations("sqlite") } });
    try {
      expect((await migrator.migrateTo("2026_12_18_0003_children_menus_only")).error).toBeUndefined();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const old = db as any;
      await old.insertInto("other_expenses").values({ name: "Verighete", price: 100 }).execute();
      expect((await migrator.migrateToLatest()).error).toBeUndefined();
      expect(await old.selectFrom("other_expenses").select(["name", "category"]).execute()).toEqual([
        { name: "Verighete", category: "other" },
      ]);
      expect((await migrator.migrateTo("2026_12_18_0003_children_menus_only")).error).toBeUndefined();
    } finally {
      await db.destroy();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});

describe("migration renamed after a preview build ran it", () => {
  // Preview builds share the database: one ran the vendor migration as
  // 0003_vendor_…, before it was renamed 0004_… and another 0003 landed.
  async function migrateFrom(applied: (name: string) => boolean) {
    const { createDb, migrateToLatest } = await import("@/server/db");
    const { buildMigrations } = await import("@/server/db/migrations");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wedding-migrate-"));
    const db = createDb({ dialect: "sqlite", location: path.join(dir, "old.db") }).withoutPlugins();
    try {
      const all = buildMigrations("sqlite");
      const subset = Object.fromEntries(Object.entries(all).filter(([name]) => applied(name)));
      const old = new Migrator({ db, provider: { getMigrations: async () => subset }, allowUnorderedMigrations: true });
      expect((await old.migrateToLatest()).error).toBeUndefined();
      expect((await migrateToLatest(db, "sqlite")).error).toBeUndefined();
      const columns = (await db.introspection.getTables()).flatMap((table) =>
        table.columns.map((column) => `${table.name}.${column.name}`),
      );
      expect(columns).toEqual(
        expect.arrayContaining([
          "entertainments.team_menus_standard",
          "photo_videos.team_menus_vegetarian",
          "venues.price_menu_vendor",
          "other_expenses.category",
        ]),
      );
      const names = (await db
        .selectFrom("kysely_migration" as never)
        .select("name" as never)
        .execute()) as Array<{ name: string }>;
      expect(names.map((row) => row.name).sort()).toEqual(Object.keys(all).sort());
    } finally {
      await db.destroy();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  }

  it("upgrades a database that ran the old name before the children's menus migration", async () => {
    await migrateFrom(
      (name) => name < "2026_12_18_0003" || name === "2026_12_18_0003_vendor_team_menus_and_expense_categories",
    );
  });

  it("upgrades a database that ran the new name", async () => {
    await migrateFrom((name) => name !== "2026_12_18_0003_vendor_team_menus_and_expense_categories");
  });
});
