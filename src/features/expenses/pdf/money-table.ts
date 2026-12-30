/** A table with amounts in both currencies, on as many pages as it needs, its headings repeated on each. */
import type { PDFFont, RGB } from "pdf-lib";

import { followingSection, paragraph, SECTION_HEADING_SPACE } from "@/shared/pdf/blocks";
import { COLORS } from "@/shared/pdf/colors";
import { rule } from "@/shared/pdf/draw";
import { CONTENT_BOTTOM, CONTENT_WIDTH, MARGIN, PAGE_SPACE } from "@/shared/pdf/page";
import { newPage, type Pdf } from "@/shared/pdf/pdf";
import { fittingSize, wrapText } from "@/shared/pdf/words";
import { itemAt } from "@/shared/item-at";

import { mainAmount, otherAmount, type Money, type Printed } from "./figures";

export interface Column {
  header: string;
  /** Share of the content width. */
  width: number;
  align?: "left" | "right";
  /** Puts the other currency beside the amount instead of under it, for lower rows; needs a wide column. */
  oneLine?: boolean;
}
export type Cell = string | Money;

export interface TableRow {
  cells: Cell[];
  /** The total, or another row that stands out. */
  bold?: boolean;
  muted?: boolean;
}

export interface MoneyTable {
  eyebrow: string;
  title: string;
  columns: Column[];
  rows: TableRow[];
  /** What it says without rows. */
  empty?: string;
}

// Type and spacing, in points.
const SIZE = 8.5;
const SUB_SIZE = 7;
const PAD = 5;
const LINE = SIZE + 3;
/** The room an empty table's sentence takes. */
const EMPTY_HEIGHT = 30;

/** A table that takes up to a third of a page with its heading is kept on one page; a longer one may run over to the next. */
const KEEP_WHOLE = PAGE_SPACE / 3 - SECTION_HEADING_SPACE;
/** Rows a longer table shows under its heading before it may run over. */
const FIRST_ROWS = 3;

const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** A table being drawn: its columns' places, and how far left of an amount the other currency ends when it is beside it. */
interface Grid {
  printed: Printed;
  columns: Array<Column & { x: number; points: number }>;
  beside: number;
}

/** A row ready to be drawn: its text wrapped, the height it takes and its colours. */
interface MeasuredRow {
  cells: Cell[];
  lines: string[][];
  font: PDFFont;
  height: number;
  color: RGB;
  ground?: RGB | undefined;
  /** The headings have no line under them. */
  ruled: boolean;
}

function gridOf({ bold }: Pdf, { columns, rows }: MoneyTable, printed: Printed): Grid {
  // One-line amounts: the widest amount sets where the other currency ends, so both line up down the table.
  const amounts = rows.flatMap(({ cells }) =>
    cells.filter((cell, index): cell is Money => typeof cell !== "string" && Boolean(itemAt(columns, index).oneLine)),
  );
  const widths = amounts.map((amount) => bold.widthOfTextAtSize(mainAmount(amount, printed), SIZE));
  const points = columns.map(({ width }) => width * CONTENT_WIDTH);
  return {
    printed,
    columns: columns.map((column, index) => ({
      ...column,
      points: itemAt(points, index),
      x: MARGIN + sum(points.slice(0, index)),
    })),
    beside: Math.max(0, ...widths) + 10,
  };
}

function wrapCells({ printed, columns }: Grid, cells: Cell[], font: PDFFont) {
  const lines = cells.map((cell, index) =>
    typeof cell === "string"
      ? wrapText(cell, font, SIZE, itemAt(columns, index).points - PAD * 2)
      : [mainAmount(cell, printed)],
  );
  const twoLines = cells.some((cell, index) => typeof cell !== "string" && !itemAt(columns, index).oneLine);
  const textHeight = Math.max(...lines.map((cell) => cell.length)) * LINE;
  return { lines, height: Math.max(textHeight, twoLines ? LINE + SUB_SIZE + 2 : 0) + PAD * 2 - 3 };
}

function measureHeader({ bold }: Pdf, grid: Grid): MeasuredRow {
  const cells = grid.columns.map(({ header }) => header);
  return {
    cells,
    font: bold,
    color: COLORS.white,
    ground: COLORS.forest,
    ruled: false,
    ...wrapCells(grid, cells, bold),
  };
}

