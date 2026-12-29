/**
 * Children count as guests in the totals, and the children & parents report
 * (dashboard panel, PDF and CSV) lists every family with children.
 */

import { afterEach, beforeEach, describe, expect, it } from "vitest";

import type { ShownGuest } from "@/shared/domain/records";
import { buildChildrenPdf } from "@/features/guests/pdf/children-pdf";
import { buildChildrenReport, parentNames } from "@/features/guests/model/children-report";
import { buildExpenseReport } from "@/features/expenses/model/expense-report";
import { buildGiftSummary } from "@/features/expenses/model/gift-summary";
import { countPeople, describePeople } from "@/features/seating/model/seating";
import { DEFAULT_LANG, setCurrentLang } from "@/shared/i18n";
import { aGuest, aPlanner, aTable, aVenue } from "../support/records";
import { call, cookieJar } from "../support/api";
import { signIn } from "../support/accounts";
import { FONTS, pageTexts, pdfText } from "../support/pdf";

const guest = (id: number, name: string, fields: Partial<ShownGuest> = {}) =>
  aGuest({ id, name, rsvp_status: "yes", ...fields });

function family() {
  return [
    // Dan brought Ioana; the children are recorded on Dan.
    guest(1, "Dan Ion", { partner_id: 2, table_id: 3, children_count: 2, children_menus: ["child", "vegetarian"] }),
    guest(2, "Ioana Ion", { table_id: 3, menu_type: "vegetarian" }),
    guest(3, "Ana Pop", { rsvp_status: "pending", children_count: 1, children_menus: ["vegetarian"] }),
    guest(4, "Radu Matei", { rsvp_status: "no", children_count: 3, children_menus: ["child", "child", "child"] }),
    guest(5, "Elena Dobre"),
  ];
}

afterEach(() => setCurrentLang(DEFAULT_LANG));

describe("children count as guests", () => {
  it("in the people totals, adults and children apart", () => {
    setCurrentLang("en");
    const guests = family();
    expect(countPeople(guests)).toEqual({ adults: 5, children: 6, total: 11 });
    const coming = countPeople(guests.filter((item) => item.rsvp_status === "yes"));
    expect(coming).toEqual({ adults: 3, children: 2, total: 5 });
    expect(describePeople(coming)).toBe("3 adults · 2 children");
    expect(describePeople(countPeople([guest(9, "Solo")]))).toBe("1 adult");
  });

  it("in the budget's guest count and the cost per guest", () => {
    const venue = aVenue({
      id: 1,
      name: "Hall",
      venue_type: "restaurant",
      price_menu_standard: 100,
      price_menu_vegetarian: 100,
      price_menu_child: 50,
      price_drinks: 0,
      drinks_price_mode: "fixed_per_person",
    });
    const data = aPlanner({
      guests: family(),
      venues: [venue],
    });
    const report = buildExpenseReport(data, String);
    expect([report.confirmedCount, report.childrenCount, report.guestCount]).toEqual([3, 2, 5]);
    // 3 adults + a vegetarian child at 100, one children's menu at 50.
    expect(report.total).toBe(450);
    expect(buildGiftSummary(data, report).costPerGuest).toBe(90);
  });
});

