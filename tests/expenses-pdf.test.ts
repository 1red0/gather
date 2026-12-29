/**
 * The budget PDF: it opens, holds the same figures as the Budget page,
 * keeps Romanian diacritics, follows the chosen language and currency, and
 * spreads long reports over several pages with numbered footers.
 */
import type { PlannerData } from "@/shared/domain/records";
import fs from "node:fs";
import path from "node:path";

import { getDocument } from "pdfjs-dist/legacy/build/pdf.mjs";
import { PDFDocument } from "pdf-lib";
import { afterEach, describe, expect, it } from "vitest";

import { buildExpenseReport } from "@/features/expenses/model/expense-report";
import { buildGiftSummary } from "@/features/expenses/model/gift-summary";
import { buildPaymentReport } from "@/features/expenses/model/payment-report";
import { compareVenues } from "@/features/expenses/model/venue-choice";
import { buildExpensesPdf, type ExpensesPdfInput } from "@/features/expenses/pdf/expenses-pdf";
import { dataInRon } from "@/features/expenses/model/item-money";
import { compareWithBudget } from "@/features/expenses/model/wedding-budget";
import type { Currency } from "@/shared/domain/currency";
import { setCurrentLang } from "@/shared/i18n";
import { aDecoration, aGuest, aPhotoVideo, aVenue, anAttire, anEntertainment } from "./records";

const fontDir = path.resolve(import.meta.dirname, "../public/fonts");
const fonts = {
  regular: fs.readFileSync(path.join(fontDir, "DejaVuSans.ttf")),
  bold: fs.readFileSync(path.join(fontDir, "DejaVuSans-Bold.ttf")),
};

const ron = new Intl.NumberFormat("ro-RO", { style: "currency", currency: "RON" });
const eur = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });
const formatRon = (value: number) => ron.format(value);
const ronText = (value: number) => plain(formatRon(value));

function plannerData(overrides: Partial<PlannerData> = {}): PlannerData {
  return {
    guests: [
      aGuest({ id: 1, name: "Ștefan Țurcanu", rsvp_status: "yes", menu_type: "standard", gift_amount: 1000 }),
      aGuest({ id: 2, name: "Ana", rsvp_status: "yes", menu_type: "vegetarian" }),
      aGuest({ id: 3, name: "Mihai", rsvp_status: "pending", menu_type: "standard" }),
    ],
    tables: [],
    venues: [
      aVenue({
        id: 7,
        name: "Conacul Bălănești",
        price_menu_standard: 300,
        price_menu_vegetarian: 250,
        price_drinks: 100,
        drinks_price_mode: "fixed_per_person",
        amount_paid: 500,
        due_date: "2027-05-01",
      }),
    ],
    attires: [
      anAttire({
        id: 1,
        attire_type: "bride",
        description: "Rochie de mireasă cu dantelă",
        price: 4000,
        amount_paid: 4000,
      }),
    ],
    decorations: [aDecoration({ id: 1, name: "Lumânări", price: 20, quantity: 10 })],
    entertainments: [anEntertainment({ id: 1, type: "music", description: "DJ\tnight\nset", price: null })],
    "photo-videos": [
      aPhotoVideo({
        id: 1,
        type: "photography",
        description: "Fotograf",
        price: 3000,
        amount_paid: 1000,
        due_date: "2027-03-01",
      }),
    ],
    "other-expenses": [],
    tasks: [],
    ...overrides,
  };
}

const RATE = 5;
const eurText = (ron: number) => plain(eur.format(ron / RATE));

function input(data: PlannerData, currency: Currency = "RON"): ExpensesPdfInput {
  const report = buildExpenseReport(data, formatRon);
  const figures = {
    report,
    payments: buildPaymentReport(data, report),
    gifts: buildGiftSummary(data, report),
    venues: compareVenues(data),
    budget: null,
  };
  return {
    ...figures,
    inOther: figures,
    currency,
    ronPerEur: RATE,
    rateNote: "Curs EUR/RON: 1 EUR = 5 RON",
    eventLine: "Sâmbătă, 12 septembrie 2027 · Conacul Bălănești, Strada Mare 1",
    generatedOn: "2026-12-17",
  };
}

