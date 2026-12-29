/**
 * Shared pieces of the app's PDF exports: A4 page layout, the app's colours,
 * the embedded DejaVu fonts (so Romanian diacritics print in every viewer),
 * the title block, numbered footers and the browser download.
 *
 * Every PDF export (budget, seating plan, children report) builds on this
 * module; add shared pieces here rather than to one export.
 */
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, rgb, type PDFFont, type PDFPage, type RGB } from "pdf-lib";

import { formatDate } from "@/lib/client/format";
import { handOver, inIphoneApp } from "@/lib/client/installed";
import { shownLettering, shownLook, shownPalette } from "@/lib/client/theme";
import { currentLang, t } from "@/lib/i18n";
import { paletteColors, type PaletteColor } from "@/lib/palette";

import { PdfLook, type PdfArt } from "./pdf-look";

/** The files a PDF is made with. */
export interface PdfAssets {
  regular: ArrayBuffer | Uint8Array;
  bold: ArrayBuffer | Uint8Array;
  /** The drawings of the wedding's look and the script of its titles; without them the PDF is plain. */
  art?: PdfArt;
}

// A4 in points.
export const PAGE_WIDTH = 595.28;
export const PAGE_HEIGHT = 841.89;
export const MARGIN = 42;
export const CONTENT_WIDTH = PAGE_WIDTH - MARGIN * 2;
/** Kept free at the bottom of each page for the footer. */
export const FOOTER_SPACE = 34;
/** The lowest y content may reach. */
export const CONTENT_BOTTOM = MARGIN + FOOTER_SPACE;

export const hex = (value: string): RGB => {
  const number = Number.parseInt(value.slice(1), 16);
  return rgb(((number >> 16) & 255) / 255, ((number >> 8) & 255) / 255, (number & 255) / 255);
};

/** A colour of the wedding's palette (src/lib/palette.ts), as this browser shows it now. */
export const paletteColor = (name: PaletteColor): RGB => hex(paletteColors(shownPalette())[name]);

/** The app's colours for PDFs; read when drawing, since the couple can change the palette. */
export const COLORS = {
  get ink() {
    return paletteColor("ink");
  },
  get muted() {
    return paletteColor("muted");
  },
  get forest() {
    return paletteColor("forest");
  },
  get line() {
    return paletteColor("line-dark");
  },
  get soft() {
    return paletteColor("soft");
  },
  get leaf() {
    return paletteColor("leaf");
  },
  get lime() {
    return paletteColor("lime");
  },
  get clay() {
    return paletteColor("eyebrow");
  },
  get coral() {
    return paletteColor("coral");
  },
  get plum() {
    return paletteColor("plum");
  },
  get white() {
    return paletteColor("surface");
  },
};

/** User text on one line: PDF text has no line breaks or tabs. */
export const clean = (value: unknown) =>
  String(value ?? "")
    .replace(/\s+/g, " ")
    .trim();

/** Splits text into lines no wider than `width`; very long words are cut. */
export function wrapText(value: string, font: PDFFont, size: number, width: number): string[] {
  const lines: string[] = [];
  let line = "";
  const fits = (candidate: string) => font.widthOfTextAtSize(candidate, size) <= width;
  for (const word of clean(value).split(" ")) {
    const candidate = line ? `${line} ${word}` : word;
    if (fits(candidate)) {
      line = candidate;
      continue;
    }
    if (line) lines.push(line);
    line = "";
    let rest = word;
    while (rest && !fits(rest)) {
      // Longest prefix that fits (at least one character), found by halving.
      let cut = 1;
      let high = rest.length - 1;
      while (cut < high) {
        const mid = Math.ceil((cut + high) / 2);
        if (fits(rest.slice(0, mid))) cut = mid;
        else high = mid - 1;
      }
      lines.push(rest.slice(0, cut));
      rest = rest.slice(cut);
    }
    line = rest;
  }
  if (line || !lines.length) lines.push(line);
  return lines;
}

/** A new A4 document with the app's fonts and the look's drawings embedded, and its metadata set. */
export async function createPdf(title: string, fonts: PdfAssets) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const regular = await doc.embedFont(fonts.regular, { subset: true });
  const bold = await doc.embedFont(fonts.bold, { subset: true });
  doc.setTitle(title);
  doc.setCreator("Gather");
  doc.setProducer("Gather");
  doc.setLanguage(currentLang());
  return new PdfWriter(doc, regular, bold, fonts.art && (await PdfLook.embed(doc, fonts.art)));
}

/** Room on an empty page, between the top margin and the footer. */
export const PAGE_SPACE = PAGE_HEIGHT - MARGIN - CONTENT_BOTTOM;

/** Extra room above a section that shares its page with the one before. */
const SECTION_GAP = 14;
/** What the `samePage` section heading takes. */
const HEADING_HEIGHT = 44;
/** What `flowSection` puts above a section's content. */
export const SECTION_HEADING_SPACE = SECTION_GAP + HEADING_HEIGHT;

