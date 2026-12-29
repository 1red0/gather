/**
 * The looks in the PDFs: every look keeps the plain PDF's pages and text where
 * they are, its drawings load only when it uses them, and an export never
 * fails for want of a drawing.
 */
import fs from "node:fs";
import path from "node:path";

import { getDocument, OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { afterEach, describe, expect, it, vi } from "vitest";

import type { ApiRecord } from "@/lib/client/api";
import { loadPdfArt } from "@/lib/client/pdf-art";
import { PDF_PIECES, type PdfArt } from "@/lib/client/pdf-look";
import { buildSeatingPdf } from "@/lib/client/seating-pdf";
import { LOOKS, type Lettering, type Look } from "@/lib/domain/enums";

const fontFile = (name: string) => fs.readFileSync(path.resolve(import.meta.dirname, "../public/fonts", name));
const fonts = { regular: fontFile("DejaVuSans.ttf"), bold: fontFile("DejaVuSans-Bold.ttf") };
/** One transparent pixel. */
const PNG = Buffer.from(
  "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNkYPhfDwAChwGA60e6kgAAAABJRU5ErkJggg==",
  "base64",
);
const DECORATED = LOOKS.filter((look) => look !== "plain");

const art = (look: Look, lettering: Lettering = "simple"): PdfArt => ({
  look,
  pieces: Object.fromEntries(PDF_PIECES[look].map((piece) => [piece, PNG])),
  script: lettering === "script" ? fontFile("PinyonScript.ttf") : undefined,
});

const record = (fields: Record<string, unknown>) => fields as ApiRecord;
/** Three tables of ten, one guest in three with two children who eat differently. */
const input = {
  tables: [1, 2, 3].map((id) => record({ id, name: null, table_type: "guests", capacity: 14 })),
  guests: Array.from({ length: 30 }, (_, index) =>
    record({
      id: index + 1,
      name: `Invitat ${index + 1}`,
      rsvp_status: "yes",
      menu_type: "standard",
      guest_type: "guest",
      table_id: 1 + (index % 3),
      partner_id: null,
      children_count: index % 9 ? 0 : 2,
      children_menus: index % 9 ? [] : ["child", "vegetarian"],
    }),
  ),
  eventLine: "sâmbătă, 12 septembrie 2027 · Conacul Bălănești",
  generatedOn: "2026-12-17",
};

/** Each page's text with where it stands, and how many pictures and lines are drawn. */
async function read(bytes: Uint8Array) {
  const task = getDocument({ data: new Uint8Array(bytes), useSystemFonts: false });
  const pdf = await task.promise;
  const pages = [];
  for (let number = 1; number <= pdf.numPages; number++) {
    const page = await pdf.getPage(number);
    const items = (await page.getTextContent()).items.flatMap((item) =>
      "str" in item && item.str.trim()
        ? [
            {
              text: item.str,
              x: Math.round(item.transform[4]),
              y: Math.round(item.transform[5]),
              right: item.transform[4] + item.width,
            },
          ]
        : [],
    );
    const { fnArray } = await page.getOperatorList();
    pages.push({
      items,
      pictures: fnArray.filter((operation) => operation === OPS.paintImageXObject).length,
      operations: fnArray.length,
    });
  }
  await task.destroy();
  return pages;
}

afterEach(() => vi.unstubAllGlobals());

describe("the looks in the PDFs", () => {
  it.each(DECORATED)("%s decorates every page and moves none of the content", async (look) => {
    const plain = await read(await buildSeatingPdf(input, fonts));
    const decorated = await read(await buildSeatingPdf(input, { ...fonts, art: art(look) }));
    expect(decorated).toHaveLength(plain.length);
    // Everything under a title: the numbers, the tables, the guests and the footers.
    const content = (page: (typeof plain)[number]) =>
      page.items.filter(({ y }) => y < 740).map(({ text, x, y }) => `${text} ${x} ${y}`);
    decorated.forEach((page, index) => {
      expect(content(page)).toEqual(content(plain[index]));
      expect(page.operations).toBeGreaterThan(plain[index].operations);
      expect(page.pictures > 0).toBe(look !== "leaves");
    });
  });

  it.each(LOOKS)("%s with titles in calligraphic letters changes only the titles", async (look) => {
    const simple = await read(
      await buildSeatingPdf(input, { ...fonts, art: look === "plain" ? undefined : art(look) }),
    );
    const script = await read(await buildSeatingPdf(input, { ...fonts, art: art(look, "script") }));
    expect(script).toHaveLength(simple.length);
    // The titles and the small capitals above them, which a title in script does without.
    const titles = /^(?:[A-ZĂÂÎȘȚ ]+|Mese|Mesele pe scurt|Așezarea la mese|Invitații de la A la Z) \d+ \d+$/;
    const rest = (page: (typeof simple)[number]) =>
      page.items.map(({ text, x, y }) => `${text} ${x} ${y}`).filter((line) => !titles.test(line));
    script.forEach((page, index) => expect(rest(page)).toEqual(rest(simple[index])));
    expect(script[0].items).not.toEqual(simple[0].items);
  });

  it("wraps a table's menus inside its card", async () => {
    const pages = await read(await buildSeatingPdf(input, fonts));
    // A4 is 595 points wide, with a margin of 42.
    for (const { items } of pages) for (const { text, right } of items) expect(right, text).toBeLessThanOrEqual(554);
  });

  it("loads only what the look uses, as PNG, and nothing for the plain one", async () => {
    const asked: string[] = [];
    vi.stubGlobal("fetch", async (address: string) => {
      asked.push(address);
      return new Response(PNG);
    });
    vi.stubGlobal("createImageBitmap", async () => ({ width: 1, height: 1 }));
    vi.stubGlobal("document", {
      createElement: () => ({
        getContext: () => ({ drawImage: () => {} }),
        toBlob: (done: (blob: Blob) => void) => done(new Blob([PNG])),
      }),
    });

    expect(await loadPdfArt("plain", "simple")).toBeUndefined();
    expect(await loadPdfArt("leaves", "simple")).toEqual({ look: "leaves", pieces: {}, script: undefined });
    expect(asked).toEqual([]);

    const vine = await loadPdfArt("vine", "simple");
    expect(Object.keys(vine!.pieces)).toEqual(PDF_PIECES.vine);
    expect(asked).toHaveLength(PDF_PIECES.vine.length);
    expect((await loadPdfArt("save-the-date", "simple"))!.script).toBeUndefined();
    expect(await loadPdfArt("plain", "script")).toEqual({ look: "plain", pieces: {}, script: expect.any(ArrayBuffer) });

    vi.stubGlobal("fetch", async () => new Response(null, { status: 404 }));
    await expect(loadPdfArt("vine", "simple")).rejects.toThrow("could not be loaded (404)");
  });

  it("gives a plain PDF when a drawing can't be loaded, and none without its fonts", async () => {
    vi.resetModules();
    const { loadPdfAssets } = await import("@/lib/client/pdf-kit");
    vi.stubGlobal("fetch", async () => new Response(null, { status: 404 }));
    await expect(loadPdfAssets()).rejects.toThrow("DejaVuSans");
    vi.stubGlobal("fetch", async (address?: string) =>
      String(address).includes("DejaVu") ? new Response(PNG) : new Response(null, { status: 404 }),
    );
    const assets = await loadPdfAssets();
    expect(assets.regular).toBeInstanceOf(ArrayBuffer);
    expect(assets.art).toBeUndefined();
  });
});
