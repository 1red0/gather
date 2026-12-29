/**
 * The looks of the app (src/components/Look.tsx) in the PDFs: the same vines,
 * leaves and flowers beside a document's title, in the top corner of its other
 * pages and on its number boxes. Only in room the content leaves free, so every
 * look has the page breaks of the plain one, and never behind a table or a list.
 */
import { degrees, LineCapStyle, type PDFDocument, type PDFFont, type PDFImage, type PDFPage, type RGB } from "pdf-lib";

import type { Look } from "@/lib/domain/enums";

import { COLORS, PAGE_HEIGHT, PAGE_WIDTH, paletteColor } from "./pdf-kit";
import { growVine, HEART_LEAF, POT, type VineShape } from "./plants";

/** A painted piece by its file's name; "bloom-heart" is heart.webp. */
export type Piece = `leaf-${0 | 1 | 2 | 3 | 4}` | `bloom-${"heart" | 4 | 6 | 8 | 9 | 10 | 12 | 13}`;

const LEAVES: readonly Piece[] = ["leaf-0", "leaf-1", "leaf-2", "leaf-3", "leaf-4"];

/** The painted pieces each look uses. The heart-shaped leaves are drawn, not painted. */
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
  script?: ArrayBuffer | Uint8Array;
}

/** A drawing's own space: pixels to the right and down from a corner of it, as on the screen. */
interface Place {
  page: PDFPage;
  /** Where its top left corner stands on the page, from the page's top left, in points. */
  left: number;
  top: number;
  /** Points for a pixel. */
  scale: number;
}

type Laid = readonly [kind: "heart" | 4 | 6 | 8 | 9 | 10 | 12 | 13, x: number, y: number, size: number];

/** Over the top right corner, down to the height of the title (88 points). */
const TITLE_BRANCH: VineShape = {
  points: [
    [318, 92],
    [298, 66],
    [262, 44],
    [206, 30],
    [142, 34],
    [82, 20],
    [14, 26],
  ],
  count: 17,
  from: 24,
  to: 36,
  blooms: [
    [0.24, 24],
    [0.55, 18],
    [0.86, 14],
  ],
};
/** Within the margin of the other pages. */
const PAGE_BRANCH: VineShape = {
  points: [
    [162, 58],
    [142, 40],
    [116, 22],
    [78, 16],
    [38, 10],
    [6, 8],
  ],
  count: 9,
  from: 20,
  to: 28,
  blooms: [
    [0.33, 19],
    [0.68, 13],
  ],
};

const TITLE_FLOWERS: readonly Laid[] = [
  [13, 280, 40, 92],
  [6, 212, 24, 42],
  [12, 174, 48, 36],
  ["heart", 136, 26, 24],
  [10, 104, 46, 24],
  [4, 74, 28, 15],
  [8, 234, 70, 34],
  [9, 188, 80, 13],
  ["heart", 38, 48, 16],
];
const PAGE_FLOWERS: readonly Laid[] = [
  [13, 116, 34, 56],
  [6, 74, 22, 30],
  ["heart", 48, 44, 18],
  [12, 104, 64, 20],
  [4, 70, 56, 12],
  [9, 26, 26, 12],
];

/** Pots beside the title, each grown a little more than the one before: [from the left, the plant's height, its flower and that one's size]. */
const POTS: ReadonlyArray<readonly [x: number, height: number, kind: 8 | 12 | 13 | null, size: number]> = [
  [24, 26, null, 0],
  [76, 42, 12, 24],
  [130, 56, 13, 42],
];
/** Growing from the lower edge of every page: the same without pots. */
const EDGE_FLOWERS: ReadonlyArray<readonly [x: number, height: number, kind: "heart" | 8 | 10 | 12, size: number]> = [
  [10, 26, 10, 15],
  [34, 38, 12, 20],
  [60, 22, "heart", 14],
  [84, 34, 8, 20],
];

