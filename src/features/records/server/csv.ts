import type { Lang } from "@/shared/i18n";

/*
 * CSV files a spreadsheet opens as a table with a double click. Which signs it
 * splits and reads numbers by is up to the computer's country, so a Romanian
 * file has ";" between its cells and "12,5" for a number.
 */

export type Cell = string | number | null | undefined;

/**
 * A phone number with its digits in groups: without the spaces a spreadsheet
 * takes it for a number, and the first zero is gone.
 */
export function phoneCell(phone: string | null): string | null {
  if (!phone) return null;
  const digits = phone.replace(/\D/g, "");
  const country = phone.trim().startsWith("+") ? 2 : 0;
  const first = country || 4;
  const groups = [digits.slice(0, first), ...(digits.slice(first).match(/\d{1,3}/g) ?? [])];
  return `${country ? "+" : ""}${groups.join(" ")}`;
}

const isPhone = (text: string) => /^\+\d{2}( \d{1,3})+$/.test(text);

/** Text in one line, as a row broken in two is a row lost. What a spreadsheet would run as a formula gets an apostrophe. */
function textCell(value: string): string {
  const lines = value.split(/[\r\n]/).map((line) => line.trim());
  const text = lines.filter(Boolean).join(" ");
  return /^[=+\-@\t]/.test(text) && !isPhone(text) ? `'${text}` : text;
}

function cellText(value: Cell, lang: Lang): string {
  if (typeof value === "number") return lang === "ro" ? String(value).replace(".", ",") : String(value);
  return textCell(value ?? "");
}

export function toCsv(lang: Lang, header: string[], rows: Cell[][]): string {
  const separator = lang === "ro" ? ";" : ",";
  const written = (value: Cell) => {
    const text = cellText(value, lang);
    return text.includes(separator) || text.includes('"') ? `"${text.replaceAll('"', '""')}"` : text;
  };
  // The BOM makes Excel read the file as UTF-8 (names with diacritics).
  return `\uFEFF${[header, ...rows].map((row) => row.map(written).join(separator)).join("\r\n")}\r\n`;
}

/** Anything but plain letters is given twice: as every program reads it, and whole. */
const attachment = (filename: string): string =>
  `attachment; filename="${filename.replace(/[^\w.-]/g, "_")}"; filename*=UTF-8''${encodeURIComponent(filename)}`;

export function csvResponse(filename: string, csv: string): Response {
  return new Response(csv, {
    headers: {
      "Content-Type": "text/csv; charset=utf-8",
      "Content-Disposition": attachment(filename),
      "Cache-Control": "no-store",
    },
  });
}