describe("children report", () => {
  it("lists each family once: coming, then awaiting a reply, then not coming", () => {
    const report = buildChildrenReport(family());
    expect(
      report.families.map((item) => [parentNames(item), item.status, item.tableId, item.children, item.menus]),
    ).toEqual([
      ["Dan Ion & Ioana Ion", "yes", 3, 2, ["child", "vegetarian"]],
      ["Ana Pop", "pending", null, 1, ["vegetarian"]],
      ["Radu Matei", "no", null, 3, ["child", "child", "child"]],
    ]);
    expect([report.coming, report.awaiting, report.notComing]).toEqual([2, 1, 3]);
    expect(report.menus).toEqual({ child: 1, vegetarian: 1 });
    expect(report.awaitingMenus).toEqual({ child: 0, vegetarian: 1 });
  });

  it("finds children recorded on the plus-one too", () => {
    const report = buildChildrenReport([
      guest(1, "Dan Ion", { partner_id: 2 }),
      guest(2, "Ioana Ion", { children_count: 1, children_menus: ["child"] }),
    ]);
    expect(report.families.map(parentNames)).toEqual(["Ioana Ion & Dan Ion"]);
  });

  it("is a PDF with the totals and every family, in Romanian", async () => {
    setCurrentLang("ro");
    const tables = [aTable({ id: 3, name: "Trandafiri" })];
    const bytes = await buildChildrenPdf(
      { guests: family(), tables, eventLine: null, generatedOn: "2026-12-17" },
      FONTS,
    );
    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
    const text = await pdfText(bytes);
    for (const expected of [
      "Copii și părinți",
      "Dan Ion & Ioana Ion",
      "Ana Pop",
      "Radu Matei",
      "Masa 3 · Trandafiri",
      "Copilul 2: meniu copii vegetarian",
      "Fără masă",
      "Vin: 1 meniu copii standard, 1 meniu copii vegetarian",
      "3 copii nu vin",
    ]) {
      expect(text).toContain(expected);
    }
    expect(text).not.toContain("Elena Dobre");
  });

  it("fits a few families on one page, below the totals", async () => {
    setCurrentLang("en");
    const pages = await pageTexts(
      await buildChildrenPdf({ guests: family(), tables: [], generatedOn: "2026-12-17" }, FONTS),
    );
    expect(pages).toHaveLength(1);
    for (const title of ["Who comes where", "Children's menus", "Children per invitation", "Radu Matei"])
      expect(pages[0]).toContain(title);
  });

  it("runs a long list over to more pages, with its column headings and no family split", async () => {
    setCurrentLang("en");
    const guests = Array.from({ length: 40 }, (_, index) =>
      guest(index + 1, `Family${index + 1}.`, { children_count: 3, children_menus: ["child", "vegetarian", "child"] }),
    );
    const pages = await pageTexts(await buildChildrenPdf({ guests, tables: [], generatedOn: "2026-12-17" }, FONTS));
    expect(pages.length).toBeGreaterThan(2);
    expect(pages[0]).toContain("Child 3:");
    for (const page of pages) {
      expect(page).toContain("PARENTS");
      const families = page.match(/Family\d+\./g)?.length;
      expect(families).toBeGreaterThan(0);
      for (const child of [1, 2, 3]) expect(page.split(`Child ${child}:`).length - 1).toBe(families);
    }
  });

  it("shows each head count in full, however long", async () => {
    setCurrentLang("ro");
    const guests = Array.from({ length: 60 }, (_, index) =>
      guest(index + 1, `Guest ${index + 1}`, { children_count: 1, children_menus: ["child"] }),
    );
    const text = await pdfText(await buildChildrenPdf({ guests, tables: [], generatedOn: "2026-12-17" }, FONTS));
    // Once under "coming" and once under "invited".
    expect(text.replace(/\s+/g, " ").split("120 (60 de adulți · 60 de copii)")).toHaveLength(3);
  });

  it("is a PDF even without children", async () => {
    setCurrentLang("en");
    const text = await pdfText(
      await buildChildrenPdf({ guests: [guest(1, "Solo")], tables: [], generatedOn: "2026-12-17" }, FONTS),
    );
    expect(text).toContain("No guest is bringing children.");
  });
});

describe("children CSV", () => {
  beforeEach(signIn);

  it("has one row per child, with the parents, their answer, table and menu", async () => {
    const table = (await call("tables", "POST", { body: { table_type: "guests", name: "Roses" } })).body as {
      id: number;
      table_number: number;
    };
    const base = { guest_side: "bride", guest_type: "friend", menu_type: "standard" };
    await call("guests", "POST", {
      body: {
        ...base,
        name: "Dan Ion",
        rsvp_status: "yes",
        table_id: table.id,
        children_menus: ["child", "vegetarian"],
        plus_one: true,
        partner: { name: "Ioana Ion", menu_type: "standard" },
      },
    });
    await call("guests", "POST", { body: { ...base, name: "Ana Pop", children_menus: ["vegetarian"] } });
    await call("guests", "POST", { body: { ...base, name: "Elena Dobre" } });

    const result = await call("exportChildren", "GET");
    expect(result.status).toBe(200);
    const lines = (result.body as string)
      .replace(/^\uFEFF/, "")
      .trim()
      .split("\r\n");
    expect(lines).toEqual([
      "Parent,Partner,RSVP,Table,Child,Children in family,Menu",
      `Dan Ion,Ioana Ion,Yes,${table.table_number} · Roses,1,2,Children's standard menu`,
      `Dan Ion,Ioana Ion,Yes,${table.table_number} · Roses,2,2,Children's vegetarian menu`,
      "Ana Pop,,Awaiting reply,,1,1,Children's vegetarian menu",
    ]);
  });

  it("needs a session", async () => {
    cookieJar.clear();
    expect((await call("exportChildren", "GET")).status).toBe(401);
  });
});
