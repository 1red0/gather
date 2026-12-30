import type { PDFFont } from "pdf-lib";

/** User text on one line, each accent in its letter: PDF text has no line breaks or tabs, and prints a loose accent beside. */
export const clean = (value: string | null | undefined) => (value ?? "").normalize("NFC").replace(/\s+/g, " ").trim();

type Fits = (text: string) => boolean;

/** How many letters of a word too long for a line go on it: as many as fit, at least one, found by halving. */
function lettersThatFit(word: string, fits: Fits): number {
  let low = 1;
  let high = word.length - 1;
  while (low < high) {
    const middle = Math.ceil((low + high) / 2);
    if (fits(word.slice(0, middle))) low = middle;
    else high = middle - 1;
  }
  return low;
}

/** A word cut into pieces that each fit on a line; the last may have room left. */
function cutWord(word: string, fits: Fits): string[] {
  const pieces: string[] = [];
  let rest = word;
  while (rest && !fits(rest)) {
    const cut = lettersThatFit(rest, fits);
    pieces.push(rest.slice(0, cut));
    rest = rest.slice(cut);
  }
  return [...pieces, rest];
}

/** The size at which one line fits: the one asked for, or smaller for a long figure. */
export function fittingSize(value: string, font: PDFFont, size: number, width: number): number {
  return size * Math.min(1, width / font.widthOfTextAtSize(value, size));
}

/** Splits text into lines no wider than `width`; very long words are cut. */
export function wrapText(value: string, font: PDFFont, size: number, width: number): string[] {
  const fits: Fits = (text) => font.widthOfTextAtSize(text, size) <= width;
  const lines: string[] = [];
  let line = "";
  for (const word of clean(value).split(" ")) {
    const longer = line ? `${line} ${word}` : word;
    if (fits(longer)) {
      line = longer;
      continue;
    }
    if (line) lines.push(line);
    const pieces = cutWord(word, fits);
    line = pieces.pop() ?? "";
    lines.push(...pieces);
  }
  if (line || !lines.length) lines.push(line);
  return lines;
}
