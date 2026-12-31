/**
 * The seating plan PDF: it opens, shows every attending guest at their
 * table (plus-ones beside their guest), leaves out guests who declined,
 * lists who still has no table, follows the language, keeps Romanian
 * diacritics, starts each section on a new page, and moves a table card
 * that does not fit whole to the next page (only a card taller than a page
 * is split).
 */
import type { ShownGuest } from "@/shared/domain/records";

import { PDFDocument } from "pdf-lib";
import { afterEach, describe, expect, it } from "vitest";

import { seatingSummary } from "@/features/seating/model/seated";
import { buildSeatingPdf, type SeatingPdfInput } from "@/features/seating/pdf/seating-pdf";
import { setCurrentLang } from "@/shared/i18n";
import { itemAt } from "@/shared/item-at";
import { aGuest, aTable } from "../support/records";
import { FONTS, pageTexts, pdfText } from "../support/pdf";

const guest = (id: number, name: string, fields: Partial<ShownGuest> = {}) =>
  aGuest({
    id,
    name,
    rsvp_status: "yes",
    menu_type: "standard",
    guest_type: "friend",
    table_id: null,
    partner_id: null,
    ...fields,
  });

function plan(): SeatingPdfInput {
  return {
    tables: [
      aTable({ id: 1, name: "Prezidiu", table_type: "wedding_party", capacity: 4 }),
      aTable({ id: 2, name: null, table_type: "guests", capacity: 10 }),
      aTable({ id: 3, name: "Familia", table_type: "guests", capacity: 8 }),
    ],
    guests: [
      guest(1, "Ștefan Țurcanu", { table_id: 2, partner_id: 2 }),
      // Plus-one of Ștefan: follows him.
      guest(2, "Ioana Țurcanu", { table_id: 2, menu_type: "vegetarian" }),
      guest(3, "Mihai Pop", { table_id: 2, rsvp_status: "pending" }),
      guest(4, "Radu Declinat", { table_id: 2, rsvp_status: "no" }),
      guest(5, "Ana Mireasa", { table_id: 1, guest_type: "bride" }),
      guest(6, "Bogdan Mire", { table_id: 1, guest_type: "groom" }),
      guest(7, "Elena Fără Masă", { rsvp_status: "pending" }),
      guest(8, "Victor Refuz", { rsvp_status: "no" }),
    ],
    eventLine: "sâmbătă, 12 septembrie 2027 la 17:00 · Conacul Bălănești, Strada Mare 1",
    generatedOn: "2026-12-17",
  };
}

const count = (text: string, part: string) => text.split(part).length - 1;

afterEach(() => setCurrentLang("ro"));

