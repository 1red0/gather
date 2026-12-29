/**
 * The looks of the app (src/shared/appearance/Look.tsx) in the PDFs: the same vines,
 * leaves and flowers beside a document's title, in the top corner of its other
 * pages and on its number boxes. Only in room the content leaves free, so every
 * look has the page breaks of the plain one, and never behind a table or a list.
 */
import type { PDFPage } from "pdf-lib";

import type { Look } from "@/shared/domain/enums";
import { itemAt } from "@/shared/item-at";

import { PAGE_HEIGHT, PAGE_WIDTH } from "../page";
import type { EmbeddedArt } from "./pieces";
import { drawEdgeFlowers, drawFlowers, drawHeartLeaf, drawPots, drawVine, LEAF_INK, type Place } from "./plants";
import { NUMBER_FLOWERS, numberSprig, PAGE_BRANCH, PAGE_FLOWERS, TITLE_BRANCH, TITLE_FLOWERS } from "./shapes";

/** What a look draws on a page; `corner` is a drawing of that width in the page's top right corner. */
type Draw = (corner: (width: number, scale: number) => Place) => void;
/** The first page has the document's title, the others only their margins to spare. */
interface PageArt {
  first: Draw;
  others: Draw;
}

const VINE: PageArt = {
  first: (corner) => drawVine(corner(300, 0.75), TITLE_BRANCH),
  others: (corner) => drawVine(corner(150, 0.68), PAGE_BRANCH),
};

const edgeFlowers: Draw = (corner) =>
  drawEdgeFlowers({ ...corner(0, 0.8), left: PAGE_WIDTH / 2 - 38, top: PAGE_HEIGHT });

const PAGE_ART: Partial<Record<Look, PageArt>> = {
  "vine-numbers": VINE,
  vine: VINE,
  leaves: {
    first: (corner) => {
      drawHeartLeaf(corner(250, 1), { x: 236, y: 24, height: 128, turn: -82 });
      drawHeartLeaf(corner(250, 1), { x: 84, y: -8, height: 66, turn: -118 });
    },
    others: (corner) => drawHeartLeaf(corner(110, 1), { x: 104, y: 8, height: 66, turn: -80 }),
  },
  "save-the-date": {
    first: (corner) => drawFlowers(corner(330, 0.82), TITLE_FLOWERS),
    others: (corner) => drawFlowers(corner(126, 0.55), PAGE_FLOWERS),
  },
  numbers: {
    first: (corner) => {
      drawPots({ ...corner(0, 0.8), left: PAGE_WIDTH - 178 });
      edgeFlowers(corner);
    },
    others: edgeFlowers,
  },
};

/** On a new page, before anything is written. */
export function decoratePage({ look, pieces }: EmbeddedArt, page: PDFPage, first: boolean): void {
  PAGE_ART[look]?.[first ? "first" : "others"]((width, scale) => ({
    page,
    pieces,
    left: PAGE_WIDTH - width * scale,
    top: 0,
    scale,
  }));
}

/** 22 points wide and high; `turn` counts the boxes, so neighbours differ. */
const NUMBER_ART: Partial<Record<Look, (place: Place, turn: number) => void>> = {
  leaves: (place, turn) =>
    drawHeartLeaf(place, { x: 13, y: 26, height: 26, turn: turn % 2 ? 14 : -14 }, LEAF_INK.strong),
  "save-the-date": (place, turn) => drawFlowers(place, [itemAt(NUMBER_FLOWERS, turn % NUMBER_FLOWERS.length)]),
  numbers: (place, turn) => drawVine({ ...place, scale: 0.42 }, numberSprig(turn)),
};

interface NumberBox {
  /** Which box it is, from 0. */
  turn: number;
  /** Its right edge. */
  right: number;
  width: number;
  /** How wide the number in it is. */
  used: number;
}

/**
 * A small drawing at the right end of a number's box, under its label and
 * above its note, unless the number needs the room. `y` is the top of the box.
 */
export function decorateNumber(
  { art, page, y }: { art?: EmbeddedArt | undefined; page: PDFPage; y: number },
  { turn, right, width, used }: NumberBox,
): void {
  if (!art || used + 46 > width) return;
  const place: Place = { page, pieces: art.pieces, left: right - 30, top: PAGE_HEIGHT - y + 16, scale: 0.8 };
  NUMBER_ART[art.look]?.(place, turn);
}
