/**
 * The budget as a PDF file: totals, cost per category, what is owed to
 * each vendor and the itemised estimate, laid out for A4 paper.
 *
 * Built in the browser with pdf-lib so the file uses exactly what the
 * Budget page shows (the venues that count, the chosen currency and the language), with
 * the other currency beside each amount. Page
 * layout, fonts, title block and footers come from the shared pdf-kit.ts.
 *
 * Sections follow one another on the same page, so the short tables don't
 * leave pages mostly empty (the seating plan starts each section on a new page).
 */
import type { PDFFont } from "pdf-lib";

import { formatDate } from "@/lib/client/format";
import { choiceLabel } from "@/lib/client/resources";
import { describePeople } from "@/lib/client/seating";
import { formatRonIn, type Currency } from "@/lib/domain/currency";
import { t, tn } from "@/lib/i18n";

import { venueFees, type ExpenseReport, type GiftSummary, type PaymentReport } from "./expenses";
import type { VenueComparison } from "./venue-choice";
import type { BudgetComparison } from "./wedding-budget";
import {
  COLORS,
  CONTENT_BOTTOM,
  CONTENT_WIDTH,
  MARGIN,
  PAGE_SPACE,
  SECTION_HEADING_SPACE,
  clean,
  createPdf,
  downloadPdfFile,
  loadPdfAssets,
  type PdfAssets,
  type PdfWriter,
} from "./pdf-kit";

/** The budget's figures, scaled for the currency they are shown in (see recordInRon). */
interface Figures {
  report: ExpenseReport;
  payments: PaymentReport;
  gifts: GiftSummary;
  /** The types with several venues, compared. */
  venues: VenueComparison[];
  /** Null without a budget. */
  budget: BudgetComparison | null;
}

export interface ExpensesPdfInput extends Figures {
  /** The same figures for the other currency: items with a rate of their own convert at that rate. */
  inOther: Figures;
  /** The chosen currency: every amount is shown in it, with its equivalent in the other one. */
  currency: Currency;
  /** RON for one euro. */
  ronPerEur: number;
  /** Exchange-rate sentence, as shown on the page. */
  rateNote: string;
  /** "Saturday, 12 September 2027 · Restaurant, Street 1", when known. */
  eventLine?: string | null;
  /** YYYY-MM-DD. */
  generatedOn: string;
}

const otherCurrency = (currency: Currency): Currency => (currency === "RON" ? "EUR" : "RON");

interface Column {
  header: string;
  /** Share of the content width. */
  width: number;
  align?: "left" | "right";
  /** Puts the other currency beside the amount instead of under it, for lower rows; needs a wide column. */
  oneLine?: boolean;
}

/** An amount held in RON, printed in the chosen currency with the other one below or beside it. */
interface MoneyCell {
  ron: number;
  /** The amount to convert for the other currency. */
  otherRon: number;
}
type Cell = string | MoneyCell;

interface TableRow {
  cells: Cell[];
  bold?: boolean;
  muted?: boolean;
}

interface RowStyle {
  header?: boolean;
  bold?: boolean;
  muted?: boolean;
  shade?: boolean;
}

// Table type and spacing, in points.
const SIZE = 8.5;
const SUB_SIZE = 7;
const PAD = 5;
const LINE_HEIGHT = SIZE + 3;

/** A table that takes up to a third of a page with its heading is kept on one page; a longer one may run over to the next. */
const KEEP_WHOLE = PAGE_SPACE / 3 - SECTION_HEADING_SPACE;
/** Rows a longer table shows under its heading before it may run over. */
const FIRST_ROWS = 3;

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** The budget's own blocks (money tables and totals in both currencies), drawn through the shared writer. */
class BudgetLayout {
  constructor(
    readonly w: PdfWriter,
    readonly currency: Currency,
    readonly ronPerEur: number,
  ) {}

  /** A RON amount in the chosen currency. */
  main(ron: number) {
    return formatRonIn(ron, this.currency, this.ronPerEur);
  }