describe("seating plan PDF", () => {
  it("says who can't eat everything on the first page and on the table's card", async () => {
    const { guests, ...rest } = plan();
    const said = new Map([
      [2, "Alergie la nuci"],
      [4, "Fără lactate"],
      [7, "Fără gluten"],
    ]);
    const bytes = await buildSeatingPdf(
      { ...rest, guests: guests.map((one) => ({ ...one, diet: said.get(one.id) ?? null })) },
      FONTS,
    );
    const pages = await pageTexts(bytes);
    expect(pages[0]).toContain("Alergii și diete (2)");
    expect(pages[0]).toContain("Alergie la nuci");
    expect(pages[0]).toContain("Fără gluten");
    expect(count(pages.join(" "), "Alergie la nuci")).toBe(2);
    // Who doesn't come isn't cooked for.
    expect(pages.join(" ")).not.toContain("Fără lactate");
    expect(await pdfText(await buildSeatingPdf(plan(), FONTS))).not.toContain("Alergii și diete");
  });

  it("is a valid A4 PDF with every table and guest, in Romanian with diacritics", async () => {
    setCurrentLang("ro");
    const bytes = await buildSeatingPdf(plan(), FONTS);

    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
    const parsed = await PDFDocument.load(bytes);
    expect(parsed.getTitle()).toBe("Așezarea la mese");
    const { width, height } = parsed.getPage(0).getSize();
    expect([Math.round(width), Math.round(height)]).toEqual([595, 842]);

    const text = await pdfText(bytes);
    for (const expected of [
      "GATHER",
      "Așezarea la mese",
      "Generat pe",
      // The event line starts with a capital letter.
      "Sâmbătă, 12 septembrie 2027 la 17:00 · Conacul Bălănești, Strada Mare 1",
      "Invitați așezați",
      "Mese ocupate",
      "2 din 3",
      "1 masă goală",
      "Masa 1 · Prezidiu",
      "Masa 2",
      "Ștefan Țurcanu",
      "Ioana Țurcanu",
      "Ana Mireasa",
      "2/4",
      "3/10",
      "meniuri: 2 standard, 1 vegetariene",
      "Fără masă (1)",
      "Elena Fără Masă *",
      "* nu a răspuns încă",
      "Invitații de la A la Z",
      "Pagina 1 din 3",
    ]) {
      expect(text).toContain(expected);
    }
    // An empty table gets no card, only its tile on the first page.
    expect(count(text, "Masa 3 · Familia")).toBe(1);
    expect(text).toContain("0/8 locuri ocupate");
  });

  it("draws the room plan with the room items and every table's number", async () => {
    setCurrentLang("ro");
    const input = plan();
    input.tables[1] = { ...itemAt(input.tables, 1), plan_x: 6, plan_y: 6 };
    input.tables[2] = { ...itemAt(input.tables, 2), plan_shape: "long", plan_rotation: 90 };
    input.room = {
      width: 18,
      length: 12,
      saved: true,
      features: [
        { id: 1, kind: "dance_floor", label: null, x: 12, y: 7, width: 5, length: 4, rotation: 0 },
        { id: 2, kind: "other", label: "Fântână", x: 3, y: 10, width: 2, length: 1.5, rotation: 45 },
      ],
    };
    const pages = await pageTexts(await buildSeatingPdf(input, FONTS));
    const text = pages.join("\n");
    for (const expected of ["VĂZUT DE SUS", "Planul sălii", "18 m", "12 m", "Ring de dans", "Fântână"])
      expect(text).toContain(expected);
    // The plan comes before the table cards.
    expect(text.indexOf("Planul sălii")).toBeLessThan(text.indexOf("LA MESE"));

    // No room plan given: no plan section.
    expect(await pdfText(await buildSeatingPdf(plan(), FONTS))).not.toContain("Planul sălii");
  });

  it("leaves out guests who declined and keeps plus-ones beside their guest", () => {
    const { seated, unseated } = seatingSummary(plan().tables, plan().guests);
    const table2 = seated.find((entry) => entry.table.id === 2)!;
    expect(table2.guests.map((g) => g.name)).toEqual(["Ștefan Țurcanu", "Ioana Țurcanu", "Mihai Pop"]);
    expect(unseated.map((g) => g.name)).toEqual(["Elena Fără Masă"]);
  });

  it("puts the wedding party table first and the parents' table second, whatever their numbers", () => {
    const tables = [
      aTable({ id: 2, name: "Prieteni", table_type: "guests", capacity: 10 }),
      aTable({ id: 5, name: null, table_type: "parents", capacity: 4 }),
      aTable({ id: 7, name: null, table_type: "wedding_party", capacity: 4 }),
    ];
    const guests = [
      guest(1, "Ana Mireasa", { table_id: 7, guest_type: "bride" }),
      guest(2, "Maria Mama", { table_id: 5 }),
      guest(3, "Dan Prieten", { table_id: 2 }),
    ];
    expect(seatingSummary(tables, guests).seated.map((entry) => entry.table.id)).toEqual([7, 5, 2]);
  });

  it("marks vegetarian menus and guests who have not replied", async () => {
    setCurrentLang("en");
    const text = await pdfText(await buildSeatingPdf(plan(), FONTS));
    expect(text).toContain("veg");
    expect(text).toContain("* has not replied yet");
    expect(text).toContain("2 standard, 1 vegetarian menus");
  });

  it("counts chairs with the children, and says how many menus aren't sure yet", async () => {
    setCurrentLang("en");
    const input = plan();
    input.guests = input.guests.map((one) =>
      one.id === 3 ? { ...one, children_count: 2, children_menus: ["child", "vegetarian"] } : one,
    );
    const [first = "", ...others] = await pageTexts(await buildSeatingPdf(input, FONTS));
    const lines = first.split("\n").filter((words) => words.trim());
    const after = (label: string) => lines.slice(lines.indexOf(label) + 1, lines.indexOf(label) + 4).join(" ");
    // Five guests and two children sit at the tables: seven chairs, nothing cut off.
    expect(after("Guests seated")).toContain("7 5 adults · 2 children");
    expect(after("Standard menus")).toContain("5 3 confirmed, 2 awaiting");
    expect(after("Children's menus")).toContain("2 0 confirmed, 2 awaiting");
    expect(others.join("\n").replace(/\s+/g, " ")).toContain("(3 menus not confirmed)");
  });

  it("follows the language", async () => {
    setCurrentLang("en");
    const bytes = await buildSeatingPdf(plan(), FONTS);
    const text = await pdfText(bytes);
    expect((await PDFDocument.load(bytes)).getTitle()).toBe("Seating plan");
    for (const expected of [
      "Seating plan",
      "Guests seated",
      "Tables in use",
      "2 of 3",
      "Table 1 · Prezidiu",
      "Without a table (1)",
      "Guests A to Z",
      "Page 1 of 3",
    ]) {
      expect(text).toContain(expected);
    }
    expect(text).not.toContain("Masa");
  });

  it("works with no tables, nobody seated, or everyone seated", async () => {
    setCurrentLang("en");
    const none = (
      await pageTexts(await buildSeatingPdf({ tables: [], guests: [], generatedOn: "2026-12-17" }, FONTS))
    ).join("\n");
    expect(none).toContain("No tables yet");
    expect(none).not.toContain("Without a table (");
    expect(none).not.toContain("Guests A to Z");

    const unseated = plan().guests.map((g) => ({ ...g, table_id: null }));
    const nobody = (
      await pageTexts(await buildSeatingPdf({ ...plan(), guests: unseated, eventLine: null }, FONTS))
    ).join("\n");
    expect(nobody).toContain("No one is seated yet.");
    expect(nobody).toContain("0 of 3");

    const all = plan().guests.filter((g) => g.id !== 7);
    const everyone = await pdfText(await buildSeatingPdf({ ...plan(), guests: all }, FONTS));
    // Nobody left to seat: no "without a table" list at all.
    expect(everyone).not.toContain("Without a table (");
    expect(everyone).not.toContain("STILL TO SEAT");
  });

  it("spreads a big plan over numbered pages with every guest once per section", async () => {
    setCurrentLang("en");
    const tables = Array.from({ length: 30 }, (_, index) =>
      aTable({ id: index + 1, name: `T${index + 1}`, table_type: "guests", capacity: 10 }),
    );
    const guests = Array.from({ length: 300 }, (_, index) =>
      guest(index + 1, `Guest${String(index + 1).padStart(3, "0")} ${"Longname ".repeat(index % 4)}`, {
        table_id: (index % 30) + 1,
        menu_type: index % 7 === 0 ? "vegetarian" : "standard",
      }),
    );
    const pages = await pageTexts(await buildSeatingPdf({ tables, guests, generatedOn: "2026-12-17" }, FONTS));
    expect(pages.length).toBeGreaterThan(4);
    pages.forEach((page, index) => expect(page).toContain(`Page ${index + 1} of ${pages.length}`));
    const all = pages.join("\n");
    // Once on its table card and once in the A–Z list.
    for (const name of ["Guest001", "Guest150", "Guest300"]) expect(count(all, name)).toBe(2);
    expect(all).toContain("Table 30 · T30");
    expect(all).toContain("30 of 30");
  });

  it("starts every section on a page of its own", async () => {
    setCurrentLang("en");
    const input = plan();
    input.room = { saved: true, width: 20, length: 14, features: [] };
    const pages = await pageTexts(await buildSeatingPdf(input, FONTS));
    // The first page: summary, menus, tables at a glance and who has no table yet.
    for (const expected of [
      "Guests seated",
      "Vegetarian menus",
      "Tables at a glance",
      "Table 3 · Familia",
      "0/8 seats taken",
      "STILL TO SEAT",
      "Elena Fără Masă *",
    ]) {
      expect(pages[0]).toContain(expected);
    }
    // Then the room plan, what to set up, the table cards and the A–Z list, each starting a page.
    const eyebrows = ["FROM ABOVE", "TO SET UP", "AT THE TABLES", "FIND A SEAT"];
    eyebrows.forEach((eyebrow, number) => {
      const index = pages.findIndex((page) => page.includes(eyebrow));
      expect(index).toBe(number + 1);
      // The section heading is the first thing on its page.
      expect(itemAt(pages, index).trimStart().startsWith(eyebrow)).toBe(true);
    });
    expect(pages).toHaveLength(5);
  });

  it("moves a table card that does not fit whole to the next page", async () => {
    setCurrentLang("en");
    const tables = Array.from({ length: 30 }, (_, index) =>
      aTable({ id: index + 1, name: `T${index + 1}`, table_type: "guests", capacity: 10 }),
    );
    const guests = Array.from({ length: 300 }, (_, index) =>
      guest(index + 1, `Guest${String(index + 1).padStart(3, "0")}`, { table_id: (index % 30) + 1 }),
    );
    const pages = await pageTexts(await buildSeatingPdf({ tables, guests, generatedOn: "2026-12-17" }, FONTS));
    const all = pages.join("\n");
    expect(all).not.toContain("(continued)");
    for (const table of tables) {
      // Page 1 has the tiles; the cards come after.
      const cardPage = pages.slice(1).find((page) => page.includes(`Table ${table.id} · T${table.id}\n`));
      expect(cardPage).toBeDefined();
      // Every guest of the table is on the same page as its title.
      guests.filter((entry) => entry.table_id === table.id).forEach((entry) => expect(cardPage).toContain(entry.name));
    }
  });

  it("splits a table too long for one column, repeating its title", async () => {
    setCurrentLang("en");
    const tables = [aTable({ id: 1, name: "Huge", table_type: "guests", capacity: 120 })];
    const guests = Array.from({ length: 120 }, (_, index) =>
      guest(index + 1, `Person${String(index + 1).padStart(3, "0")}`, { table_id: 1 }),
    );
    const pages = await pageTexts(await buildSeatingPdf({ tables, guests, generatedOn: "2026-12-17" }, FONTS));
    const all = pages.join("\n");
    expect(all).toContain("Table 1 · Huge (continued)");
    for (let n = 1; n <= 120; n++) expect(count(all, `Person${String(n).padStart(3, "0")}`)).toBe(2);
    // The menu summary closes the card once, after the last guest.
    expect(count(all, "120 standard, 0 vegetarian menus")).toBe(1);
  });

  it("does not fail on characters the font lacks, line breaks or very long names", async () => {
    setCurrentLang("ro");
    const input = plan();
    input.guests.push(guest(20, `🎉 Petrică\t${"x".repeat(200)}\nPopescu`, { table_id: 3 }));
    const text = (await pageTexts(await buildSeatingPdf(input, FONTS))).join("");
    expect(text).toContain("Petrică");
    expect(text.replace(/\s/g, "")).toContain("x".repeat(200));
    expect(text).toContain("Masa 3 · Familia");
  });
});
