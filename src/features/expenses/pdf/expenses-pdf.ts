/**
 * The budget as a PDF file: totals, cost per category, what is owed to
 * each vendor and the itemised estimate, laid out for A4 paper.
 *
 * Built in the browser with pdf-lib so the file uses exactly what the
 * Budget page shows (the venues that count, the chosen currency and the
 * language), with the other currency beside each amount.
 *
 * Sections follow one another on the same page, so the short tables don't
 * leave pages mostly empty (the seating plan starts each section on a new page).
 */
import { describePeople } from "@/features/seating/model/seating";
import { t, tn } from "@/shared/i18n";
import { eventTitleLine, finish, titleBlock } from "@/shared/pdf/blocks";
import { downloadPdfFile, loadPdfAssets } from "@/shared/pdf/files";
import { createPdf, type PdfAssets } from "@/shared/pdf/pdf";

import { categoriesTable, detailsTable, paymentsTable } from "./cost-tables";
import { otherCurrency, type ExpensesPdfInput, type Figures } from "./figures";
import { drawMoneyTable } from "./money-table";
import { drawTotals } from "./totals";
import { comparisonTable, venuesTable } from "./venue-tables";

export type { ExpensesPdfInput } from "./figures";

function currencyNote({ currency, rateNote }: ExpensesPdfInput): string {
  const note = t("Amounts in {currency}, with the {other} equivalent next to or under each one.", {
    currency,
    other: otherCurrency(currency),
  });
  return `${note} ${rateNote}`;
}

/** Whom the restaurant's bill is for: the guests who come and the vendors' teams. */
function guestsNote({ guestCount, confirmedCount, childrenCount, teamMenus }: Figures["report"]): string {
  const people = describePeople({ adults: confirmedCount, children: childrenCount, total: guestCount });
  const guests = t(
    "One venue of each type is added: the restaurant charges menus and drinks for the {n} guests who replied yes ({people}); the church and City Hall add their fees.",
    { n: guestCount, people },
  );
  if (teamMenus.total <= 0) return guests;
  const teams = tn(
    teamMenus.total,
    "The restaurant also serves {n} menu to the vendors' teams (entertainment, photo + video).",
    "The restaurant also serves {n} menus to the vendors' teams (entertainment, photo + video).",
  );
  return `${guests} ${teams}`;
}

/** The venues are compared for everyone who may still come, unlike the other tables. */
const comparedNote = () =>
  `${t("Compare venues")}: ${t("The costs here are the estimate: guests who haven't answered are counted too.")}`;

/** The PDF file's bytes. */
export async function buildExpensesPdf(input: ExpensesPdfInput, assets: PdfAssets): Promise<Uint8Array> {
  const title = t("Wedding budget");
  const pdf = await createPdf(title, assets);
  titleBlock(pdf, title, input.generatedOn, [
    ...eventTitleLine(input.eventLine),
    { text: currencyNote(input) },
    { text: guestsNote(input.report) },
    ...(input.venues.length ? [{ text: comparedNote() }] : []),
  ]);
  drawTotals(pdf, input);
  const tables = [
    venuesTable(input),
    ...(input.venues.length ? [comparisonTable(input)] : []),
    categoriesTable(input),
    paymentsTable(input),
    detailsTable(input),
  ];
  for (const table of tables) drawMoneyTable(pdf, table, input);
  return finish(pdf, title);
}

/** Builds the PDF and saves it through the browser's download. */
export async function downloadExpensesPdf(input: ExpensesPdfInput): Promise<void> {
  const bytes = await buildExpensesPdf(input, await loadPdfAssets(input));
  await downloadPdfFile(bytes, t("wedding-budget-{date}.pdf", { date: input.generatedOn }));
}