const NUMBER_FLOWERS: readonly Laid[] = [
  [8, 13, 13, 25],
  ["heart", 13, 13, 20],
  [12, 13, 13, 25],
  [10, 13, 13, 21],
];
const SPRIG_FLOWERS = [8, "heart", 10, "heart"] as const;

const mixedIntoPaper = (color: RGB, share: number): RGB => ({
  ...color,
  red: 1 - (1 - color.red) * share,
  green: 1 - (1 - color.green) * share,
  blue: 1 - (1 - color.blue) * share,
});

export class PdfLook {
  private constructor(
    private readonly look: Look,
    private readonly pieces: Partial<Record<Piece, PDFImage>>,
    /** What titles are written in, instead of the app's bold. */
    readonly script?: PDFFont,
  ) {}

  static async embed(doc: PDFDocument, { look, pieces, script }: PdfArt): Promise<PdfLook> {
    const images = await Promise.all(
      Object.entries(pieces).map(async ([piece, file]) => [piece, await doc.embedPng(file)] as const),
    );
    return new PdfLook(look, Object.fromEntries(images), script && (await doc.embedFont(script, { subset: true })));
  }

  /** Whether the top right corner of the first page is taken by a drawing. */
  get decorated() {
    return this.look !== "plain";
  }

  /** On a new page, before anything is written: the first has the document's title, the others only their margins to spare. */
  page(page: PDFPage, first: boolean) {
    const corner = (width: number, scale: number): Place => ({ page, left: PAGE_WIDTH - width * scale, top: 0, scale });
    switch (this.look) {
      case "vine-numbers":
      case "vine":
        return first ? this.vine(corner(300, 0.75), TITLE_BRANCH) : this.vine(corner(150, 0.68), PAGE_BRANCH);
      case "leaves":
        if (!first) return this.heartLeaf(corner(110, 1), 104, 8, 66, -80);
        this.heartLeaf(corner(250, 1), 236, 24, 128, -82);
        return this.heartLeaf(corner(250, 1), 84, -8, 66, -118);
      case "save-the-date":
        return first ? this.flowers(corner(330, 0.82), TITLE_FLOWERS) : this.flowers(corner(126, 0.55), PAGE_FLOWERS);
      case "numbers":
        if (first) this.pots({ page, left: PAGE_WIDTH - 178, top: 0, scale: 0.8 });
        return this.edgeFlowers({ page, left: PAGE_WIDTH / 2 - 38, top: PAGE_HEIGHT, scale: 0.8 });
    }
  }

  /** At the right of a number, under its label and above its note: 22 points wide and high. `y` is the top of its box, from the foot of the page. */
  number(page: PDFPage, kind: number, right: number, y: number) {
    const place: Place = { page, left: right - 30, top: PAGE_HEIGHT - y + 16, scale: 0.8 };
    if (this.look === "leaves") this.heartLeaf(place, 13, 26, 26, kind % 2 ? 14 : -14, true);
    if (this.look === "save-the-date") this.flowers(place, [NUMBER_FLOWERS[kind % NUMBER_FLOWERS.length]]);
    if (this.look === "numbers") {
      this.vine(
        { ...place, scale: 0.42 },
        {
          points: [
            [24, 52],
            [22, 36],
            [26, 20],
            [24, 8],
          ],
          count: 5,
          from: 17,
          to: 21,
          blooms: [[1, 20, SPRIG_FLOWERS[kind % SPRIG_FLOWERS.length]]],
        },
      );
    }
  }

  /** A painted piece, turned clockwise around its foot (a leaf) or its middle (a bloom). */
  private piece({ page, left, top, scale }: Place, piece: Piece, x: number, y: number, height: number, turn: number) {
    const image = this.pieces[piece];
    if (!image) return;
    const size = height * scale;
    const width = (size * image.width) / image.height;
    const below = piece.startsWith("leaf") ? 0 : size / 2;
    const angle = (-turn * Math.PI) / 180;
    page.drawImage(image, {
      // pdf-lib turns a picture around its lower left corner.
      x: left + x * scale - (width / 2) * Math.cos(angle) + below * Math.sin(angle),
      y: PAGE_HEIGHT - top - y * scale - (width / 2) * Math.sin(angle) - below * Math.cos(angle),
      width,
      height: size,
      rotate: degrees(-turn),
    });
  }

