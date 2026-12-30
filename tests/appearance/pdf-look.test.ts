/**
 * The looks in the PDFs: every look keeps the plain PDF's pages and text where
 * they are, its drawings load only when it uses them, and an export never
 * fails for want of a drawing.
 */

import { OPS } from "pdfjs-dist/legacy/build/pdf.mjs";
import { afterEach, describe, expect, it, vi } from "vitest";

import { loadPdfArt } from "@/shared/pdf/art/files";
import { PDF_PIECES, type PdfArt } from "@/shared/pdf/art/pieces";
import { buildSeatingPdf } from "@/features/seating/pdf/seating-pdf";
import { LOOKS, type Lettering, type Look } from "@/shared/domain/enums";
import { itemAt } from "@/shared/item-at";
import { aGuest, aTable } from "../support/records";
import { FONTS, fontFile, readPages, placedText } from "../support/pdf";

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

/** Three tables of ten, one guest in three with two children who eat differently. */
const input = {
  tables: [1, 2, 3].map((id) => aTable({ id, name: null, table_type: "guests", capacity: 14 })),
  guests: Array.from({ length: 30 }, (_, index) =>
    aGuest({
      id: index + 1,
      name: `Invitat ${index + 1}`,
      rsvp_status: "yes",
      menu_type: "standard",
      guest_type: "friend",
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
const read = (bytes: Uint8Array) =>
  readPages(bytes, async (page) => {
    const items = (await placedText(page)).map((item) => ({ ...item, x: Math.round(item.x), y: Math.round(item.y) }));
    const { fnArray } = await page.getOperatorList();
    return {
      items,
      pictures: fnArray.filter((operation) => operation === OPS.paintImageXObject).length,
      operations: fnArray.length,
    };
  });

afterEach(() => vi.unstubAllGlobals());

describe("the looks in the PDFs", () => {
  it.each(DECORATED)("%s decorates every page and moves none of the content", async (look) => {
    const plain = await read(await buildSeatingPdf(input, FONTS));
    const decorated = await read(await buildSeatingPdf(input, { ...FONTS, art: art(look) }));
    expect(decorated).toHaveLength(plain.length);
    // Everything under a title: the numbers, the tables, the guests and the footers.
    const content = (page: (typeof plain)[number]) =>
      page.items.filter(({ y }) => y < 740).map(({ text, x, y }) => `${text} ${x} ${y}`);
    decorated.forEach((page, index) => {
      expect(content(page)).toEqual(content(itemAt(plain, index)));
      expect(page.operations).toBeGreaterThan(itemAt(plain, index).operations);
      expect(page.pictures > 0).toBe(look !== "leaves");
    });
  });

  it.each(LOOKS)("%s with titles in calligraphic letters changes only the titles", async (look) => {
    const simple = await read(
      await buildSeatingPdf(input, { ...FONTS, art: look === "plain" ? undefined : art(look) }),
    );
    const script = await read(await buildSeatingPdf(input, { ...FONTS, art: art(look, "script") }));
    expect(script).toHaveLength(simple.length);
    // The titles and the small capitals above them, which a title in script does without.
    const titles = /^(?:[A-ZĂÂÎȘȚ ]+|Mese|Mesele pe scurt|Așezarea la mese|Invitații de la A la Z) \d+ \d+$/;
    const rest = (page: (typeof simple)[number]) =>
      page.items.map(({ text, x, y }) => `${text} ${x} ${y}`).filter((line) => !titles.test(line));
    script.forEach((page, index) => expect(rest(page)).toEqual(rest(itemAt(simple, index))));
    expect(itemAt(script, 0).items).not.toEqual(itemAt(simple, 0).items);
  });

  it("wraps a table's menus inside its card", async () => {
    const pages = await read(await buildSeatingPdf(input, FONTS));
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
    const { loadPdfAssets } = await import("@/shared/pdf/files");
    vi.stubGlobal("fetch", async () => new Response(null, { status: 404 }));
    await expect(loadPdfAssets({})).rejects.toThrow("DejaVuSans");
    vi.stubGlobal("fetch", async (address?: string) =>
      String(address).includes("DejaVu") ? new Response(PNG) : new Response(null, { status: 404 }),
    );
    const assets = await loadPdfAssets({});
    expect(assets.regular).toBeInstanceOf(ArrayBuffer);
    expect(assets.art).toBeUndefined();
  });
});