  /** The same amount in the other currency. */
  other(ron: number) {
    return formatRonIn(ron, otherCurrency(this.currency), this.ronPerEur);
  }

  /** A row's text, wrapped to its columns, and the height it takes. */
  private measure(columns: Column[], cells: Cell[], style: RowStyle) {
    const font = style.header || style.bold ? this.w.bold : this.w.regular;
    const lines = cells.map((cell, index) =>
      typeof cell === "string"
        ? this.w.wrap(cell, font, SIZE, columns[index].width * CONTENT_WIDTH - PAD * 2)
        : [this.main(cell.ron)],
    );
    const hasMoney = cells.some((cell, index) => typeof cell !== "string" && !columns[index].oneLine);
    const textHeight = Math.max(...lines.map((cellLines) => cellLines.length)) * LINE_HEIGHT;
    const height = Math.max(textHeight, hasMoney ? LINE_HEIGHT + SUB_SIZE + 2 : 0) + PAD * 2 - 3;
    return { font, lines, height };
  }

  /**
   * A heading and its table, on the current page when enough of the table fits
   * there: all of a short one, the first rows of a longer one.
   */
  section(eyebrow: string, title: string, columns: Column[], rows: TableRow[], empty: string) {
    const w = this.w;
    const header = this.measure(
      columns,
      columns.map((column) => column.header),
      { header: true },
    ).height;
    const heights = rows.map((row) => this.measure(columns, row.cells, row).height);
    const whole = header + (rows.length ? sum(heights) : 30);
    w.flowSection(eyebrow, title, whole <= KEEP_WHOLE ? whole : header + sum(heights.slice(0, FIRST_ROWS)));
    this.table(columns, rows, heights, empty);
  }

  private table(columns: Column[], rows: TableRow[], heights: number[], empty: string) {
    const w = this.w;
    const widths = columns.map((column) => column.width * CONTENT_WIDTH);
    const xs = widths.map((_, index) => MARGIN + sum(widths.slice(0, index)));

    // One-line amounts: the widest amount sets where the other currency ends, so both line up down the table.
    const amounts = rows.flatMap(
      (row) => row.cells.filter((cell, index) => typeof cell !== "string" && columns[index].oneLine) as MoneyCell[],
    );
    const beside = Math.max(0, ...amounts.map((cell) => w.bold.widthOfTextAtSize(this.main(cell.ron), SIZE))) + 10;

    /** `room` is what must fit on the page: the row, and any row that has to stay with it. */
    const drawRow = (cells: Cell[], style: RowStyle, room = 0) => {
      const { font, lines, height } = this.measure(columns, cells, style);
      if (w.y - Math.max(height, room) < CONTENT_BOTTOM) {
        w.newPage();
        if (!style.header)
          drawRow(
            columns.map((column) => column.header),
            { header: true },
          );
      }
      if (style.header || style.shade) {
        w.page.drawRectangle({
          x: MARGIN,
          y: w.y - height,
          width: CONTENT_WIDTH,
          height,
          color: style.header ? COLORS.forest : COLORS.soft,
        });
      }
      const place = (index: number, text: string, textFont: PDFFont, textSize: number) => {
        const width = textFont.widthOfTextAtSize(text, textSize);
        return columns[index].align === "right" ? xs[index] + widths[index] - PAD - width : xs[index] + PAD;
      };
      lines.forEach((cellLines, index) => {
        cellLines.forEach((line, lineIndex) => {
          w.page.drawText(line, {
            x: place(index, line, font, SIZE),
            y: w.y - PAD - SIZE + 1 - lineIndex * LINE_HEIGHT,
            size: SIZE,
            font,
            color: style.header ? COLORS.white : style.muted ? COLORS.muted : COLORS.ink,
          });
        });
        const cell = cells[index];
        if (typeof cell !== "string") {
          // The other currency, smaller and lighter, under the main amount or to its left.
          const other = this.other(cell.otherRon);
          const { oneLine } = columns[index];
          w.page.drawText(other, {
            x: place(index, other, w.regular, SUB_SIZE) - (oneLine ? beside : 0),
            y: w.y - PAD - SIZE + 1 - (oneLine ? 0 : LINE_HEIGHT + 1),
            size: SUB_SIZE,
            font: w.regular,
            color: COLORS.clay,
          });
        }
      });
      w.y -= height;
      if (!style.header) w.rule();
    };

    drawRow(
      columns.map((column) => column.header),
      { header: true },
    );
    if (!rows.length) {
      // The empty message spans the whole table.
      w.y -= 6;
      w.paragraph(empty, SIZE);
      w.y -= 3;
      w.rule();
      return;
    }
    rows.forEach((row, index) => {
      // The total never stands alone at the top of a page: the row before it moves along.
      const room = index === rows.length - 2 ? heights[index] + heights[index + 1] : 0;
      drawRow(row.cells, { bold: row.bold, muted: row.muted, shade: row.bold }, room);
    });
  }

