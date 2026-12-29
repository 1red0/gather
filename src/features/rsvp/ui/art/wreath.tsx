"use client";

import type { ReactNode } from "react";

import { type Point, smoothLine } from "@/shared/appearance/vine-lines";
import { itemAt } from "@/shared/item-at";

import { Blooms, type Leaf, LeavesAlong, Stem } from "./growth";

/** Half a circle from the bottom (500, 905) to the top, a little uneven as if by hand. */
const arc = (direction: 1 | -1, wobble: readonly number[]): Point[] =>
  wobble.map((off, index) => {
    const angle = ((index / (wobble.length - 1)) * 170 - 4) * (Math.PI / 180);
    return [
      Math.round(500 + direction * Math.sin(angle) * (405 + off)),
      Math.round(500 + Math.cos(angle) * (405 + off)),
    ];
  });

const WREATH_LEFT = arc(-1, [0, 10, -6, 8, -8, 6, -4, 8, 0]);

const WREATH_RIGHT = arc(1, [6, -8, 8, -4, 10, -8, 4, -6, 6]);

const around = (first: 0 | 1, count: number): Leaf[] =>
  Array.from({ length: count }, (_, index) => {
    const leaf = itemAt([0, 3, 1, 4, 2], (index * 2 + first) % 5);
    return [
      0.05 + (index / (count - 1)) * 0.93,
      (index + first) % 2 ? 1 : -1,
      leaf,
      itemAt([104, 86, 96, 74, 90], (index * 3 + first) % 5),
    ];
  });

const WREATH = { width: 1000, height: 1000 };

/** Leaves in a circle, with red hearts among them. */
export const Wreath = ({ start, children }: { start: number; children?: ReactNode }) => (
  <div className="inv-wreath">
    <svg viewBox="0 0 1000 1000" aria-hidden="true">
      <Stem d={smoothLine(WREATH_LEFT).d} start={start} lasts={2.2} width={4} />
      <Stem d={smoothLine(WREATH_RIGHT).d} start={start + 0.2} lasts={2.2} width={4} />
    </svg>
    <LeavesAlong points={WREATH_LEFT} leaves={around(0, 17)} {...WREATH} start={start} lasts={2.2} />
    <LeavesAlong points={WREATH_RIGHT} leaves={around(1, 16)} {...WREATH} start={start + 0.2} lasts={2.2} />
    <Blooms
      hearts
      blooms={[
        [0, 500, 905, 92, 0.05],
        [1, 418, 925, 52, 0.12],
        [2, 590, 912, 50, 0.14],
        [1, 176, 745, 56, 0.35],
        [2, 832, 730, 58, 0.36],
        [0, 96, 470, 62, 0.62],
        [4, 905, 520, 48, 0.6],
        [1, 214, 212, 56, 0.85],
        [0, 800, 224, 66, 0.86],
        [2, 470, 98, 48, 1.05],
      ]}
      {...WREATH}
      start={start}
      lasts={2.2}
    />
    {children}
  </div>
);
