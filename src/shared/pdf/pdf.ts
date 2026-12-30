/**
 * A PDF being written: its document, its fonts, and where the next thing goes.
 * Every function that draws takes it first and moves `y` down as it goes. A
 * block (a paragraph, a row, a card) that doesn't fit in the room left moves
 * whole to the next page (`ensure`); only one taller than a page is split.
 */
import fontkit from "@pdf-lib/fontkit";
import { PDFDocument, type PDFFont, type PDFPage } from "pdf-lib";

import { currentLang } from "@/shared/i18n";

import { decoratePage } from "./art/decorate";
import { embedArt, type EmbeddedArt, type PdfArt } from "./art/pieces";
import { CONTENT_BOTTOM, MARGIN, PAGE_HEIGHT, PAGE_WIDTH } from "./page";

/** The files a PDF is made with. */
export interface PdfAssets {
  regular: ArrayBuffer | Uint8Array;
  bold: ArrayBuffer | Uint8Array;
  /** The drawings of the wedding's look and the script of its titles; without them the PDF is plain. */
  art?: PdfArt | undefined;
}

export interface Pdf {
  readonly doc: PDFDocument;
  /** The embedded DejaVu fonts, so Romanian letters print in every viewer. */
  readonly regular: PDFFont;
  readonly bold: PDFFont;
  /** What the pages are decorated with, in the room the content leaves free. */
  readonly art?: EmbeddedArt | undefined;
  page: PDFPage;
  /** The top of whatever is drawn next, from the foot of the page. */
  y: number;
}

function addPage(doc: PDFDocument, art?: EmbeddedArt): Pick<Pdf, "page" | "y"> {
  const page = doc.addPage([PAGE_WIDTH, PAGE_HEIGHT]);
  // Before the content, which is written over it.
  if (art) decoratePage(art, page, doc.getPageCount() === 1);
  return { page, y: PAGE_HEIGHT - MARGIN };
}

export function newPage(pdf: Pdf): void {
  Object.assign(pdf, addPage(pdf.doc, pdf.art));
}

/** A page on its side, for a wide drawing. It has no decorations: they are made for the corner of an upright page. */
export function newWidePage(pdf: Pdf): void {
  Object.assign(pdf, { page: pdf.doc.addPage([PAGE_HEIGHT, PAGE_WIDTH]), y: PAGE_WIDTH - MARGIN });
}

/** Nothing has been drawn on this page yet. */
export const atPageTop = (pdf: Pdf): boolean => pdf.y >= pdf.page.getHeight() - MARGIN - 0.01;

/** Starts a new page unless `height` more points fit on this one (or it is still empty). */
export function ensure(pdf: Pdf, height: number): void {
  if (pdf.y - height < CONTENT_BOTTOM && !atPageTop(pdf)) newPage(pdf);
}

/** A new A4 document with the app's fonts and the look's drawings embedded, and its metadata set. */
export async function createPdf(title: string, assets: PdfAssets): Promise<Pdf> {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const regular = await doc.embedFont(assets.regular, { subset: true });
  const bold = await doc.embedFont(assets.bold, { subset: true });
  doc.setTitle(title);
  doc.setCreator("Gather");
  doc.setProducer("Gather");
  doc.setLanguage(currentLang());
  const art = assets.art && (await embedArt(doc, assets.art));
  return { doc, regular, bold, art, ...addPage(doc, art) };
}
