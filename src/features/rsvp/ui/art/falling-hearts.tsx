"use client";

import { HEARTS } from "@/shared/appearance/invitation-art";
import { itemAt } from "@/shared/item-at";

import { Piece, vars } from "./growth";

/** Where each heart comes to rest: across, down (shares of the screen), size (of the drawing's width), turn. */
const FALLEN: ReadonlyArray<readonly [x: number, y: number, size: number, turn: number]> = [
  [4, 97, 0.1, -20],
  [13, 98, 0.13, 12],
  [22, 97.5, 0.09, -8],
  [31, 98.5, 0.12, 24],
  [40, 98, 0.08, -14],
  [48, 98.5, 0.11, 6],
  [57, 98, 0.09, 18],
  [66, 98.5, 0.13, -18],
  [76, 97.5, 0.1, 10],
  [86, 98, 0.12, -6],
  [95, 97, 0.1, 22],
  [8, 92.5, 0.09, 16],
  [18, 93.5, 0.07, -24],
  [27, 94, 0.06, 8],
  [72, 94, 0.07, -12],
  [82, 92.5, 0.1, 14],
  [92, 91.5, 0.08, -18],
  [5, 87.5, 0.06, -8],
  [94, 86, 0.05, 12],
  [9, 6, 0.07, -10],
  [22, 11, 0.045, 14],
  [90, 7, 0.06, 12],
  [78, 4, 0.04, -14],
  [95, 19, 0.045, 8],
  [5, 24, 0.05, 18],
  [93, 42, 0.04, -8],
  [6, 55, 0.04, 10],
  [95, 66, 0.055, -16],
  [5, 73, 0.045, 6],
  [50, 4, 0.045, 10],
];

/** Painted hearts that drift down; most gather at the bottom, a few stay in the air as on the save the date. */
export const FallingHearts = ({ start }: { start: number }) => (
  <div className="inv-hearts">
    {FALLEN.map(([x, y, size, turn], index) => (
      <Piece
        key={index}
        art={itemAt(HEARTS, index % HEARTS.length)}
        className="inv-falling"
        style={vars({
          left: `${x}%`,
          top: `${y}%`,
          "--size": `${size}`,
          "--r": `${turn}deg`,
          "--sway": `${index % 2 ? 26 : -26}px`,
          "--d": start + ((index * 7) % FALLEN.length) * 0.085,
          "--t": 1.8 + (index % 4) * 0.25,
        })}
      />
    ))}
  </div>
);
