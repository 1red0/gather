/**
 * Decor has a category (flowers, candles, linens…) shown in the current
 * language; the name is optional. Existing "other" items get a category from
 * their name or description.
 */

import { beforeEach, describe, expect, it } from "vitest";

import { buildExpenseReport } from "@/features/expenses/model/expense-report";
import { buildPaymentReport } from "@/features/expenses/model/payment-report";
import { DEFAULT_LANG, setCurrentLang } from "@/shared/i18n";
import { aDecoration } from "../support/records";
import { call } from "../support/api";
import { signIn } from "../support/accounts";
import { withOldDatabase } from "../support/databases";
beforeEach(signIn);

describe("decor categories", () => {
  it("are stored, 'other' by default, the name optional, and refuse unknown values", async () => {
    expect(
      (await call("decorations", "POST", { body: { decoration_type: "candles", quantity: 20, price: 15 } })).body,
    ).toMatchObject({
      decoration_type: "candles",
      name: "",
    });
    expect((await call("decorations", "POST", { body: { name: "Baloane" } })).body).toMatchObject({
      decoration_type: "other",
    });
    expect((await call("decorations", "POST", { body: { decoration_type: "fireworks" } })).status).toBe(422);
  });

  it("name an item in the budget in the current language, grouped by category, without repeating the name", () => {
    const data = {
      guests: [],
      tables: [],
      venues: [],
      attires: [],
      decorations: [
        aDecoration({ id: 1, decoration_type: "textiles", name: "Fețe de masă albe", quantity: 10, price: 30 }),
        aDecoration({ id: 2, decoration_type: "candles", name: "", quantity: 20, price: 15 }),
      ],
      entertainments: [],
      "photo-videos": [],
      "other-expenses": [],
      tasks: [],
    };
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
    await withOldDatabase("2026_12_18_0005_attire_categories", async ({ db, migrateTo, finish }) => {
      const items: Array<[string, string | null, string]> = [
        ["Lumânări parfumate", null, "other"],
        ["Arcadă ceremonie", null, "other"],
        ["Numere de masă", null, "other"],
        ["Decor mese", "fețe de masă și șervețele", "other"],
        ["Baloane", null, "other"],
        ["Lumânări", null, "lighting"],
      ];
      for (const [name, description, decoration_type] of items) {
        await db.insertInto("decorations").values({ name, description, decoration_type }).execute();
      }
      const types = async () =>
        (await db.selectFrom("decorations").select("decoration_type").orderBy("id").execute()).map(
          (row: { decoration_type: string }) => row.decoration_type,
        );
      await finish();
      expect(await types()).toEqual(["candles", "backdrop", "signage", "textiles", "other", "lighting"]);
      await migrateTo("2026_12_18_0005_attire_categories");
      expect(await types()).toEqual(["other", "other", "other", "other", "other", "lighting"]);
    });
  });
});
