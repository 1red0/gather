import type { PDFFont } from "pdf-lib";

/** Emoji, flags and what joins them: the fonts have none, and print an empty box for each. */
const EMOJI = /[\u{1F000}-\u{1FAFF}\u{E0020}-\u{E007F}]|\u200D|\u20E3|\uFE0F/gu;

/** User text on one line, each accent in its letter: PDF text has no line breaks or tabs, and prints a loose accent beside. */
export const clean = (value: string | null | undefined) =>
  (value ?? "").normalize("NFC").replace(EMOJI, "").replace(/\s+/g, " ").trim();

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

/** Text on one line, cut with "…" where it is longer than `width`. */
export function shortened(value: string, font: PDFFont, size: number, width: number): string {
  const fits: Fits = (text) => font.widthOfTextAtSize(text, size) <= width;
  if (fits(value)) return value;
  const cut = value.slice(
    0,
    lettersThatFit(value, (text) => fits(`${text}…`)),
  );
  return `${cut.trimEnd()}…`;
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
