"use client";

/** What grows along the top edge of the form's card. */
import { type Point, smoothLine } from "@/shared/appearance/vine-lines";
import { itemAt } from "@/shared/item-at";

import { type Bloom, type Leaf, LeavesAlong, Stem } from "./growth";

export const EDGE = { width: 420, height: 120 };

/** Where the card's top edge runs across the motif. */
const EDGE_Y = 100;

const EDGE_LINE: readonly Point[] = [
  [-6, 112],
  [26, 92],
  [78, 102],
  [134, 91],
  [190, 102],
  [246, 92],
  [302, 102],
  [358, 91],
  [426, 110],
];

const EDGE_LEFT = EDGE_LINE.slice(0, 5);

/** Leaves along the edge, the longer ones pointing up. */
const edgeLeaves = (count: number): Leaf[] =>
  Array.from({ length: count }, (_, index) => {
    const up = index % 3 !== 2;
    return [
      (index + 0.5) / count,
      up ? -1 : 1,
      itemAt([0, 3, 1, 4, 2], (index * 2) % 5),
      up ? itemAt([38, 31, 35, 28], index % 4) : 20,
      up ? 12 : 0,
    ];
  });

const onEdge = (
  from: number,
  seed: number,
  hearts: ReadonlyArray<readonly [heart: number, x: number, up: number, width: number]>,
): Bloom[] =>
  hearts.map(([heart, x, up, width], index) => [
    heart,
    x,
    EDGE_Y - up,
    width,
    from + ((index * seed) % hearts.length) / hearts.length,
  ]);

/** A leafy stem along the whole edge, or only its left part. */
export function EdgeVine({ short }: { short?: boolean }) {
  const points = short ? EDGE_LEFT : EDGE_LINE;
  const growth = { ...EDGE, start: 0.5, lasts: short ? 1.2 : 2 };
  return (
    <>
      <svg viewBox="0 0 420 120" aria-hidden="true">
        <Stem d={smoothLine(points).d} start={growth.start} lasts={growth.lasts} width={1.7} />
      </svg>
      <LeavesAlong points={points} leaves={edgeLeaves(short ? 9 : 19)} {...growth} />
    </>
  );
}

export const EDGE_HEARTS = onEdge(0, 3, [
  [0, 34, 10, 30],
  [1, 62, 6, 20],
  [2, 92, 12, 34],
  [3, 118, 4, 15],
  [0, 146, 8, 24],
  [4, 330, 5, 17],
  [1, 352, 11, 30],
  [0, 384, 8, 26],
  [2, 404, 28, 15],
  [1, 48, 34, 14],
]);

export const EDGE_FLOWERS = onEdge(0.1, 4, [
  [13, 40, 14, 58],
  [7, 78, 8, 24],
  [12, 104, 16, 34],
  [11, 130, 6, 19],
  [5, 150, 12, 28],
]);

export const EDGE_FLOWERS_RIGHT = onEdge(0.2, 3, [
  [8, 276, 8, 26],
  [11, 300, 6, 18],
  [6, 324, 12, 34],
  [14, 368, 16, 58],
  [10, 402, 6, 24],
]);