  /** Label/value boxes, two per row: the chosen currency large, the other beside it. */
  metrics(items: Array<{ label: string; note?: string } & MoneyCell>) {
    const w = this.w;
    const gap = 10;
    const width = (CONTENT_WIDTH - gap) / 2;
    const height = 50;
    for (let index = 0; index < items.length; index += 2) {
      w.ensure(height + gap);
      items.slice(index, index + 2).forEach((item, column) => {
        const x = MARGIN + column * (width + gap);
        w.page.drawRectangle({
          x,
          y: w.y - height,
          width,
          height,
          color: COLORS.soft,
          borderColor: COLORS.line,
          borderWidth: 0.5,
        });
        w.text(clean(item.label), x + 10, 8, { color: COLORS.muted, top: w.y - 7 });
        // The other currency sits on the same baseline.
        const main = this.main(item.ron);
        w.text(main, x + 10, 14, { font: w.bold, top: w.y - 18 });
        const mainWidth = w.bold.widthOfTextAtSize(main, 14);
        const other = `≈ ${this.other(item.otherRon)}`;
        w.numberArt(index + column, x + width, width, mainWidth + 8 + w.regular.widthOfTextAtSize(other, 9.5));
        w.text(other, x + 10 + mainWidth + 8, 9.5, { color: COLORS.clay, top: w.y - 22.5 });
        if (item.note) {
          const note = w.wrap(item.note, w.regular, 7, width - 20)[0];
          w.text(note, x + 10, 7, { color: COLORS.muted, top: w.y - 37 });
        }
      });
      w.y -= height + gap;
    }
  }
}

