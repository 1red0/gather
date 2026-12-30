/** What each column of a pasted list holds: by its heading, or by what is in it. */
import { readAnswer, readHeading, readMenu, readSide, readType, type ColumnKind } from "./words";

export interface Columns {
  kinds: ColumnKind[];
  /** The rows under the headings, or all of them when the list has none. */
  rows: string[][];
}

/** How far down a sheet its headings can be, under a title. */
const HEADINGS_WITHIN = 5;

export const isPhone = (text: string) =>
  /^\+?[0-9().\s/-]+$/.test(text) && text.replace(/\D/g, "").length >= 7 && text.replace(/\D/g, "").length <= 15;

const isNumber = (text: string) => /^\d{1,4}\.?$/.test(text);
const isFullName = (text: string) => /^\p{Lu}[^\d]* \p{Lu}[^\d]*$/u.test(text);
const isOneWord = (text: string) => /^\p{L}[\p{L}'-]*$/u.test(text);

const mostly = (cells: string[], is: (cell: string) => unknown) =>
  cells.length > 0 && cells.filter((cell) => is(cell)).length >= cells.length * 0.6;

/** 1, 2, 3…: the rows are numbered. */
const isNumbering = (cells: string[]) =>
  cells.length > 1 &&
  cells.every((cell, index) => Number.parseInt(cell, 10) === index + Number.parseInt(cells[0] ?? "", 10));

/** What cells that aren't names are about; undefined for text. */
function kindOfCells(cells: string[]): ColumnKind | undefined {
  if (cells.length === 0) return "skip";
  if (mostly(cells, isPhone)) return "phone";
  if (mostly(cells, isNumber))
    return isNumbering(cells) || cells.some((cell) => Number(cell) > 10) ? "skip" : "children";
  if (mostly(cells, readSide)) return "guest_side";
  if (mostly(cells, readType)) return "guest_type";
  if (mostly(cells, readMenu)) return "menu_type";
  return mostly(cells, readAnswer) ? "rsvp_status" : undefined;
}

/** What a column of text is, after the ones before it: names come first, then the plus-ones'. */
function kindOfText(cells: string[], before: Array<{ kind: ColumnKind; cells: string[] }>): ColumnKind {
  const names = before.filter(({ kind }) => kind === "name");
  if (names.length === 0) return "name";
  // The first and the last name, each in its own column.
  if (names.length === 1 && mostly(cells, isOneWord) && mostly(names[0]?.cells ?? [], isOneWord)) return "name";
  return before.every(({ kind }) => kind !== "partner") && mostly(cells, isFullName) ? "partner" : "notes";
}

function kindsByContent(rows: string[][]): ColumnKind[] {
  const width = Math.max(0, ...rows.map((row) => row.length));
  const read: Array<{ kind: ColumnKind; cells: string[] }> = [];
  for (let at = 0; at < width; at++) {
    const cells = rows.flatMap((row) => row[at] || []);
    read.push({ kind: kindOfCells(cells) ?? kindOfText(cells, read), cells });
  }
  return read.map(({ kind }) => kind);
}

export function columnsOf(rows: string[][]): Columns {
  const top = rows.slice(0, HEADINGS_WITHIN).findIndex((row) => row.some((cell) => readHeading(cell) === "name"));
  const headings = rows[top];
  if (!headings) return { kinds: kindsByContent(rows), rows };
  const under = rows.slice(top + 1);
  const width = Math.max(headings.length, ...under.map((row) => row.length));
  return {
    kinds: Array.from({ length: width }, (_, at) => readHeading(headings[at] ?? "") ?? "skip"),
    rows: under,
  };
}
