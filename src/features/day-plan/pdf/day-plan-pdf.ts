/**
 * The wedding day as a PDF for the vendors and whoever helps: the hour, what
 * happens, where, and who is in charge. Built in the browser from what the
 * page shows.
 */
import { longDate } from "@/shared/client/event-details";
import { t } from "@/shared/i18n";
import { eventTitleLine, finish, titleBlock } from "@/shared/pdf/blocks";
import { COLORS } from "@/shared/pdf/colors";
import { rule, text } from "@/shared/pdf/draw";
import { downloadPdfFile, loadPdfAssets } from "@/shared/pdf/files";
import { CONTENT_BOTTOM, CONTENT_WIDTH, MARGIN } from "@/shared/pdf/page";
import { createPdf, newPage, type Pdf, type PdfAssets } from "@/shared/pdf/pdf";
import { clean, wrapText } from "@/shared/pdf/words";

import type { DayLine } from "../model/day-plan";

export interface DayPlanPdfInput {
  lines: DayLine[];
  /** The wedding day, YYYY-MM-DD, once it is known. */
  date: string | null;
  /** YYYY-MM-DD. */
  generatedOn: string;
}

const HOUR = 52;
const WHAT = 215;
const WHERE = 130;
const WHO = CONTENT_WIDTH - HOUR - WHAT - WHERE;
/** Where each column starts. */
const LEFT = { hour: MARGIN, what: MARGIN + HOUR, where: MARGIN + HOUR + WHAT, who: MARGIN + HOUR + WHAT + WHERE };
const SIZE = 10;
const SMALL = 8.5;
const LINE = 13;
/** Between two columns. */
const GAP = 10;

function drawHeader(pdf: Pdf): void {
  for (const [label, x] of [
    [t("Time"), LEFT.hour],
    [t("What happens"), LEFT.what],
    [t("Where"), LEFT.where],
    [t("Who is in charge"), LEFT.who],
  ] as const)
    text(pdf, label.toLocaleUpperCase(), x, { size: 7, font: pdf.bold, color: COLORS.muted });
  pdf.y -= 12;
  rule(pdf, { thickness: 0.75, color: COLORS.forest });
  pdf.y -= 7;
}

/** A moment wrapped to its columns, and the height it takes. */
function measure({ regular, bold }: Pdf, { title, place, assignee, details }: DayLine) {
  const wrapped = (value: string | null, font: typeof regular, size: number, width: number) =>
    value ? value.split("\n").flatMap((part) => wrapText(clean(part), font, size, width - GAP)) : [];
  const what = wrapped(title, bold, SIZE, WHAT);
  const more = wrapped(details, regular, SMALL, WHAT);
  const where = wrapped(place, regular, SIZE, WHERE);
  const who = wrapped(assignee, regular, SIZE, WHO);
  const rows = Math.max(what.length + more.length, where.length, who.length, 1);
  return { what, more, where, who, height: rows * LINE + 7 };
}

function drawLine(pdf: Pdf, line: DayLine): void {
  const { what, more, where, who, height } = measure(pdf, line);
  if (pdf.y - height < CONTENT_BOTTOM) {
    newPage(pdf);
    drawHeader(pdf);
  }
  const top = pdf.y;
  const column = (
    rows: string[],
    x: number,
    style: { size: number; font?: Pdf["bold"]; color?: typeof COLORS.ink },
    from = 0,
  ) => rows.forEach((words, row) => text(pdf, words, x, { ...style, top: top - (from + row) * LINE }));
  column([line.time], LEFT.hour, { size: SIZE, font: pdf.bold, color: COLORS.forest });
  column(what, LEFT.what, { size: SIZE, font: pdf.bold });
  column(more, LEFT.what, { size: SMALL, color: COLORS.muted }, what.length);
  column(where, LEFT.where, { size: SIZE });
  column(who, LEFT.who, { size: SIZE });
  pdf.y -= height;
  rule(pdf);
  pdf.y -= 7;
}

/** The PDF file's bytes. */
export async function buildDayPlanPdf(
  { lines, date, generatedOn }: DayPlanPdfInput,
  assets: PdfAssets,
): Promise<Uint8Array> {
  const title = t("The wedding day");
  const pdf = await createPdf(title, assets);
  titleBlock(pdf, title, generatedOn, eventTitleLine(date && longDate(date)));
  drawHeader(pdf);
  for (const line of lines) drawLine(pdf, line);
  return finish(pdf, title);
}

/** Builds the PDF and saves it through the browser's download. */
export async function downloadDayPlanPdf(input: DayPlanPdfInput): Promise<void> {
  const bytes = await buildDayPlanPdf(input, await loadPdfAssets(input));
  await downloadPdfFile(bytes, t("wedding-day-{date}.pdf", { date: input.generatedOn }));
}
