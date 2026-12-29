/**
 * Attire has a category (dress, suit, shoes…) shown in the current language;
 * the details are optional. Existing items get a category from their description.
 */
import fs from "node:fs";
import os from "node:os";
import path from "node:path";

import { Migrator } from "kysely/migration";
import { beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { ApiRecord } from "@/lib/client/api";
import { buildExpenseReport, buildPaymentReport, type PlannerData } from "@/lib/client/expenses";
import { DEFAULT_LANG, setCurrentLang } from "@/lib/i18n";

import { call, signIn, type Routes } from "./helpers";

let attires: Routes;
beforeAll(async () => {
  attires = (await import("@/app/api/v1/attires/route")) as Routes;
});
beforeEach(signIn);

describe("attire categories", () => {
  it("are stored, 'other' by default, and refuse unknown values", async () => {
    expect(
      (await call(attires, "POST", { body: { attire_type: "bride", attire_category: "dress", price: 5000 } })).body,
    ).toMatchObject({
      attire_category: "dress",
      description: null,
    });
    expect((await call(attires, "POST", { body: { attire_type: "groom" } })).body).toMatchObject({
      attire_category: "other",
    });
    expect((await call(attires, "POST", { body: { attire_type: "groom", attire_category: "hat" } })).status).toBe(422);
  });

  it("name an item in the budget in the current language, without repeating the details", () => {
    const record = (fields: Partial<ApiRecord>) => ({ id: 1, ...fields }) as ApiRecord;
    const data = {
      guests: [],
      tables: [],
      venues: [],
      attires: [
        record({ id: 1, attire_type: "bride", attire_category: "dress", description: null, price: 5000 }),
        record({ id: 2, attire_type: "groom", attire_category: "shoes", description: "Pantofi Oxford", price: 600 }),
      ],
      decorations: [],
      entertainments: [],
      "photo-videos": [],
      "other-expenses": [],
      tasks: [],
    } as PlannerData;
    const rows = (lang: "en" | "ro") => {
      setCurrentLang(lang);
      const report = buildExpenseReport(data, String);
      return report.rows.map((row) => [row.subcategory, row.item]);
    };
    try {
      expect(rows("en")).toEqual([
        [undefined, "Dress · Bride"],
        ["Shoes", "Pantofi Oxford"],
      ]);
      expect(rows("ro")).toEqual([
        [undefined, "Rochie · Mireasă"],
        ["Încălțăminte", "Pantofi Oxford"],
      ]);
      setCurrentLang("en");
      const report = buildExpenseReport(data, String);
      expect(buildPaymentReport(data, report).lines.map((line) => [line.subcategory, line.item])).toContainEqual([
        "Shoes",
        "Pantofi Oxford",
      ]);
    } finally {
      setCurrentLang(DEFAULT_LANG);
    }
  });
});

describe("attire category migration", () => {
  it("sorts existing items by the words in their description", async () => {
    const { createDb } = await import("@/lib/db");
    const { buildMigrations } = await import("@/lib/db/migrations");
    const dir = fs.mkdtempSync(path.join(os.tmpdir(), "wedding-migrate-"));
    const db = createDb({ dialect: "sqlite", location: path.join(dir, "old.db") }).withoutPlugins();
    const migrator = new Migrator({
      db,
      provider: { getMigrations: async () => buildMigrations("sqlite") },
      allowUnorderedMigrations: true,
    });
    try {
      expect(
        (await migrator.migrateTo("2026_12_18_0004_vendor_team_menus_and_expense_categories")).error,
      ).toBeUndefined();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const old = db as any;
      const items = [
        "Rochie de mireasă",
        "Costum mire",
        "Pantofi",
        "Voal",
        "Cercei",
        "Ajustare rochie la croitor",
        "Cămașă albă",
        null,
        "Buchet",
      ];
      for (const description of items)
        await old.insertInto("attires").values({ attire_type: "common", description }).execute();
      expect((await migrator.migrateToLatest()).error).toBeUndefined();
      const rows = await old.selectFrom("attires").select(["description", "attire_category"]).orderBy("id").execute();
      expect(rows.map((row: { attire_category: string }) => row.attire_category)).toEqual([
        "dress",
        "suit",
        "shoes",
        "accessories",
        "jewelry",
        "alterations",
        "shirt",
        "other",
        "other",
      ]);
      expect(
        (await migrator.migrateTo("2026_12_18_0004_vendor_team_menus_and_expense_categories")).error,
      ).toBeUndefined();
    } finally {
      await db.destroy();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