/**
 * Lays out pages top to bottom. Each section starts on a new page (`section`)
 * or, in PDFs of short sections, follows the one before (`flowSection`). A
 * block (a paragraph, a row, a card) that does not fit in the room left moves
 * whole to the next page instead of being split; only a block taller than a
 * whole page is split.
 */
export class PdfWriter {
  page!: PDFPage;
  y = 0;

  constructor(
    readonly doc: PDFDocument,
    readonly regular: PDFFont,
    readonly bold: PDFFont,
    /** What the pages are decorated with, in the room the content leaves free. */
    readonly look?: PdfLook,
  ) {
    this.newPage();
  }

  newPage() {
    this.page = this.doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
    this.y = PAGE_HEIGHT - MARGIN;
    // Before the content, which is written over it.
    this.look?.page(this.page, this.doc.getPageCount() === 1);
  }

  /** A title, where one of `size` in bold goes; larger and in script when the couple picked it. */
  private title(value: string, size: number) {
    const { script } = this.look ?? {};
    if (!script) return this.text(value, MARGIN, size, { font: this.bold, color: COLORS.forest });
    // A little higher, so its tails stay clear of the line below.
    this.page.drawText(value, {
      x: MARGIN,
      y: this.y - size * 0.8,
      size: size * 1.4,
      font: script,
      color: COLORS.plum,
    });
  }

  /** The small capitalised label above a title; a title in script stands alone, and needs its room. */
  private eyebrow(value: string, size: number) {
    if (!this.look?.script) this.text(value, MARGIN, size, { font: this.bold, color: COLORS.clay });
  }

  /** A small drawing at the right end of a number's box, unless the number (as wide as `used`) needs the room. */
  numberArt(kind: number, right: number, width: number, used: number) {
    if (used + 46 <= width) this.look?.number(this.page, kind, right, this.y);
  }

  /** Nothing has been drawn on this page yet. */
  get atPageTop() {
    return this.y >= PAGE_HEIGHT - MARGIN - 0.01;
  }

  /** Starts a new page unless `height` more points fit on this one (or it is still empty). */
  ensure(height: number) {
    if (this.y - height < CONTENT_BOTTOM && !this.atPageTop) this.newPage();
  }

  /** Text whose top sits at `top` (default: the current line). */
  text(value: string, x: number, size: number, options: { font?: PDFFont; color?: RGB; top?: number } = {}) {
    this.page.drawText(value, {
      x,
      y: (options.top ?? this.y) - size,
      size,
      font: options.font ?? this.regular,
      color: options.color ?? COLORS.ink,
    });
  }

  /** Text ending at `right`. */
  textRight(value: string, right: number, size: number, options: { font?: PDFFont; color?: RGB; top?: number } = {}) {
    const width = (options.font ?? this.regular).widthOfTextAtSize(value, size);
    this.text(value, right - width, size, options);
  }

  wrap(value: string, font: PDFFont, size: number, width: number) {
    return wrapText(value, font, size, width);
  }

  /** Wrapped text; it moves whole to the next page when it does not fit here but fits on a page. */
  paragraph(value: string, size = 9, color = COLORS.muted, font = this.regular) {
    const lines = this.wrap(value, font, size, CONTENT_WIDTH);
    const height = lines.length * (size + 3);
    if (height <= PAGE_SPACE) this.ensure(height);
    for (const line of lines) {
      this.ensure(size + 3);
      this.text(line, MARGIN, size, { color, font });
      this.y -= size + 3;
    }
  }

  /**
   * Starts a section on a new page (it takes as many pages as it needs): a
   * small capitalised label above a large title and a line, so the section
   * reads as the page's own heading. `samePage` continues the current page
   * instead, with a smaller title (the seating plan's first page, and
   * `flowSection`).
   */
  section(eyebrow: string, title: string, options: { samePage?: boolean } = {}) {
    if (options.samePage) {
      this.ensure(90);
      if (!this.atPageTop) this.y -= 10;
      this.eyebrow(eyebrow, 7.5);
      this.y -= 12;
      this.title(title, 14);
      this.y -= 22;
      return;
    }
    if (!this.atPageTop) this.newPage();
    this.eyebrow(eyebrow, 8);
    this.y -= 14;
    this.title(title, 20);
    this.y -= 28;
    this.rule(1.5, COLORS.forest);
    this.y -= 14;
  }

  /**
   * Starts a section below the one before it, or on the next page when its
   * heading and the first `room` points of its content don't fit here.
   */
  flowSection(eyebrow: string, title: string, room: number) {
    this.ensure(SECTION_HEADING_SPACE + room);
    if (!this.atPageTop) this.y -= SECTION_GAP;
    this.section(eyebrow, title, { samePage: true });
  }

