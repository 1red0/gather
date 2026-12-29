/** One part of the guest list: a small heading over two columns of names with their tables. */
import { t } from "@/shared/i18n";
import { COLORS } from "@/shared/pdf/colors";
import { line, text, textRight } from "@/shared/pdf/draw";
import { CONTENT_BOTTOM, CONTENT_WIDTH, MARGIN } from "@/shared/pdf/page";
import { ensure, newPage, type Pdf } from "@/shared/pdf/pdf";
import { wrapText } from "@/shared/pdf/words";
import { itemAt } from "@/shared/item-at";

import type { ListedGuest } from "../model/guest-list";

const COLUMNS = 2;
const COLUMN_GAP = 24;
const COLUMN_WIDTH = (CONTENT_WIDTH - COLUMN_GAP * (COLUMNS - 1)) / COLUMNS;
const SIZE = 9.5;
const NOTE_SIZE = 8;
const LINE = 12;
/** A small heading and the room under it. */
const HEADING = 20;

/** A guest's row, its name wrapped beside the table, and the height it takes. */
function measureRow({ regular, bold }: Pdf, guest: ListedGuest) {
  const table = guest.table == null ? null : t("Table {id}", { id: guest.table });
  const width = COLUMN_WIDTH - (table ? bold.widthOfTextAtSize(table, SIZE) + 12 : 0);
  const lines = wrapText(guest.name, regular, SIZE, width);
  // After the name when there is room, below it otherwise.
  const after = regular.widthOfTextAtSize(itemAt(lines, lines.length - 1), SIZE) + 6;
  const below = guest.note !== null && after + regular.widthOfTextAtSize(guest.note, NOTE_SIZE) > width;
  return { ...guest, table, lines, after, below, height: (lines.length + (below ? 1 : 0)) * LINE + 6 };
}
type Row = ReturnType<typeof measureRow>;

const heightOf = (rows: Row[]) => rows.reduce((sum, row) => sum + row.height, 0);

/** How many rows fit in `height`: at least one. */
function rowsThatFit(rows: Row[], height: number): number {
  let used = 0;
  const tooMany = rows.findIndex((row, index) => {
    used += row.height;
    return index > 0 && used > height;
  });
  return tooMany < 0 ? rows.length : tooMany;
}

/** Fills columns of `height` from the top, one after the other, with as many rows as fit. */
function fillColumns(rows: Row[], height: number): Row[][] {
  const columns: Row[][] = [];
  let left = rows;
  while (columns.length < COLUMNS && left.length) {
    const count = rowsThatFit(left, height);
    columns.push(left.slice(0, count));
    left = left.slice(count);
  }
  return columns;
}

const holdsAll = (columns: Row[][], rows: Row[]) => columns.flat().length === rows.length;

/** The columns of one page: full ones, or the shortest that hold all that is left. */
function pageColumns(rows: Row[], space: number): Row[][] {
  const full = fillColumns(rows, space);
  if (!holdsAll(full, rows)) return full;
  let height = heightOf(rows) / COLUMNS;
  while (height < space && !holdsAll(fillColumns(rows, height), rows)) height += 1;
  return fillColumns(rows, Math.min(height, space));
}

function drawNote(pdf: Pdf, { note, below, lines, after }: Row, x: number, top: number): void {
  if (!note) return;
  const index = below ? lines.length : lines.length - 1;
  text(pdf, note, below ? x : x + after, {
    size: NOTE_SIZE,
    color: COLORS.muted,
    // Smaller than the name, on the same baseline.
    top: top - index * LINE - (SIZE - NOTE_SIZE),
  });
}

function drawRow(pdf: Pdf, row: Row, x: number, top: number): void {
  const right = x + COLUMN_WIDTH;
  const textTop = top - 3;
  row.lines.forEach((words, index) => text(pdf, words, x, { size: SIZE, top: textTop - index * LINE }));
  drawNote(pdf, row, x, textTop);
  if (row.table) textRight(pdf, row.table, right, { size: SIZE, font: pdf.bold, color: COLORS.forest, top: textTop });
  line(pdf, { left: x, right, y: top - row.height, thickness: 0.4 });
}

function drawColumn(pdf: Pdf, rows: Row[], x: number): void {
  let top = pdf.y;
  for (const row of rows) {
    drawRow(pdf, row, x, top);
    top -= row.height;
  }
}

/** Read down each column; the last page's columns end level. */
export function drawNames(pdf: Pdf, heading: string, guests: ListedGuest[]): void {
  let rows = guests.map((guest) => measureRow(pdf, guest));
  ensure(pdf, HEADING + Math.max(...rows.map((row) => row.height)));
  text(pdf, heading, MARGIN, { size: 10.5, font: pdf.bold, color: COLORS.forest });
  pdf.y -= HEADING;
  while (rows.length) {
    const columns = pageColumns(rows, pdf.y - CONTENT_BOTTOM);
    columns.forEach((column, index) => drawColumn(pdf, column, MARGIN + index * (COLUMN_WIDTH + COLUMN_GAP)));
    pdf.y -= Math.max(...columns.map(heightOf));
    rows = rows.slice(columns.flat().length);
    if (rows.length) newPage(pdf);
  }
}
