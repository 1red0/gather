/**
 * The budget as a PDF file: totals, cost per category, what is owed to
 * each vendor and the itemised estimate, laid out for A4 paper.
 *
 * Built in the browser with pdf-lib so the file uses exactly what the
 * Budget page shows (the selected venue, currency and language). The fonts
 * (DejaVu Sans, in public/fonts) are embedded and subset, so Romanian
 * diacritics print correctly in every PDF viewer.
 */
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage, type RGB } from "pdf-lib";

import { formatDate } from "@/lib/client/format";
import { choiceLabel } from "@/lib/client/resources";
import { describePeople } from "@/lib/client/seating";
import { currentLang, t, tn } from "@/lib/i18n";

import { venueFees, type ExpenseReport, type GiftSummary, type PaymentReport } from "./expenses";

export interface ExpensesPdfInput {
  report: ExpenseReport;
  payments: PaymentReport;
  gifts: GiftSummary;
  /** RON for one euro: every amount is shown in RON with its EUR equivalent. */
  ronPerEur: number;
  /** Exchange-rate sentence, as shown on the page. */
  rateNote: string;
  /** "Saturday, 12 September 2027 · Restaurant, Street 1", when known. */
  eventLine?: string | null;
  /** YYYY-MM-DD. */
  generatedOn: string;
}

export interface PdfFonts {
  regular: ArrayBuffer | Uint8Array;
  bold: ArrayBuffer | Uint8Array;
}

// A4 in points.
const PAGE_WIDTH = 595.28;
const PAGE_HEIGHT = 841.89;
const MARGIN = 42;
const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
const FOOTER_SPACE = 34;

const hex = (value: string): RGB => {
  const number = Number.parseInt(value.slice(1), 16);
  return rgb(((number >> 16) & 255) / 255, ((number >> 8) & 255) / 255, (number & 255) / 255);
};
const INK = hex("#1d2b24");
const MUTED = hex("#6b7a71");
const FOREST = hex("#203a2f");
const LINE = hex("#d2dacd");
const SOFT = hex("#f3f5ee");
const LEAF = hex("#7fa36a");
const EUR_COLOR = hex("#8b735c");

interface Column {
  header: string;
  /** Share of the content width. */
  width: number;
  align?: "left" | "right";
}

/** An amount in RON, printed with its EUR equivalent below it. */
interface MoneyCell {
  ron: number;
}
type Cell = string | MoneyCell;

interface TableRow {
  cells: Cell[];
  bold?: boolean;
  muted?: boolean;
}

/** User text on one line: PDF text has no line breaks or tabs. */
const clean = (value: unknown) => String(value ?? "").replace(/\s+/g, " ").trim();

const ronFormat = new Intl.NumberFormat("ro-RO", { style: "currency", currency: "RON" });
const eurFormat = new Intl.NumberFormat("de-DE", { style: "currency", currency: "EUR" });

/** RON amounts as the PDF writes them; use it for the report's calculation text too. */
export const formatRon = (amount: number) => ronFormat.format(amount);

/** Lays out pages top to bottom, starting a new page when one is full. */
class Writer {
  page!: PDFPage;
  y = 0;

  constructor(
    readonly doc: PDFDocument,
    readonly regular: PDFFont,
    readonly bold: PDFFont,
    readonly ronPerEur: number,
  ) {
    this.newPage();
  }

  ron(amount: number) {
    return ronFormat.format(amount);
  }

  eur(ronAmount: number) {
    return eurFormat.format(ronAmount / this.ronPerEur);
  }

  newPage() {
    this.page = this.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    this.y = PAGE_HEIGHT - MARGIN;
  }

  /** Starts a new page unless `height` more points fit on this one. */
  ensure(height: number) {
    if (this.y - height < MARGIN + FOOTER_SPACE) this.newPage();
  }

