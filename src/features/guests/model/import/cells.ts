/** The rows and cells of a pasted list: columns copied from a spreadsheet, a CSV file, or one name on each line. */

/** What WhatsApp writes before each message it copies: "[12.03.2026, 10:22] Ana: ". */
const MESSAGE_START =
  /^\[?\d{1,2}[./]\d{1,2}[./]\d{2,4},? \d{1,2}:\d{2}[^\]:-]{0,8}(?::\d{2}[^\]:-]{0,8})?(?:\]| -) [^:]{1,60}: /;

/** Longer than any name or note in a list. */
const LONGEST_CELL = 500;

/** The cells of every row, by a separator; a cell in quotes can hold the separator, a line break or "" for a quote. */
function splitCells(text: string, separator: string): string[][] {
  const rows: string[][] = [];
  let row: string[] = [];
  let cell = "";
  let quoted = false;
  const endCell = () => {
    row.push(cell);
    cell = "";
  };
  for (let at = 0; at < text.length; at++) {
    const sign = text.charAt(at);
    if (quoted) {
      if (sign !== '"') cell += sign;
      else if (text.charAt(at + 1) === '"') cell += text.charAt(++at);
      else quoted = false;
    } else if (sign === '"' && cell === "") quoted = true;
    else if (sign === separator) endCell();
    else if (sign === "\n") {
      endCell();
      rows.push(row);
      row = [];
    } else cell += sign;
  }
  endCell();
  return [...rows, row];
}

const count = (text: string, sign: string) => text.split(sign).length - 1;

/** What stands between the cells; null for a list with one name on each line. */
function separatorOf(lines: string[]): string | null {
  const inMost = (sign: string) => lines.filter((line) => line.includes(sign)).length * 2 > lines.length;
  if (lines.some((line) => line.includes("\t"))) return "\t";
  if (inMost(";")) return ";";
  return lines.length > 1 && inMost(",") ? "," : null;
}

/** "Ana Pop, Dan Ion, Eva Rus" on a single line: a name each. */
const namesInOneLine = ([line = "", ...others]: string[]) =>
  others.length === 0 && count(line, ",") > 0 && !/\d/.test(line) ? line.split(",") : null;

const tidy = (cell: string) => cell.replace(/\s+/g, " ").trim().slice(0, LONGEST_CELL);

/** The rows that have something in them. */
export function rowsOf(text: string): string[][] {
  const plain = text
    .replace(/^\uFEFF/, "")
    .replace(/\r\n?/g, "\n")
    .replace(/[\u200B-\u200F\u202A-\u202E\u2060]/g, "");
  const lines = plain
    .split("\n")
    .map((line) => line.replace(MESSAGE_START, ""))
    .filter((line) => line.trim());
  const separator = separatorOf(lines);
  const rows = separator
    ? splitCells(lines.join("\n"), separator)
    : (namesInOneLine(lines) ?? lines).map((line) => [line]);
  return rows.map((row) => row.map(tidy)).filter((row) => row.some(Boolean));
}

/** A file's text: in UTF-8, or as older spreadsheets here save it. */
export function textOf(bytes: ArrayBuffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(bytes);
  } catch {
    return new TextDecoder("windows-1250").decode(bytes);
  }
}