/** Amounts as they read back from the PDF. */
const plain = (value: string) => value.replace(/[\u00a0\u202f]/g, " ");

/** The text of each page, as a PDF reader extracts it. */
async function pageTexts(bytes: Uint8Array): Promise<string[]> {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: false });
  const pdf = await task.promise;
  const pages: string[] = [];
  for (let number = 1; number <= pdf.numPages; number++) {
    const content = await (await pdf.getPage(number)).getTextContent();
    // Non-breaking spaces (used in amounts) read back as plain spaces.
    pages.push(
      content.items
        .map((item) => ("str" in item ? item.str : ""))
        .join("\n")
        .replace(/[\u00a0\u202f]/g, " "),
    );
  }
  await task.destroy();
  return pages;
}

afterEach(() => setCurrentLang("ro"));

describe("budget PDF", () => {
  it("is a valid A4 PDF with the page's totals, in Romanian with diacritics", async () => {
    setCurrentLang("ro");
    const data = plannerData();
    const pdfInput = input(data);
    const bytes = await buildExpensesPdf(pdfInput, fonts);

    expect(Buffer.from(bytes.slice(0, 5)).toString()).toBe("%PDF-");
    const parsed = await PDFDocument.load(bytes);
    expect(parsed.getTitle()).toBe("Bugetul nunții");
    const { width, height } = parsed.getPage(0).getSize();
    expect([Math.round(width), Math.round(height)]).toEqual([595, 842]);

    const text = (await pageTexts(bytes)).join("\n");
    // Venue: 300 + 250 menus + 2 × 100 drinks = 750; attire 4000; decor 200; photo 3000.
    expect(pdfInput.report.total).toBe(7950);
    for (const expected of [
      "Bugetul nunții",
      "Generat pe",
      "Sâmbătă, 12 septembrie 2027 · Conacul Bălănești, Strada Mare 1",
      "Total estimat",
      ronText(7950),
      "Plătit până acum",
      ronText(5500),
      "Rămas de plată",
      ronText(2450),
      ronText(1000),
      "Se adaugă câte o locație de fiecare fel",
      "Meniuri și băuturi, 2 invitați",
      "Plătit parțial",
      "Rochie de mireasă cu dantelă",
      "Lumânări",
      "Pagina 1 din",
    ]) {
      expect(text).toContain(expected);
    }
    // Every category of the breakdown, with its share of the total.
    expect(text).toContain("Ținute");
    expect(text).toContain("Fără preț");
    expect(text).toContain("50%");
    // Line breaks and tabs in user text are flattened.
    expect(text).toContain("DJ night set");
  });

  it("follows the language", async () => {
    setCurrentLang("en");
    const bytes = await buildExpensesPdf(input(plannerData()), fonts);
    const text = (await pageTexts(bytes)).join("\n");

    expect((await PDFDocument.load(bytes)).getTitle()).toBe("Wedding budget");
    for (const expected of [
      "Wedding budget",
      "Estimated total",
      "Cost breakdown",
      "Payments",
      "Cost details",
      "Page 1 of",
      "Amounts in RON, with the EUR equivalent",
    ]) {
      expect(text).toContain(expected);
    }
    expect(text).not.toContain("Bugetul");
  });

  it("shows every amount in RON and in EUR", async () => {
    setCurrentLang("ro");
    const bytes = await buildExpensesPdf(input(plannerData()), fonts);
    const text = (await pageTexts(bytes)).join("\n");

    // Totals: 7950 RON = 1590 EUR at 5 RON per euro, both beside each other.
    expect(text).toContain(ronText(7950));
    expect(text).toContain(`≈ ${eurText(7950)}`);
    // Paid, still to pay, gifts and their balance.
    for (const ron of [5500, 2450, 1000, -6950]) {
      expect(text).toContain(ronText(ron));
      expect(text).toContain(eurText(ron));
    }
    // Table amounts carry the euro value under them: photo 3000 RON, decor 200 RON, venue 750 RON.
    for (const ron of [3000, 200, 750]) {
      const at = text.indexOf(ronText(ron));
      expect(at).toBeGreaterThan(-1);
      expect(text.slice(at, at + 60)).toContain(eurText(ron));
    }
    // Cost per confirmed guest in both currencies.
    expect(text).toContain(`${ronText(3975)} (${eurText(3975)})`);
  });

  it("puts euros first when they are the chosen currency", async () => {
    setCurrentLang("en");
    const text = (await pageTexts(await buildExpensesPdf(input(plannerData(), "EUR"), fonts))).join("\n");

    expect(text).toContain("Amounts in EUR, with the RON equivalent");
    expect(text).toContain(`≈ ${ronText(7950)}`);
    expect(text).toContain(`${eurText(3975)} (${ronText(3975)})`);
    const photo = text.indexOf(eurText(3000));
    expect(photo).toBeGreaterThan(-1);
    expect(text.slice(photo, photo + 60)).toContain(ronText(3000));
  });

  it("says how the costs stand against the budget, in both currencies", async () => {
    setCurrentLang("ro");
    const figures = input(plannerData());
    const withBudget = async (amount: number) => {
      const budget = compareWithBudget({ amount, currency: "RON" }, figures.report.total, RATE);
      return (
        await pageTexts(await buildExpensesPdf({ ...figures, budget, inOther: { ...figures.inOther, budget } }, fonts))
      )[0].replace(/\s+/g, " ");
    };
    const over = await withBudget(7000);
    expect(over).toContain("Buget total");
    expect(over).toContain(`Peste buget cu ${ronText(950)} (${eurText(950)})`);
    expect(await withBudget(8000)).toContain(`Mai ai ${ronText(50)} (${eurText(50)}) din buget`);
    expect((await pageTexts(await buildExpensesPdf(figures, fonts)))[0]).not.toContain("Buget total");
  });

  it("converts an item with a rate of its own at that rate, and says which", async () => {
    setCurrentLang("en");
    const photo = aPhotoVideo({
      id: 1,
      type: "photography",
      description: "Fotograf",
      currency: "EUR",
      price: 1000,
      rate_on: "2026-06-10",
      rate: 4.8,
      rest_rate_on: "today",
      payments: [],
    });
    const data = plannerData({
      guests: [],
      venues: [],
      attires: [],
      decorations: [],
      entertainments: [],
      "photo-videos": [photo],
    });
    const figures = (shown: Currency) => {
      const priced = dataInRon(data, RATE, shown);
      const report = buildExpenseReport(priced, formatRon);
      return {
        report,
        payments: buildPaymentReport(priced, report),
        budget: null,
        venues: [],
        gifts: buildGiftSummary(data, report),
      };
    };
    const text = (
      await pageTexts(await buildExpensesPdf({ ...input(data), ...figures("RON"), inOther: figures("EUR") }, fonts))
    ).join("\n");
    // 1,000 EUR in both: 4,800 RON as a cost, 5,000 RON left to pay today.
    expect(text).toContain(ronText(4800));
    expect(text).toContain(`≈ ${plain(eur.format(1000))}`);
    expect(text).not.toContain(plain(eur.format(960)));
    expect(text).toContain(ronText(5000));
    expect(text.replace(/\s+/g, " ")).toContain("4.8000 RON");
  });

  it("compares the venues of a type that has several, and leaves the section out otherwise", async () => {
    setCurrentLang("en");
    const { venues } = plannerData();
    const options = [
      venues[0],
      aVenue({ id: 8, name: "Lake Manor", price_menu_standard: 100, price_drinks: 0, is_option: true }),
    ];
    const text = (await pageTexts(await buildExpensesPdf(input(plannerData({ venues: options })), fonts))).join("\n");
    expect(text).toContain("Compare venues");
    expect(text.replace(/\s+/g, " ")).toContain("Conacul Bălănești (In the total)");
    expect(text.replace(/\s+/g, " ")).toContain(
      `Lake Manor (the total includes ${ronText(500)} already paid to another venue)`,
    );
    // Two menus at 100, and the total with them instead of the first one's 750, whose 500 already paid stay spent.
    expect(text).toContain(ronText(200));
    expect(text).toContain(ronText(7900));
    expect((await pageTexts(await buildExpensesPdf(input(plannerData()), fonts))).join("\n")).not.toContain(
      "Compare venues",
    );
  });

  it("works with no venue and no data at all", async () => {
    setCurrentLang("en");
    const empty = plannerData({
      guests: [],
      venues: [],
      attires: [],
      decorations: [],
      entertainments: [],
      "photo-videos": [],
    });
    const bytes = await buildExpensesPdf({ ...input(empty), eventLine: null }, fonts);
    const text = (await pageTexts(bytes)).join("\n");

    expect(text).toContain("No venues yet.");
    expect(text).toContain("No vendors or items yet.");
    expect(text).toContain("No priced items yet.");
    expect(text).toContain("No confirmed guests yet");
  });

  it("spreads long reports over pages, repeating table headers and numbering pages", async () => {
    setCurrentLang("en");
    const decorations = Array.from({ length: 120 }, (_, index) =>
      aDecoration({
        id: index + 1,
        name: `Decor item ${index + 1} ${"with a rather long description ".repeat(index % 3)}`,
        price: 10,
        quantity: 2,
      }),
    );
    const bytes = await buildExpensesPdf(input(plannerData({ decorations })), fonts);
    const pages = await pageTexts(bytes);

    expect(pages.length).toBeGreaterThan(3);
    pages.forEach((page, index) => expect(page).toContain(`Page ${index + 1} of ${pages.length}`));
    // Every item is present exactly once in each of the two item tables.
    const all = pages.join("\n");
    expect(all.match(/Decor item 120\b/g)).toHaveLength(2);
    // Continued tables repeat their header on the next page.
    expect(pages.filter((page) => page.includes("Decor item")).every((page) => page.includes("Item"))).toBe(true);
  });

  it("puts the short sections on the first page, under the totals", async () => {
    setCurrentLang("en");
    const pages = await pageTexts(await buildExpensesPdf(input(plannerData()), fonts));
    for (const expected of ["Estimated total", "ONE VENUE OF EACH TYPE", "BY CATEGORY"])
      expect(pages[0]).toContain(expected);
    expect(pages.length).toBeLessThanOrEqual(2);
  });

  // 22 items end the first page of a table exactly before its total.
  it.each([10, 22])("never leaves a heading without rows or a total alone (%i items)", async (count) => {
    setCurrentLang("en");
    const decorations = Array.from({ length: count }, (_, index) =>
      aDecoration({ id: index + 1, name: `Decor item ${index + 1}`, price: 10, quantity: 2 }),
    );
    const only = plannerData({
      guests: [],
      venues: [],
      attires: [],
      entertainments: [],
      "photo-videos": [],
      decorations,
    });
    for (const page of await pageTexts(await buildExpensesPdf(input(only), fonts))) {
      const lines = page.split("\n").map((line) => line.trim());
      const items = (from: number, to: number) =>
        lines.slice(from, to).filter((line) => line.startsWith("Decor item")).length;
      for (const heading of ["WHAT IS OWED", "ITEMIZED"]) {
        const at = lines.indexOf(heading);
        if (at >= 0) expect(items(at, lines.length)).toBeGreaterThanOrEqual(3);
      }
      // A total that opens a page has only the repeated table header above it.
      const total = lines.indexOf("Total");
      if (total >= 0) expect(lines.slice(0, total).some((line) => line.includes(" RON"))).toBe(true);
    }
  });

  it("does not fail on characters the font lacks or on very long words", async () => {
    setCurrentLang("ro");
    const decorations = [aDecoration({ id: 1, name: `🎉 Baloane ${"x".repeat(300)}`, price: 5, quantity: 1 })];
    const bytes = await buildExpensesPdf(input(plannerData({ decorations })), fonts);
    const text = (await pageTexts(bytes)).join("");
    expect(text).toContain("Baloane");
    expect(text.replace(/\s/g, "")).toContain("x".repeat(300));
  });
});