  text(value: string, x: number, size: number, options: { font?: PDFFont; color?: RGB } = {}) {
    this.page.drawText(value, { x, y: this.y - size, size, font: options.font ?? this.regular, color: options.color ?? INK });
  }

  /** Splits text into lines no wider than `width`; very long words are cut. */
  wrap(value: string, font: PDFFont, size: number, width: number): string[] {
    const lines: string[] = [];
    let line = "";
    const fits = (candidate: string) => font.widthOfTextAtSize(candidate, size) <= width;
    for (const word of clean(value).split(" ")) {
      const candidate = line ? `${line} ${word}` : word;
      if (fits(candidate)) {
        line = candidate;
        continue;
      }
      if (line) lines.push(line);
      line = "";
      let rest = word;
      while (rest && !fits(rest)) {
        // Longest prefix that fits (at least one character), found by halving.
        let cut = 1;
        let high = rest.length - 1;
        while (cut < high) {
          const mid = Math.ceil((cut + high) / 2);
          if (fits(rest.slice(0, mid))) cut = mid;
          else high = mid - 1;
        }
        lines.push(rest.slice(0, cut));
        rest = rest.slice(cut);
      }
      line = rest;
    }
    if (line || !lines.length) lines.push(line);
    return lines;
  }

  paragraph(value: string, size = 9, color = MUTED) {
    for (const line of this.wrap(value, this.regular, size, CONTENT_WIDTH)) {
      this.ensure(size + 3);
      this.text(line, MARGIN, size, { color });
      this.y -= size + 3;
    }
  }

  heading(eyebrow: string, title: string) {
    // Keep a heading with at least the first rows below it.
    this.ensure(80);
    this.y -= 14;
    this.text(eyebrow, MARGIN, 7.5, { font: this.bold, color: hex("#8b735c") });
    this.y -= 12;
    this.text(title, MARGIN, 14, { font: this.bold, color: FOREST });
    this.y -= 22;
  }

  table(columns: Column[], rows: TableRow[], empty: string) {
    const size = 8.5;
    const pad = 5;
    const lineHeight = size + 3;
    const widths = columns.map((column) => column.width * CONTENT_WIDTH);
    const xs = widths.map((_, index) => MARGIN + widths.slice(0, index).reduce((sum, width) => sum + width, 0));

    const subSize = 7;
    const drawRow = (cells: Cell[], options: { header?: boolean; bold?: boolean; muted?: boolean; shade?: boolean }) => {
      const font = options.header || options.bold ? this.bold : this.regular;
      const lines = cells.map((cell, index) =>
        typeof cell === "string" ? this.wrap(cell, font, size, widths[index] - pad * 2) : [this.ron(cell.ron)],
      );
      const hasMoney = cells.some((cell) => typeof cell !== "string");
      const textHeight = Math.max(...lines.map((cellLines) => cellLines.length)) * lineHeight;
      const height = Math.max(textHeight, hasMoney ? lineHeight + subSize + 2 : 0) + pad * 2 - 3;
      if (this.y - height < MARGIN + FOOTER_SPACE) {
        this.newPage();
        if (!options.header) drawRow(columns.map((column) => column.header), { header: true });
      }
      if (options.header || options.shade) {
        this.page.drawRectangle({ x: MARGIN, y: this.y - height, width: CONTENT_WIDTH, height, color: options.header ? FOREST : SOFT });
      }
      const place = (index: number, text: string, textFont: PDFFont, textSize: number) => {
        const width = textFont.widthOfTextAtSize(text, textSize);
        return columns[index].align === "right" ? xs[index] + widths[index] - pad - width : xs[index] + pad;
      };
      lines.forEach((cellLines, index) => {
        cellLines.forEach((line, lineIndex) => {
          this.page.drawText(line, {
            x: place(index, line, font, size),
            y: this.y - pad - size + 1 - lineIndex * lineHeight,
            size,
            font,
            color: options.header ? rgb(1, 1, 1) : options.muted ? MUTED : INK,
          });
        });
        const cell = cells[index];
        if (typeof cell !== "string") {
          // The EUR equivalent, smaller and lighter, under the RON amount.
          const eur = this.eur(cell.ron);
          this.page.drawText(eur, {
            x: place(index, eur, this.regular, subSize),
            y: this.y - pad - size + 1 - lineHeight - 1,
            size: subSize,
            font: this.regular,
            color: EUR_COLOR,
          });
        }
      });
      this.y -= height;
      if (!options.header) {
        this.page.drawLine({ start: { x: MARGIN, y: this.y }, end: { x: MARGIN + CONTENT_WIDTH, y: this.y }, thickness: 0.5, color: LINE });
      }
    };

    drawRow(columns.map((column) => column.header), { header: true });
    if (!rows.length) {
      // The empty message spans the whole table.
      this.y -= 6;
      this.paragraph(empty, size);
      this.y -= 3;
      this.page.drawLine({ start: { x: MARGIN, y: this.y }, end: { x: MARGIN + CONTENT_WIDTH, y: this.y }, thickness: 0.5, color: LINE });
      return;
    }
    for (const row of rows) drawRow(row.cells, { bold: row.bold, muted: row.muted, shade: row.bold });
  }

