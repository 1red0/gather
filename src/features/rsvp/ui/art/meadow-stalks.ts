"use client";

/** The flowers of the meadow. */
import type { Point } from "@/shared/appearance/vine-lines";

import type { Leaf } from "./growth";

/** Foot, height, lean, flower, its width, and the leaves. */
export const STALKS: ReadonlyArray<
  readonly [x: number, tall: number, lean: number, bloom: number, wide: number, leaves: readonly Leaf[]]
> = [
  [
    26,
    150,
    14,
    12,
    52,
    [
      [0.35, 1, 3, 48],
      [0.6, -1, 4, 36],
    ],
  ],
  [
    78,
    222,
    -16,
    13,
    88,
    [
      [0.2, -1, 1, 58],
      [0.45, 1, 0, 52],
      [0.68, -1, 4, 38],
    ],
  ],
  [132, 118, 12, 7, 38, [[0.3, 1, 2, 42]]],
  [
    176,
    172,
    -8,
    6,
    60,
    [
      [0.28, -1, 4, 44],
      [0.55, 1, 3, 46],
    ],
  ],
  [
    232,
    104,
    10,
    10,
    40,
    [
      [0.35, -1, 2, 40],
      [0.5, 1, 4, 34],
    ],
  ],
  [
    284,
    142,
    -12,
    5,
    52,
    [
      [0.3, 1, 1, 48],
      [0.55, -1, 3, 38],
    ],
  ],
  [340, 98, 8, 8, 50, [[0.4, -1, 0, 40]]],
  [
    384,
    186,
    12,
    14,
    84,
    [
      [0.22, 1, 3, 54],
      [0.42, -1, 2, 46],
      [0.62, 1, 4, 38],
    ],
  ],
  [438, 128, -10, 12, 46, [[0.35, 1, 1, 44]]],
  [
    486,
    236,
    10,
    13,
    78,
    [
      [0.2, 1, 0, 58],
      [0.42, -1, 3, 50],
      [0.64, 1, 2, 40],
    ],
  ],
  [528, 112, -8, 7, 40, [[0.4, -1, 4, 38]]],
];

export const stalk = (x: number, tall: number, lean: number): Point[] => [
  [x, 306],
  [x - lean * 0.5, 306 - tall * 0.4],
  [x + lean * 0.2, 306 - tall * 0.75],
  [x + lean, 304 - tall],
];
