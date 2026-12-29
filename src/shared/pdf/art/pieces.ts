/** The painted pieces each look of the app (src/shared/appearance/Look.tsx) uses in the PDFs. */
import type { PDFDocument, PDFFont, PDFImage } from "pdf-lib";

import type { Look } from "@/shared/domain/enums";

/** A painted piece by its file's name; "bloom-heart" is heart.webp. */
export type Piece = `leaf-${0 | 1 | 2 | 3 | 4}` | `bloom-${"heart" | 4 | 6 | 8 | 9 | 10 | 12 | 13}`;

const LEAVES: readonly Piece[] = ["leaf-0", "leaf-1", "leaf-2", "leaf-3", "leaf-4"];

/** The heart-shaped leaves of "leaves" are drawn, not painted. */
export const PDF_PIECES: Record<Look, readonly Piece[]> = {
  "vine-numbers": [...LEAVES, "bloom-heart"],
  vine: [...LEAVES, "bloom-heart"],
  leaves: [],
  numbers: [...LEAVES, "bloom-heart", "bloom-8", "bloom-10", "bloom-12", "bloom-13"],
  "save-the-date": ["bloom-heart", "bloom-4", "bloom-6", "bloom-8", "bloom-9", "bloom-10", "bloom-12", "bloom-13"],
  plain: [],
};

export interface PdfArt {
  look: Look;
  /** PNG files. */
  pieces: Partial<Record<Piece, Uint8Array>>;
  /** The font of the titles, when they are in script. */
  script?: ArrayBuffer | Uint8Array | undefined;
}

/** The same, inside a document. */
export interface EmbeddedArt {
  readonly look: Look;
  readonly pieces: Partial<Record<Piece, PDFImage>>;
  /** What titles are written in, instead of the app's bold. */
  readonly script?: PDFFont | undefined;
}

export async function embedArt(doc: PDFDocument, { look, pieces, script }: PdfArt): Promise<EmbeddedArt> {
  const images = await Promise.all(
    Object.entries(pieces).map(async ([piece, file]) => [piece, await doc.embedPng(file)] as const),
  );
  return {
    look,
    pieces: Object.fromEntries(images),
    script: script && (await doc.embedFont(script, { subset: true })),
  };
}
