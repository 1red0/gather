/** Draws the plants of the looks on a PDF page: vines, flowers, pots and heart-shaped leaves. */
import { degrees, LineCapStyle, type PDFPage, type RGB } from "pdf-lib";

import { growVine, HEART_LEAF, POT, type VineShape } from "@/shared/appearance/plant-shapes";

import { COLORS, paletteColor } from "../colors";
import { PAGE_HEIGHT } from "../page";
import type { EmbeddedArt, Piece } from "./pieces";
import { EDGE_FLOWERS, POT_TOP, POTS, type Laid } from "./shapes";

/** A drawing's own space: pixels to the right and down from a corner of it, as on the screen. */
export interface Place {
  page: PDFPage;
  pieces: EmbeddedArt["pieces"];
  /** Where its top left corner stands on the page, from the page's top left, in points. */
  left: number;
  top: number;
  /** Points for a pixel. */
  scale: number;
}

/** Where something stands in the drawing, how high it is and how far it is turned clockwise, in degrees. */
interface Standing {
  x: number;
  y: number;
  height: number;
  turn: number;
}

/** The same drawing, starting `x` pixels further to the right. */
const movedRight = (place: Place, x: number): Place => ({ ...place, left: place.left + x * place.scale });

/** A painted piece, turned around its foot (a leaf) or its middle (a bloom). */
function drawPiece({ page, pieces, left, top, scale }: Place, piece: Piece, { x, y, height, turn }: Standing): void {
  const image = pieces[piece];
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

export function drawVine(place: Place, shape: VineShape): void {
  const { stem, leaves, blooms } = growVine(shape);
  place.page.drawSvgPath(stem, {
    x: place.left,
    y: PAGE_HEIGHT - place.top,
    scale: place.scale,
    borderColor: COLORS.muted,
    borderWidth: 1.5,
    borderLineCap: LineCapStyle.Round,
  });
  for (const leaf of leaves) drawPiece(place, `leaf-${leaf.art}` as Piece, leaf);
  for (const { kind, x, y, size } of blooms)
    drawPiece(place, `bloom-${kind}` as Piece, { x, y, height: size, turn: -8 });
}

export function drawFlowers(place: Place, flowers: readonly Laid[]): void {
  flowers.forEach(([kind, x, y, height], index) =>
    drawPiece(place, `bloom-${kind}`, { x, y, height, turn: ((index * 17) % 40) - 20 }),
  );
}

const mixedIntoPaper = (color: RGB, share: number): RGB => ({
  ...color,
  red: 1 - (1 - color.red) * share,
  green: 1 - (1 - color.green) * share,
  blue: 1 - (1 - color.blue) * share,
});

/** How much of the wedding's colour a heart-shaped leaf has: pale behind a title, strong when it is small. */
export const LEAF_INK = { pale: { edge: 0.45, fill: 0.12 }, strong: { edge: 1, fill: 0.22 } };

/** One heart-shaped leaf, in the wedding's own colour. */
export function drawHeartLeaf(
  { page, left, top, scale }: Place,
  { x, y, height, turn }: Standing,
  ink = LEAF_INK.pale,
): void {
  const size = (height * scale) / 100;
  const at = {
    x: left + x * scale,
    y: PAGE_HEIGHT - top - y * scale,
    scale: size,
    rotate: degrees(-turn),
    borderColor: mixedIntoPaper(COLORS.leaf, ink.edge),
    borderLineCap: LineCapStyle.Round,
  };
  page.drawSvgPath(HEART_LEAF.edge, {
    ...at,
    color: mixedIntoPaper(COLORS.leaf, ink.fill),
    borderWidth: 0.9 / size,
  });
  page.drawSvgPath(HEART_LEAF.veins, { ...at, borderWidth: 0.6 / size });
}

export function drawPots(place: Place): void {
  for (const [x, plant] of POTS) {
    drawVine(movedRight(place, x), plant);
    place.page.drawSvgPath(POT.pot, {
      x: place.left + (x - 30) * place.scale,
      y: PAGE_HEIGHT - (place.top + POT_TOP * place.scale),
      scale: place.scale / 2,
      color: paletteColor("tint-peach"),
      borderColor: COLORS.muted,
      borderWidth: 2.6,
    });
  }
}

export function drawEdgeFlowers(place: Place): void {
  for (const [x, plant] of EDGE_FLOWERS) drawVine(movedRight(place, x), plant);
}