  /** Label/value boxes, two per row. */
  metrics(items: Array<{ label: string; ron: number; note?: string }>) {
    const gap = 10;
    const width = (CONTENT_WIDTH - gap) / 2;
    const height = 50;
    for (let index = 0; index < items.length; index += 2) {
      this.ensure(height + gap);
      items.slice(index, index + 2).forEach((item, column) => {
        const x = MARGIN + column * (width + gap);
        this.page.drawRectangle({ x, y: this.y - height, width, height, color: SOFT, borderColor: LINE, borderWidth: 0.5 });
        this.page.drawText(clean(item.label), { x: x + 10, y: this.y - 15, size: 8, font: this.regular, color: MUTED });
        // RON large, the EUR equivalent beside it on the same baseline.
        const ron = this.ron(item.ron);
        this.page.drawText(ron, { x: x + 10, y: this.y - 32, size: 14, font: this.bold, color: INK });
        const ronWidth = this.bold.widthOfTextAtSize(ron, 14);
        this.page.drawText(`≈ ${this.eur(item.ron)}`, { x: x + 10 + ronWidth + 8, y: this.y - 32, size: 9.5, font: this.regular, color: EUR_COLOR });
        if (item.note) {
          const note = this.wrap(item.note, this.regular, 7, width - 20)[0];
          this.page.drawText(note, { x: x + 10, y: this.y - 44, size: 7, font: this.regular, color: MUTED });
        }
      });
      this.y -= height + gap;
    }
  }

  /** "Page 1 of 3" and the title at the bottom of every page. */
  footers(title: string) {
    const pages = this.doc.getPages();
    pages.forEach((page, index) => {
      const label = t("Page {n} of {total}", { n: index + 1, total: pages.length });
      page.drawLine({ start: { x: MARGIN, y: MARGIN + 14 }, end: { x: PAGE_WIDTH - MARGIN, y: MARGIN + 14 }, thickness: 0.5, color: LINE });
      page.drawText(title, { x: MARGIN, y: MARGIN, size: 7.5, font: this.regular, color: MUTED });
      const width = this.regular.widthOfTextAtSize(label, 7.5);
      page.drawText(label, { x: PAGE_WIDTH - MARGIN - width, y: MARGIN, size: 7.5, font: this.regular, color: MUTED });
    });
  }
}

