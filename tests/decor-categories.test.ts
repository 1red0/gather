/**
 * Decor has a category (flowers, candles, linens…) shown in the current
 * language; the name is optional. Existing "other" items get a category from
 * their name or description.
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

let decorations: Routes;
beforeAll(async () => {
  decorations = (await import("@/app/api/v1/decorations/route")) as Routes;
});
beforeEach(signIn);

describe("decor categories", () => {
  it("are stored, 'other' by default, the name optional, and refuse unknown values", async () => {
    expect(
      (await call(decorations, "POST", { body: { decoration_type: "candles", quantity: 20, price: 15 } })).body,
    ).toMatchObject({
      decoration_type: "candles",
      name: "",
    });
    expect((await call(decorations, "POST", { body: { name: "Baloane" } })).body).toMatchObject({
      decoration_type: "other",
    });
    expect((await call(decorations, "POST", { body: { decoration_type: "fireworks" } })).status).toBe(422);
  });

  it("name an item in the budget in the current language, grouped by category, without repeating the name", () => {
    const record = (fields: Partial<ApiRecord>) => ({ id: 1, ...fields }) as ApiRecord;
    const data = {
      guests: [],
      tables: [],
      venues: [],
      attires: [],
      decorations: [
        record({ id: 1, decoration_type: "textiles", name: "Fețe de masă albe", quantity: 10, price: 30 }),
        record({ id: 2, decoration_type: "candles", name: "", quantity: 20, price: 15 }),
      ],
      entertainments: [],
      "photo-videos": [],
      "other-expenses": [],
      tasks: [],
    } as PlannerData;
    const rows = (lang: "en" | "ro") => {
      setCurrentLang(lang);
      return buildExpenseReport(data, String).rows.map((row) => [row.subcategory, row.item, row.amount]);
    };
    try {
      expect(rows("en")).toEqual([
        [undefined, "Candles", 300],
        ["Linens & textiles", "Fețe de masă albe", 300],
      ]);
      expect(rows("ro")).toEqual([
        [undefined, "Lumânări", 300],
        ["Textile și fețe de masă", "Fețe de masă albe", 300],
      ]);
      setCurrentLang("en");
      const report = buildExpenseReport(data, String);
      expect(buildPaymentReport(data, report).lines.map((line) => [line.subcategory, line.item])).toContainEqual([
        "Linens & textiles",
        "Fețe de masă albe",
      ]);
    } finally {
      setCurrentLang(DEFAULT_LANG);
    }
  });
});

describe("decor category migration", () => {
  it("sorts existing 'other' items by the words in their name or description, and undoes it", async () => {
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
      expect((await migrator.migrateTo("2026_12_18_0005_attire_categories")).error).toBeUndefined();
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const old = db as any;
      const items: Array<[string, string | null, string]> = [
        ["Lumânări parfumate", null, "other"],
        ["Arcadă ceremonie", null, "other"],
        ["Numere de masă", null, "other"],
        ["Decor mese", "fețe de masă și șervețele", "other"],
        ["Baloane", null, "other"],
        ["Lumânări", null, "lighting"],
      ];
      for (const [name, description, decoration_type] of items) {
        await old.insertInto("decorations").values({ name, description, decoration_type }).execute();
      }
      const types = async () =>
        (await old.selectFrom("decorations").select("decoration_type").orderBy("id").execute()).map(
          (row: { decoration_type: string }) => row.decoration_type,
        );
      expect((await migrator.migrateToLatest()).error).toBeUndefined();
      expect(await types()).toEqual(["candles", "backdrop", "signage", "textiles", "other", "lighting"]);
      expect((await migrator.migrateTo("2026_12_18_0005_attire_categories")).error).toBeUndefined();
      expect(await types()).toEqual(["other", "other", "other", "other", "other", "lighting"]);
    } finally {
      await db.destroy();
      fs.rmSync(dir, { recursive: true, force: true });
    }
  });
});