  /** "GATHER" and the date, the document's title, then a few lines under it. */
  titleBlock(title: string, generatedOn: string, lines: Array<{ text: string; size?: number; strong?: boolean }> = []) {
    this.text("GATHER", MARGIN, 8, { font: this.bold, color: COLORS.leaf });
    const made = t("Generated on {date}", { date: formatDate(generatedOn) });
    // The corner is the drawing's when there is one.
    if (this.look?.decorated)
      this.text(made, MARGIN + this.bold.widthOfTextAtSize("GATHER", 8) + 10, 8, { color: COLORS.muted });
    else this.textRight(made, PAGE_WIDTH - MARGIN, 8, { color: COLORS.muted });
    this.y -= 16;
    this.title(title, 24);
    this.y -= 32;
    for (const line of lines) {
      this.paragraph(line.text, line.size ?? 8, line.strong ? COLORS.ink : COLORS.muted);
      if (line.strong) this.y -= 2;
    }
    this.y -= 4;
    this.rule(1.5, COLORS.forest);
    this.y -= 12;
  }

  rule(thickness = 0.5, color = COLORS.line) {
    this.page.drawLine({
      start: { x: MARGIN, y: this.y },
      end: { x: PAGE_WIDTH - MARGIN, y: this.y },
      thickness,
      color,
    });
  }

  /** Label/value boxes in one row, in the app's soft colour. */
  stats(items: Array<{ label: string; value: string; note?: string }>) {
    const gap = 10;
    const height = 50;
    const width = (CONTENT_WIDTH - gap * (items.length - 1)) / items.length;
    this.ensure(height + gap);
    items.forEach((item, index) => {
      const x = MARGIN + index * (width + gap);
      this.page.drawRectangle({
        x,
        y: this.y - height,
        width,
        height,
        color: COLORS.soft,
        borderColor: COLORS.line,
        borderWidth: 0.5,
      });
      const label = this.wrap(item.label, this.regular, 8, width - 20)[0];
      const value = this.wrap(item.value, this.bold, 15, width - 20)[0];
      this.numberArt(index, x + width, width, this.bold.widthOfTextAtSize(value, 15));
      this.text(label, x + 10, 8, { color: COLORS.muted, top: this.y - 8 });
      this.text(value, x + 10, 15, { font: this.bold, top: this.y - 21 });
      if (item.note)
        this.text(this.wrap(item.note, this.regular, 7, width - 20)[0], x + 10, 7, {
          color: COLORS.muted,
          top: this.y - 39,
        });
    });
    this.y -= height + gap;
  }

  /** "Page 1 of 3" and the title at the bottom of every page. */
  footers(title: string) {
    const pages = this.doc.getPages();
    pages.forEach((page, index) => {
      const label = t("Page {n} of {total}", { n: index + 1, total: pages.length });
      page.drawLine({
        start: { x: MARGIN, y: MARGIN + 14 },
        end: { x: PAGE_WIDTH - MARGIN, y: MARGIN + 14 },
        thickness: 0.5,
        color: COLORS.line,
      });
      page.drawText(title, { x: MARGIN, y: MARGIN, size: 7.5, font: this.regular, color: COLORS.muted });
      const width = this.regular.widthOfTextAtSize(label, 7.5);
      page.drawText(label, {
        x: PAGE_WIDTH - MARGIN - width,
        y: MARGIN,
        size: 7.5,
        font: this.regular,
        color: COLORS.muted,
      });
    });
  }
}

let fontCache: Promise<PdfAssets> | null = null;

/** The DejaVu fonts from public/fonts, fetched once. */
function loadFonts(): Promise<PdfAssets> {
  const load = async (name: string) => {
    const response = await fetch(`/fonts/${name}`);
    if (!response.ok) throw new Error(`Font ${name} could not be loaded (${response.status})`);
    return response.arrayBuffer();
  };
  fontCache ??= Promise.all([load("DejaVuSans.ttf"), load("DejaVuSans-Bold.ttf")])
    .then(([regular, bold]) => ({ regular, bold }))
    .catch((error) => {
      fontCache = null;
      throw error;
    });
  return fontCache;
}

/** The fonts, the drawings of the look this browser shows and the script of its titles. */
export async function loadPdfAssets(): Promise<PdfAssets> {
  const { loadPdfArt } = await import("./pdf-art");
  // Without the drawings (a lost connection, say) a plain PDF is still better than none.
  const [fonts, art] = await Promise.all([
    loadFonts(),
    loadPdfArt(shownLook(), shownLettering()).catch(() => undefined),
  ]);
  return { ...fonts, art };
}

/** Saves PDF bytes through the browser's download, or the share sheet in the iPhone's Home Screen app. */
export async function downloadPdfFile(bytes: Uint8Array, filename: string): Promise<void> {
  if (inIphoneApp()) return handOver(new File([bytes as BlobPart], filename, { type: "application/pdf" }));
  const url = URL.createObjectURL(new Blob([bytes as BlobPart], { type: "application/pdf" }));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.append(link);
  link.click();
  link.remove();
  // Give the browser time to start the download before releasing the file.
  setTimeout(() => URL.revokeObjectURL(url), 10_000);
}
