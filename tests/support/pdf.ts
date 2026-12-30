/** Reads back the PDFs the app makes. */
import fs from "node:fs";
import path from "node:path";

import { getDocument, type PDFPageProxy } from "pdfjs-dist/legacy/build/pdf.mjs";

export const fontFile = (name: string) =>
  fs.readFileSync(path.resolve(import.meta.dirname, "../../public/fonts", name));

/** The fonts every PDF is written with. */
export const FONTS = { regular: fontFile("DejaVuSans-common.ttf"), bold: fontFile("DejaVuSans-Bold-common.ttf") };

/** Reads every page of a PDF. */
export async function readPages<T>(bytes: Uint8Array, read: (page: PDFPageProxy) => Promise<T>): Promise<T[]> {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: false });
  const pdf = await task.promise;
  const pages: T[] = [];
  for (let number = 1; number <= pdf.numPages; number++) pages.push(await read(await pdf.getPage(number)));
  await task.destroy();
  return pages;
}

/** The non-breaking spaces in amounts, as plain ones. */
export const plainSpaces = (text: string) => text.replace(/[\u00a0\u202f]/g, " ");

/** Each piece of text on a page and where it stands, without the empty ones. */
export async function placedText(page: PDFPageProxy) {
  const { items } = await page.getTextContent();
  return items.flatMap((item) => {
    if (!("str" in item) || !item.str.trim()) return [];
    const [, , , , x = 0, y = 0] = item.transform as number[];
    return [{ text: item.str, x, y, right: x + item.width }];
  });
}

/** The text of each page, one piece to a line. */
export const pageTexts = (bytes: Uint8Array) =>
  readPages(bytes, async (page) => {
    const { items } = await page.getTextContent();
    return plainSpaces(items.map((item) => ("str" in item ? item.str : "")).join("\n"));
  });

/** All the text of a PDF. */
export const pdfText = async (bytes: Uint8Array) => (await pageTexts(bytes)).join("\n");
