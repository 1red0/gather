/**
 * Places blocks in side-by-side columns and moves on to a new page when they
 * are full. In order (an A–Z list) a column is filled before the next one, so
 * it reads down; balanced (table cards) each block goes into the column with
 * the most room left, so cards sit side by side by number.
 */
import { CONTENT_BOTTOM, CONTENT_WIDTH, MARGIN } from "./page";
import { newPage, type Pdf } from "./pdf";
import { itemAt } from "@/shared/item-at";

export interface Columns {
  readonly gap: number;
  readonly balanced: boolean;
  /** How wide each is. */
  readonly width: number;
  /** The one that is being filled. */
  column: number;
  /** Where they start on the current page. */
  top: number;
  /** Where the next block starts in each column. */
  ys: number[];
  /** The lowest point used on the current page. */
  lowest: number;
}

export function startColumns(
  pdf: Pdf,
  { count, gap, balanced }: { count: number; gap: number; balanced: boolean },
): Columns {
  return {
    gap,
    balanced,
    width: (CONTENT_WIDTH - gap * (count - 1)) / count,
    column: 0,
    top: pdf.y,
    ys: Array.from({ length: count }, () => pdf.y),
    lowest: pdf.y,
  };
}

/** The left edge of the column being filled. */
export const columnLeft = ({ column, width, gap }: Columns): number => MARGIN + column * (width + gap);

/** Room left in the column being filled. */
export const columnSpace = ({ ys, column }: Columns): number => itemAt(ys, column) - CONTENT_BOTTOM;

/** Nothing is in this column yet. */
export const atColumnTop = ({ ys, column, top }: Columns): boolean => ys[column] === top;

/** Goes to the column with the most room left. */
export function pickEmptiest(columns: Columns): void {
  columns.column = columns.ys.indexOf(Math.max(...columns.ys));
}

/** Reserves `height` points of the column being filled; returns the top of the block. */
export function takeRoom(columns: Columns, height: number): number {
  const top = itemAt(columns.ys, columns.column);
  columns.ys[columns.column] = top - height;
  columns.lowest = Math.min(columns.lowest, top - height);
  return top;
}

export function newColumnsPage(pdf: Pdf, columns: Columns): void {
  newPage(pdf);
  Object.assign(columns, { top: pdf.y, lowest: pdf.y, column: 0, ys: columns.ys.map(() => pdf.y) });
}

/** Closes this column and moves on: the next one, or a new page. */
export function nextColumn(pdf: Pdf, columns: Columns): void {
  columns.ys[columns.column] = CONTENT_BOTTOM;
  if (columns.balanced) pickEmptiest(columns);
  else columns.column++;
  if (columns.column >= columns.ys.length || columnSpace(columns) <= 0) newColumnsPage(pdf, columns);
}

/** Goes on with the page below the lowest block. */
export function endColumns(pdf: Pdf, columns: Columns): void {
  pdf.y = columns.lowest;
}