/** The PDF file's bytes. */
export async function buildExpensesPdf(input: ExpensesPdfInput, fonts: PdfFonts): Promise<Uint8Array> {
  const { report, payments, gifts } = input;
  const money = (ron: number): MoneyCell => ({ ron });
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const regular = await doc.embedFont(fonts.regular, { subset: true });
  const bold = await doc.embedFont(fonts.bold, { subset: true });
  const title = t("Wedding budget");
  doc.setTitle(title);
  doc.setCreator("Gather");
  doc.setProducer("Gather");
  doc.setLanguage(currentLang());

  const w = new Writer(doc, regular, bold, input.ronPerEur);

  // Header
  w.text("GATHER", MARGIN, 8, { font: bold, color: LEAF });
  const generated = t("Generated on {date}", { date: formatDate(input.generatedOn) });
  w.page.drawText(generated, {
    x: PAGE_WIDTH - MARGIN - regular.widthOfTextAtSize(generated, 8),
    y: w.y - 8,
    size: 8,
    font: regular,
    color: MUTED,
  });
  w.y -= 16;
  w.text(title, MARGIN, 24, { font: bold, color: FOREST });
  w.y -= 32;
  if (input.eventLine) {
    w.paragraph(input.eventLine, 10, INK);
    w.y -= 2;
  }
  w.paragraph(`${t("Amounts in RON, with the EUR equivalent next to or under each one.")} ${input.rateNote}`, 8);
  w.paragraph(
    t("Every venue is added by its type: the restaurant charges menus and drinks for the {n} guests who replied yes ({people}); the church and City Hall add their fees.", {
      n: report.guestCount,
      people: describePeople({ adults: report.confirmedCount, children: report.childrenCount, total: report.guestCount }),
    }) +
      (report.teamMenus.total > 0
        ? ` ${tn(report.teamMenus.total, "The restaurant also serves {n} menu to the vendors' teams (entertainment, photo + video).", "The restaurant also serves {n} menus to the vendors' teams (entertainment, photo + video).")}`
        : ""),
    8,
  );
  w.y -= 4;
  w.page.drawLine({ start: { x: MARGIN, y: w.y }, end: { x: PAGE_WIDTH - MARGIN, y: w.y }, thickness: 1.5, color: FOREST });
  w.y -= 12;

  // Totals
  w.metrics([
    { label: t("Estimated total"), ron: report.total, note: t("Known costs only; unpriced items are excluded.") },
    { label: t("Paid so far"), ron: payments.totalPaid, note: t("Deposits and payments entered on vendors") },
    { label: t("Still to pay"), ron: payments.totalRemaining, note: t("Priced items only") },
    {
      label: t("Gifts received"),
      ron: gifts.total,
      note: tn(gifts.givers, "{n} guest with a gift recorded", "{n} guests with a gift recorded"),
    },
    {
      label: t("Gifts minus costs"),
      ron: gifts.balance,
      note:
        gifts.costPerGuest == null
          ? t("No confirmed guests yet")
          : t("{amount} per confirmed guest", { amount: `${w.ron(gifts.costPerGuest)} (${w.eur(gifts.costPerGuest)})` }),
    },
  ]);

  // Venues
  w.heading(t("ALL VENUES INCLUDED"), t("Venues"));
  w.table(
    [
      { header: t("Venue"), width: 0.36 },
      { header: t("Venue type"), width: 0.2 },
      { header: t("Priced by"), width: 0.26 },
      { header: t("Estimate"), width: 0.18, align: "right" },
    ],
    report.venues.length
      ? [
          ...report.venues.map(({ venue, type, cost }) => ({
            cells: [
              clean(venue.name),
              choiceLabel("venue_type", type),
              type === "restaurant"
                ? tn(report.guestCount, "Menus and drinks, {n} guest", "Menus and drinks, {n} guests")
                : venueFees(venue).length
                  ? tn(venueFees(venue).length, "{n} fee", "{n} fees")
                  : t("No fees"),
              cost == null ? t("Not priced") : money(cost),
            ],
            muted: cost == null,
          })),
          {
            cells: [t("Total"), "", "", money(report.venues.reduce((sum, { cost }) => sum + (cost ?? 0), 0))],
            bold: true,
          },
        ]
      : [],
    t("No venues yet."),
  );

  // By category
  w.heading(t("BY CATEGORY"), t("Cost breakdown"));
  const share = (amount: number) => (report.total > 0 ? `${Math.round((amount / report.total) * 100)}%` : "—");
  w.table(
    [
      { header: t("Category"), width: 0.6 },
      { header: t("Share"), width: 0.15, align: "right" },
      { header: t("Estimate"), width: 0.25, align: "right" },
    ],
    [
      ...report.categories.map((category) => ({ cells: [t(category.name), share(category.amount), money(category.amount)] })),
      { cells: [t("Total"), report.total > 0 ? "100%" : "—", money(report.total)], bold: true },
    ],
    "",
  );

  // Payments
  w.heading(t("WHAT IS OWED"), t("Payments"));
  w.table(
    [
      { header: t("Item"), width: 0.25 },
      { header: t("Category"), width: 0.13 },
      { header: t("Next due"), width: 0.14 },
      { header: t("Cost"), width: 0.16, align: "right" },
      { header: t("Paid"), width: 0.16, align: "right" },
      { header: t("Remaining"), width: 0.16, align: "right" },
    ],
    payments.lines.length
      ? [
          ...payments.lines.map((line) => ({
            cells: [
              clean(line.item),
              line.subcategory ? `${t(line.category)} · ${clean(line.subcategory)}` : t(line.category),
              line.status === "paid"
                ? t("Paid")
                : [line.status === "partial" ? t("Partly paid") : null, line.due_date ? formatDate(line.due_date) : t("No date")]
                    .filter(Boolean)
                    .join(" · "),
              line.cost == null ? t("Not priced") : money(line.cost),
              money(line.paid),
              line.remaining == null ? "—" : money(line.remaining),
            ],
            muted: line.status === "paid",
          })),
          {
            cells: [t("Total"), "", "", money(report.total), money(payments.totalPaid), money(payments.totalRemaining)],
            bold: true,
          },
        ]
      : [],
    t("No vendors or items yet."),
  );

  // Itemised
  w.heading(t("ITEMIZED"), t("Cost details"));
  w.table(
    [
      { header: t("Category"), width: 0.15 },
      { header: t("Item"), width: 0.31 },
      { header: t("Calculation"), width: 0.36 },
      { header: t("Estimate"), width: 0.18, align: "right" },
    ],
    report.rows.length
      ? [
          ...report.rows.map((row) => ({
            cells: [row.subcategory ? `${t(row.category)} · ${clean(row.subcategory)}` : t(row.category), clean(row.item), clean(row.basis), row.amount == null ? t("Not priced") : money(row.amount)],
            muted: row.amount == null,
          })),
          { cells: [t("Total"), "", "", money(report.total)], bold: true },
        ]
      : [],
    t("No priced items yet. Add prices to attire, decor, entertainment, or photo + video records."),
  );

  w.footers(`Gather · ${title}`);
  return doc.save();
}

let fontCache: Promise<PdfFonts> | null = null;

function loadFonts(): Promise<PdfFonts> {
  const load = async (name: string) => {
    const response = await fetch(`/fonts/${name}`);
    if (!response.ok) throw new Error(`Font ${name} could not be loaded (${response.status})`);
    return response.arrayBuffer();
  };
  fontCache ??= Promise.all([load("DejaVuSans.ttf"), load("DejaVuSans-Bold.ttf")])
    .then(([regular, bold]) => ({ regular, bold }))
    .catch((error) => {
      fontCache = null;
      throw error;
    });
  return fontCache;
}

/** Builds the PDF and saves it through the browser's download. */
export async function downloadExpensesPdf(input: ExpensesPdfInput): Promise<void> {
  const bytes = await buildExpensesPdf(input, await loadFonts());
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = t("wedding-budget-{date}.pdf", { date: input.generatedOn });
  document.body.append(link);
  link.click();
  link.remove();
  // Give the browser time to start the download before releasing the file.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