  private stem({ page, left, top, scale }: Place, path: string) {
    page.drawSvgPath(path, {
      x: left,
      y: PAGE_HEIGHT - top,
      scale,
      borderColor: COLORS.muted,
      borderWidth: 1.5,
      borderLineCap: LineCapStyle.Round,
    });
  }

  private vine(place: Place, shape: VineShape) {
    const { stem, leaves, blooms } = growVine(shape);
    this.stem(place, stem);
    for (const leaf of leaves) this.piece(place, `leaf-${leaf.art}` as Piece, leaf.x, leaf.y, leaf.height, leaf.turn);
    for (const bloom of blooms) this.piece(place, `bloom-${bloom.kind}` as Piece, bloom.x, bloom.y, bloom.size, -8);
  }

  private flowers(place: Place, flowers: readonly Laid[]) {
    flowers.forEach(([kind, x, y, size], index) =>
      this.piece(place, `bloom-${kind}`, x, y, size, ((index * 17) % 40) - 20),
    );
  }

  /** One heart-shaped leaf, in the wedding's own colour; `strong` on a small one. */
  private heartLeaf(
    { page, left, top, scale }: Place,
    x: number,
    y: number,
    height: number,
    turn: number,
    strong = false,
  ) {
    const size = (height * scale) / 100;
    const ink = mixedIntoPaper(COLORS.leaf, strong ? 1 : 0.45);
    const at = {
      x: left + x * scale,
      y: PAGE_HEIGHT - top - y * scale,
      scale: size,
      rotate: degrees(-turn),
      borderColor: ink,
      borderLineCap: LineCapStyle.Round,
    };
    page.drawSvgPath(HEART_LEAF.edge, {
      ...at,
      color: mixedIntoPaper(COLORS.leaf, strong ? 0.22 : 0.12),
      borderWidth: 0.9 / size,
    });
    page.drawSvgPath(HEART_LEAF.veins, { ...at, borderWidth: 0.6 / size });
  }

  private pots(place: Place) {
    // Their feet stand level with the title's.
    const ground = 106;
    for (const [x, height, kind, size] of POTS) {
      const at: Place = {
        ...place,
        left: place.left + (x - 30) * place.scale,
        top: place.top + (ground - 53) * place.scale,
        scale: place.scale / 2,
      };
      const rim = 66 / 2 + ground - 53;
      this.vine(
        { ...place, left: place.left + x * place.scale },
        kind === null
          ? {
              points: [
                [0, rim + 2],
                [-1, rim - 8],
                [0, rim - 14],
              ],
              count: 2,
              from: 17,
              to: 19,
              blooms: [],
            }
          : {
              points: [
                [0, rim + 2],
                [-3, rim - height * 0.4],
                [3, rim - height * 0.75],
                [0, rim - height],
              ],
              count: 4,
              from: 15,
              to: 21,
              share: [0.15, 0.8],
              blooms: [[1, size, kind]],
            },
      );
      at.page.drawSvgPath(POT.pot, {
        x: at.left,
        y: PAGE_HEIGHT - at.top,
        scale: at.scale,
        color: paletteColor("tint-peach"),
        borderColor: COLORS.muted,
        borderWidth: 2.6,
      });
    }
  }

  private edgeFlowers(place: Place) {
    for (const [x, height, kind, size] of EDGE_FLOWERS) {
      this.vine(
        { ...place, left: place.left + x * place.scale },
        {
          points: [
            [0, 4],
            [-3, -height * 0.4],
            [2, -height * 0.75],
            [0, -height],
          ],
          count: 3,
          from: 13,
          to: 17,
          share: [0.2, 0.8],
          blooms: [[1, size, kind]],
        },
      );
    }
  }
}
