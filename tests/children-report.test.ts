/**
 * Children count as guests in the totals, and the children & parents report
 * (dashboard panel, PDF and CSV) lists every family with children.
 */
import fs from "node:fs";
import path from "node:path";

import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { afterEach, beforeAll, beforeEach, describe, expect, it } from "vitest";

import type { ApiRecord } from "@/lib/client/api";
import { buildChildrenPdf } from "@/lib/client/children-pdf";
import { buildChildrenReport, parentNames } from "@/lib/client/children-report";
import { buildExpenseReport, buildGiftSummary } from "@/lib/client/expenses";
import { countPeople, describePeople } from "@/lib/client/seating";
import { DEFAULT_LANG, setCurrentLang } from "@/lib/i18n";

import { call as callRoute, signIn, type Routes } from "./helpers";

const fontDir = path.resolve(import.meta.dirname, "../public/fonts");
const fonts = {
  regular: fs.readFileSync(path.join(fontDir, "DejaVuSans.ttf")),
  bold: fs.readFileSync(path.join(fontDir, "DejaVuSans-Bold.ttf")),
};

const guest = (id: number, name: string, fields: Record<string, unknown> = {}) =>
  ({
    id,
    name,
    guest_type: "friend",
    rsvp_status: "yes",
    menu_type: "standard",
    partner_id: null,
    table_id: null,
    children_count: 0,
    children_menus: [],
    ...fields,
  }) as unknown as ApiRecord;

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

async function pdfPages(bytes: Uint8Array): Promise<string[]> {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: false });
  const pdf = await task.promise;
  const parts: string[] = [];
  for (let number = 1; number <= pdf.numPages; number++) {
    const content = await (await pdf.getPage(number)).getTextContent();
    parts.push(content.items.map((item) => ("str" in item ? item.str : "")).join("\n"));
  }
  await task.destroy();
  return parts;
}
const pdfText = async (bytes: Uint8Array) => (await pdfPages(bytes)).join("\n");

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
    const venue = {
      id: 1,
      name: "Hall",
      venue_type: "restaurant",
      price_menu_standard: 100,
      price_menu_vegetarian: 100,
      price_menu_child: 50,
      price_drinks: 0,
      drinks_price_mode: "fixed_per_person",
    };
    const data = {
      guests: family(),
      venues: [venue],
      attires: [],
      decorations: [],
      entertainments: [],
      "photo-videos": [],
      tables: [],
      tasks: [],
    };
    const report = buildExpenseReport(data as never, String);
    expect([report.confirmedCount, report.childrenCount, report.guestCount]).toEqual([3, 2, 5]);
    // 3 adults + a vegetarian child at 100, one children's menu at 50.
    expect(report.total).toBe(450);
    expect(buildGiftSummary(data as never, report).costPerGuest).toBe(90);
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
    const tables = [{ id: 3, name: "Trandafiri", table_type: "guests", capacity: 10 }] as unknown as ApiRecord[];
    const bytes = await buildChildrenPdf(
      { guests: family(), tables, eventLine: null, generatedOn: "2026-12-17" },
      fonts,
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
    const pages = await pdfPages(
      await buildChildrenPdf({ guests: family(), tables: [], generatedOn: "2026-12-17" }, fonts),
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
    const pages = await pdfPages(await buildChildrenPdf({ guests, tables: [], generatedOn: "2026-12-17" }, fonts));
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
    const text = await pdfText(await buildChildrenPdf({ guests, tables: [], generatedOn: "2026-12-17" }, fonts));
    // Once under "coming" and once under "invited".
    expect(text.replace(/\s+/g, " ").split("120 (60 de adulți · 60 de copii)")).toHaveLength(3);
  });

  it("is a PDF even without children", async () => {
    setCurrentLang("en");
    const text = await pdfText(
      await buildChildrenPdf({ guests: [guest(1, "Solo")], tables: [], generatedOn: "2026-12-17" }, fonts),
    );
    expect(text).toContain("No guest is bringing children.");
  });
});

describe("children CSV", () => {
  let routes: Record<string, Routes>;
  beforeAll(async () => {
    routes = {
      guests: await import("@/app/api/v1/guests/route"),
      tables: await import("@/app/api/v1/tables/route"),
      exportChildren: await import("@/app/api/v1/export/children/route"),
    } as Record<string, Routes>;
  });
  beforeEach(signIn);
  const call = (route: string, method: keyof Routes, options?: Parameters<typeof callRoute>[2]) =>
    callRoute(routes[route], method, options);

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
    const { cookieJar } = await import("./helpers");
    cookieJar.clear();
    expect((await call("exportChildren", "GET")).status).toBe(401);
  });
});