function measureRow(pdf: Pdf, grid: Grid, { cells, bold, muted }: TableRow): MeasuredRow {
  const font = bold ? pdf.bold : pdf.regular;
  return {
    cells,
    font,
    color: muted ? COLORS.muted : COLORS.ink,
    ground: bold ? COLORS.soft : undefined,
    ruled: true,
    ...wrapCells(grid, cells, font),
  };
}

/** Where text in a column starts. */
function textLeft({ align, x, points }: Grid["columns"][number], textWidth: number): number {
  return align === "right" ? x + points - PAD - textWidth : x + PAD;
}

function drawCell(pdf: Pdf, grid: Grid, { cells, lines, font, color }: MeasuredRow, index: number): void {
  const column = itemAt(grid.columns, index);
  const y = pdf.y - PAD - SIZE + 1;
  const cell = itemAt(cells, index);
  itemAt(lines, index).forEach((words, row) => {
    // Words are wrapped; an amount stays in one piece, so a very long one is printed smaller.
    const size = typeof cell === "string" ? SIZE : fittingSize(words, font, SIZE, column.points - PAD);
    pdf.page.drawText(words, {
      x: textLeft(column, font.widthOfTextAtSize(words, size)),
      y: y - row * LINE,
      size,
      font,
      color,
    });
  });
  if (typeof cell === "string") return;
  // The other currency, smaller and lighter, under the main amount or to its left.
  const other = otherAmount(cell, grid.printed);
  pdf.page.drawText(other, {
    x: textLeft(column, pdf.regular.widthOfTextAtSize(other, SUB_SIZE)) - (column.oneLine ? grid.beside : 0),
    y: y - (column.oneLine ? 0 : LINE + 1),
    size: SUB_SIZE,
    font: pdf.regular,
    color: COLORS.clay,
  });
}

/** One row, where there is known to be room for it. */
function drawRowHere(pdf: Pdf, grid: Grid, row: MeasuredRow): void {
  const { height, ground } = row;
  if (ground) pdf.page.drawRectangle({ x: MARGIN, y: pdf.y - height, width: CONTENT_WIDTH, height, color: ground });
  row.cells.forEach((_, index) => drawCell(pdf, grid, row, index));
  pdf.y -= height;
  if (row.ruled) rule(pdf);
}

/** The rows under their headings, which are repeated on every page they run over to. */
function drawRows(pdf: Pdf, grid: Grid, header: MeasuredRow, rows: MeasuredRow[]): void {
  if (pdf.y - header.height < CONTENT_BOTTOM) newPage(pdf);
  drawRowHere(pdf, grid, header);
  rows.forEach((row, index) => {
    // The total never stands alone at the top of a page: the row before it moves along.
    const room = row.height + (index === rows.length - 2 ? itemAt(rows, index + 1).height : 0);
    if (pdf.y - room < CONTENT_BOTTOM) {
      newPage(pdf);
      drawRowHere(pdf, grid, header);
    }
    drawRowHere(pdf, grid, row);
  });
}

/** The empty message spans the whole table. */
function drawEmpty(pdf: Pdf, words: string): void {
  pdf.y -= 6;
  paragraph(pdf, words, { size: SIZE });
  pdf.y -= 3;
  rule(pdf);
}

/**
 * A heading and its table, on the current page when enough of the table fits
 * there: all of a short one, the first rows of a longer one.
 */
export function drawMoneyTable(pdf: Pdf, table: MoneyTable, printed: Printed): void {
  const grid = gridOf(pdf, table, printed);
  const header = measureHeader(pdf, grid);
  const rows = table.rows.map((row) => measureRow(pdf, grid, row));
  const heights = rows.map(({ height }) => height);
  const whole = header.height + (rows.length ? sum(heights) : EMPTY_HEIGHT);
  const room = whole <= KEEP_WHOLE ? whole : header.height + sum(heights.slice(0, FIRST_ROWS));
  followingSection(pdf, table.eyebrow, table.title, room);
  drawRows(pdf, grid, header, rows);
  if (!rows.length) drawEmpty(pdf, table.empty ?? "");
}