/** The PDF file's bytes. */
export async function buildExpensesPdf(input: ExpensesPdfInput, fonts: PdfAssets): Promise<Uint8Array> {
  const { report, payments, gifts, budget: budgeted, inOther } = input;
  const money = (ron: number, otherRon: number): MoneyCell => ({ ron, otherRon });
  /** A figure read from both sets. */
  const both = (read: (figures: Figures) => number) => money(read(input), read(inOther));
  const title = t("Wedding budget");
  const w = await createPdf(title, fonts);
  const budget = new BudgetLayout(w, input.currency, input.ronPerEur);

  // Header
  w.titleBlock(title, input.generatedOn, [
    ...(input.eventLine ? [{ text: input.eventLine, size: 10, strong: true }] : []),
    {
      text: `${t("Amounts in {currency}, with the {other} equivalent next to or under each one.", { currency: input.currency, other: otherCurrency(input.currency) })} ${input.rateNote}`,
    },
    {
      text:
        t(
          "One venue of each type is added: the restaurant charges menus and drinks for the {n} guests who replied yes ({people}); the church and City Hall add their fees.",
          {
            n: report.guestCount,
            people: describePeople({
              adults: report.confirmedCount,
              children: report.childrenCount,
              total: report.guestCount,
            }),
          },
        ) +
        (report.teamMenus.total > 0
          ? ` ${tn(report.teamMenus.total, "The restaurant also serves {n} menu to the vendors' teams (entertainment, photo + video).", "The restaurant also serves {n} menus to the vendors' teams (entertainment, photo + video).")}`
          : ""),
    },
  ]);

  // Totals
  budget.metrics([
    {
      label: t("Estimated total"),
      ...both((figures) => figures.report.total),
      note: t("Known costs only; unpriced items are excluded."),
    },
    ...(budgeted
      ? [
          {
            label: t("Total budget"),
            ...both((figures) => figures.budget?.limit ?? 0),
            note: t(budgeted.over > 0 ? "Over budget by {amount}" : "{amount} left in the budget", {
              amount: `${budget.main(budgeted.over || budgeted.left)} (${budget.other(inOther.budget ? inOther.budget.over || inOther.budget.left : 0)})`,
            }),
          },
        ]
      : []),
    {
      label: t("Paid so far"),
      ...both((figures) => figures.payments.totalPaid),
      note: t("Deposits and payments entered on vendors"),
    },
    { label: t("Still to pay"), ...both((figures) => figures.payments.totalRemaining), note: t("Priced items only") },
    {
      label: t("Gifts received"),
      ...both((figures) => figures.gifts.total),
      note: tn(gifts.givers, "{n} guest with a gift recorded", "{n} guests with a gift recorded"),
    },
    {
      label: t("Gifts minus costs"),
      ...both((figures) => figures.gifts.balance),
      note:
        gifts.costPerGuest == null
          ? t("No confirmed guests yet")
          : t("{amount} per confirmed guest", {
              amount: `${budget.main(gifts.costPerGuest)} (${budget.other(inOther.gifts.costPerGuest ?? 0)})`,
            }),
    },
  ]);

  // Venues
  budget.section(
    t("ONE VENUE OF EACH TYPE"),
    t("Venues"),
    [
      { header: t("Venue"), width: 0.36 },
      { header: t("Venue type"), width: 0.2 },
      { header: t("Priced by"), width: 0.26 },
      { header: t("Estimate"), width: 0.18, align: "right" },
    ],
    report.venues.length
      ? [
          ...report.venues.map(({ venue, type, cost }, index) => ({
            cells: [
              clean(venue.name),
              choiceLabel("venue_type", type),
              type === "restaurant"
                ? tn(report.guestCount, "Menus and drinks, {n} guest", "Menus and drinks, {n} guests")
                : venueFees(venue).length
                  ? tn(venueFees(venue).length, "{n} fee", "{n} fees")
                  : t("No fees"),
              cost == null ? t("Not priced") : money(cost, inOther.report.venues[index].cost ?? 0),
            ],
            muted: cost == null,
          })),
          {
            cells: [
              t("Total"),
              "",
              "",
              both((figures) => figures.report.venues.reduce((sum, { cost }) => sum + (cost ?? 0), 0)),
            ],
            bold: true,
          },
        ]
      : [],
    t("No venues yet."),
  );

  // Types with several venues: what each would cost
  if (input.venues.length) {
    budget.section(
      t("BEFORE YOU DECIDE"),
      t("Compare venues"),
      [
        { header: t("Venue"), width: 0.34 },
        { header: t("Venue type"), width: 0.2 },
        { header: t("Its cost"), width: 0.22, align: "right" },
        { header: t("Wedding total with it"), width: 0.24, align: "right" },
      ],
      input.venues.flatMap(({ type, options }, group) =>
        options.map(({ venue, counted, cost, total, paidElsewhere }, index) => {
          const other = inOther.venues[group].options[index];
          const notes = [
            counted && t("In the total"),
            paidElsewhere > 0 &&
              cost !== null &&
              t("the total includes {amount} already paid to another venue", { amount: budget.main(paidElsewhere) }),
          ].filter(Boolean);
          return {
            cells: [
              notes.length ? `${clean(venue.name)} (${notes.join("; ")})` : clean(venue.name),
              choiceLabel("venue_type", type),
              cost == null ? t("Not priced") : money(cost, other.cost ?? 0),
              cost == null ? t("Not known yet") : money(total, other.total),
            ],
            bold: counted,
            muted: cost == null,
          };
        }),
      ),
      "",
    );
  }

  // By category
  const share = (amount: number) => (report.total > 0 ? `${Math.round((amount / report.total) * 100)}%` : "—");
  budget.section(
    t("BY CATEGORY"),
    t("Cost breakdown"),
    [
      { header: t("Category"), width: 0.5 },
      { header: t("Share"), width: 0.15, align: "right" },
      { header: t("Estimate"), width: 0.35, align: "right", oneLine: true },
    ],
    [
      ...report.categories.map((category, index) => ({
        cells: [
          t(category.name),
          share(category.amount),
          money(category.amount, inOther.report.categories[index].amount),
        ],
      })),
      { cells: [t("Total"), report.total > 0 ? "100%" : "—", both((figures) => figures.report.total)], bold: true },
    ],
    "",
  );

  // Payments
  budget.section(
    t("WHAT IS OWED"),
    t("Payments"),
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
          ...payments.lines.map((line) => {
            // Matched by item: a rounded cent can settle an item in one currency only, and settled items sort last.
            const other =
              inOther.payments.lines.find(({ resource, id }) => resource === line.resource && id === line.id) ?? line;
            return {
              cells: [
                [clean(line.item), ...line.rates].join(" · "),
                line.subcategory ? `${t(line.category)} · ${clean(line.subcategory)}` : t(line.category),
                line.status === "paid"
                  ? t("Paid")
                  : [
                      line.status === "partial" ? t("Partly paid") : null,
                      line.due_date ? formatDate(line.due_date) : t("No date"),
                    ]
                      .filter(Boolean)
                      .join(" · "),
                line.cost == null ? t("Not priced") : money(line.cost, other.cost ?? 0),
                money(line.paid, other.paid),
                line.remaining == null ? "—" : money(line.remaining, other.remaining ?? 0),
              ],
              muted: line.status === "paid",
            };
          }),
          {
            cells: [
              t("Total"),
              "",
              "",
              both((figures) => figures.report.total),
              both((figures) => figures.payments.totalPaid),
              both((figures) => figures.payments.totalRemaining),
            ],
            bold: true,
          },
        ]
      : [],
    t("No vendors or items yet."),
  );

  // Itemised
  budget.section(
    t("ITEMIZED"),
    t("Cost details"),
    [
      { header: t("Category"), width: 0.15 },
      { header: t("Item"), width: 0.31 },
      { header: t("Calculation"), width: 0.36 },
      { header: t("Estimate"), width: 0.18, align: "right" },
    ],
    report.rows.length
      ? [
          ...report.rows.map((row, index) => ({
            cells: [
              row.subcategory ? `${t(row.category)} · ${clean(row.subcategory)}` : t(row.category),
              clean(row.item),
              clean(row.basis),
              row.amount == null ? t("Not priced") : money(row.amount, inOther.report.rows[index].amount ?? 0),
            ],
            muted: row.amount == null,
          })),
          { cells: [t("Total"), "", "", both((figures) => figures.report.total)], bold: true },
        ]
      : [],
    t("No priced items yet. Add prices to attire, decor, entertainment, or photo + video records."),
  );

  w.footers(`Gather · ${title}`);
  return w.doc.save();
}

/** Builds the PDF and saves it through the browser's download. */
export async function downloadExpensesPdf(input: ExpensesPdfInput): Promise<void> {
  const bytes = await buildExpensesPdf(input, await loadPdfAssets());
  await downloadPdfFile(bytes, t("wedding-budget-{date}.pdf", { date: input.generatedOn }));
}
