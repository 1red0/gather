/** What the PDFs are put together from: the title, sections, paragraphs, number boxes and footers. */
import type { PDFFont, RGB } from "pdf-lib";

import { t } from "@/shared/i18n";
import { itemAt } from "@/shared/item-at";

import { decorateNumber } from "./art/decorate";
import { COLORS } from "./colors";
import { line, rule, softBox, text, textRight } from "./draw";
import { CONTENT_WIDTH, MARGIN, PAGE_SPACE } from "./page";
import { atPageTop, ensure, newPage, newWidePage, type Pdf } from "./pdf";
import { shortened, wrapText } from "./words";

/** What the heading of a section on a page of its own takes. */
export const PAGE_HEADING_SPACE = 56;
/** Extra room above a section that shares its page with the one before. */
const SECTION_GAP = 14;
/** What `followingSection` puts above a section's content: the gap and its heading. */
export const SECTION_HEADING_SPACE = SECTION_GAP + 44;

/** A title, where one of `size` in bold goes; `grown` times larger and in script when the couple picked it. */
export function title(pdf: Pdf, value: string, size: number, grown = 1.4): void {
  const script = pdf.art?.script;
  if (!script) return text(pdf, value, MARGIN, { size, font: pdf.bold, color: COLORS.forest });
  // A little higher, so its tails stay clear of the line below.
  const y = pdf.y - size * 0.8;
  pdf.page.drawText(value, { x: MARGIN, y, size: size * grown, font: script, color: COLORS.plum });
}

/** The small capitalised label above a title; a title in script stands alone, and needs its room. */
function eyebrow(pdf: Pdf, value: string, size: number): void {
  if (!pdf.art?.script) text(pdf, value, MARGIN, { size, font: pdf.bold, color: COLORS.clay });
}

/** Wrapped text; it moves whole to the next page when it does not fit here but fits on a page. */
export function paragraph(
  pdf: Pdf,
  value: string,
  { size = 9, color = COLORS.muted, font = pdf.regular }: { size?: number; color?: RGB; font?: PDFFont } = {},
): void {
  const lines = wrapText(value, font, size, CONTENT_WIDTH);
  const height = lines.length * (size + 3);
  if (height <= PAGE_SPACE) ensure(pdf, height);
  for (const words of lines) {
    ensure(pdf, size + 3);
    text(pdf, words, MARGIN, { size, color, font });
    pdf.y -= size + 3;
  }
}

/** Starts a section on a page of its own (it takes as many as it needs), with a large title that reads as the page's heading; a wide one lies on its side. */
export function section(pdf: Pdf, label: string, name: string, isWide = false): void {
  if (isWide) newWidePage(pdf);
  else if (!atPageTop(pdf)) newPage(pdf);
  eyebrow(pdf, label, 8);
  pdf.y -= 14;
  title(pdf, name, 20);
  pdf.y -= 28;
  rule(pdf, { thickness: 1.5, color: COLORS.forest });
  pdf.y -= 14;
}

/** Starts a section on the current page, with a smaller title. */
export function sectionHere(pdf: Pdf, label: string, name: string): void {
  ensure(pdf, 90);
  if (!atPageTop(pdf)) pdf.y -= 10;
  eyebrow(pdf, label, 7.5);
  pdf.y -= 12;
  title(pdf, name, 14);
  pdf.y -= 22;
}

/**
 * Starts a section below the one before it, or on the next page when its
 * heading and the first `room` points of its content don't fit here: for PDFs
 * of short sections, so their pages aren't mostly empty.
 */
export function followingSection(pdf: Pdf, label: string, name: string, room: number): void {
  ensure(pdf, SECTION_HEADING_SPACE + room);
  if (!atPageTop(pdf)) pdf.y -= SECTION_GAP;
  sectionHere(pdf, label, name);
}

/** The space around a number box, its height with a note of one line, and what each line more takes. */
export const BOX = { gap: 10, height: 50, pad: 10, noteLine: 9 };

/** Label/value boxes in one row, in the app's soft colour, as tall as the longest note needs. */
export function numberBoxes(pdf: Pdf, items: Array<{ label: string; value: string; note?: string | undefined }>): void {
  const { gap, pad, noteLine } = BOX;
  const width = (CONTENT_WIDTH - gap * (items.length - 1)) / items.length;
  const notes = items.map(({ note }) => (note ? wrapText(note, pdf.regular, 7, width - pad * 2) : []));
  const height = BOX.height + Math.max(0, ...notes.map((lines) => lines.length - 1)) * noteLine;
  /** One line of it, cut to the box. */
  const inBox = (value: string, font: PDFFont, size: number) => itemAt(wrapText(value, font, size, width - pad * 2), 0);
  ensure(pdf, height + gap);
  const top = pdf.y;
  items.forEach((item, index) => {
    const x = MARGIN + index * (width + gap);
    softBox(pdf, { x, top, width, height });
    const value = inBox(item.value, pdf.bold, 15);
    decorateNumber(pdf, { turn: index, right: x + width, width, used: pdf.bold.widthOfTextAtSize(value, 15) });
    text(pdf, inBox(item.label, pdf.regular, 8), x + pad, { size: 8, color: COLORS.muted, top: top - 8 });
    text(pdf, value, x + pad, { size: 15, font: pdf.bold, top: top - 21 });
    itemAt(notes, index).forEach((words, row) =>
      text(pdf, words, x + pad, { size: 7, color: COLORS.muted, top: top - 39 - row * noteLine }),
    );
  });
  pdf.y -= height + gap;
}

/** "Page 1 of 3" and the document's title at the bottom of every page; then the file's bytes. */
export function finish(pdf: Pdf, name: string): Promise<Uint8Array> {
  const pages = pdf.doc.getPages();
  const style = { size: 7.5, color: COLORS.muted, top: MARGIN + 7.5 };
  pages.forEach((page, index) => {
    const onPage = { ...pdf, page };
    const right = page.getWidth() - MARGIN;
    line(onPage, { left: MARGIN, right, y: MARGIN + 14 });
    const number = t("Page {n} of {total}", { n: index + 1, total: pages.length });
    const room = right - MARGIN - pdf.regular.widthOfTextAtSize(number, style.size) - 12;
    text(onPage, shortened(`Gather · ${name}`, pdf.regular, style.size, room), MARGIN, style);
    textRight(onPage, number, right, style);
  });
  return pdf.doc.save();
}
