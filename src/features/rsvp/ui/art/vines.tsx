"use client";

import { type Point, smoothLine } from "@/shared/appearance/vine-lines";

import { type Bloom, Blooms, type Leaf, LeavesAlong, Stem } from "./growth";

const VINE = { width: 220, height: 700 };

/** One vine growing up a side of the screen. */
function Vine({
  side,
  points,
  leaves,
  blooms,
  curls = [],
  start,
  lasts,
}: {
  side: "left" | "right";
  points: readonly Point[];
  leaves: readonly Leaf[];
  blooms: readonly Bloom[];
  curls?: ReadonlyArray<readonly [d: string, share: number]>;
  start: number;
  lasts: number;
}) {
  const growth = { ...VINE, start, lasts };
  return (
    <div className={`inv-vine is-${side}`}>
      <svg viewBox="0 0 220 700" aria-hidden="true">
        <Stem d={smoothLine(points).d} start={start} lasts={lasts} />
        {curls.map(([d, share]) => (
          <Stem key={d} d={d} start={start + lasts * share} lasts={0.9} width={1.1} />
        ))}
      </svg>
      <LeavesAlong points={points} leaves={leaves} {...growth} />
      <Blooms blooms={blooms} {...growth} />
    </div>
  );
}

/** Two vines up the sides that nearly meet at the top. */
export const SideVines = ({ start }: { start: number }) => (
  <div className="inv-vines">
    <Vine
      side="left"
      points={[
        [14, 712],
        [40, 640],
        [22, 560],
        [13, 470],
        [24, 380],
        [11, 290],
        [22, 200],
        [15, 120],
        [50, 54],
        [112, 28],
        [178, 38],
      ]}
      leaves={[
        [0.05, 1, 0, 62],
        [0.1, -1, 3, 44],
        [0.15, 1, 1, 56],
        [0.2, -1, 4, 30],
        [0.25, 1, 2, 44],
        [0.32, 1, 3, 38, 8],
        [0.38, -1, 4, 26],
        [0.43, 1, 1, 36],
        [0.5, 1, 4, 34, -8],
        [0.56, -1, 3, 28],
        [0.6, 1, 2, 36],
        [0.67, 1, 0, 40],
        [0.72, -1, 4, 30],
        [0.76, 1, 3, 46],
        [0.82, -1, 1, 42],
        [0.86, 1, 2, 40],
        [0.91, -1, 0, 40],
        [0.95, 1, 4, 34],
        [1, -1, 3, 40, 45],
      ]}
      blooms={[
        [13, 52, 622, 66, 0.12],
        [8, 26, 196, 32, 0.7],
        [5, 104, 34, 30, 0.88],
        [7, 20, 474, 19, 0.33],
      ]}
      curls={[
        ["M23,560C44,545 58,556 52,568C47,576 38,570 43,563", 0.2],
        ["M50,54C70,64 78,82 66,88C57,91 55,80 62,79", 0.8],
      ]}
      start={start}
      lasts={3.2}
    />
    <Vine
      side="right"
      points={[
        [10, 712],
        [52, 655],
        [30, 590],
        [12, 520],
        [22, 430],
        [12, 330],
        [24, 240],
        [12, 160],
        [34, 84],
        [84, 40],
        [140, 30],
      ]}
      leaves={[
        [0.06, 1, 1, 60],
        [0.11, -1, 0, 46],
        [0.16, 1, 2, 50],
        [0.22, 1, 3, 46, 10],
        [0.27, -1, 4, 30],
        [0.33, 1, 4, 36],
        [0.4, 1, 1, 38],
        [0.46, -1, 3, 28],
        [0.52, 1, 2, 32],
        [0.58, 1, 3, 40, -8],
        [0.64, -1, 4, 28],
        [0.69, 1, 0, 42],
        [0.75, 1, 1, 42],
        [0.8, -1, 2, 36],
        [0.85, 1, 4, 36],
        [0.9, -1, 3, 44],
        [0.95, 1, 2, 34],
        [1, -1, 1, 38, 45],
      ]}
      blooms={[
        [14, 46, 640, 58, 0.1],
        [12, 20, 330, 27, 0.52],
        [6, 60, 56, 30, 0.85],
        [10, 26, 246, 20, 0.66],
      ]}
      curls={[["M13,520C34,505 46,518 39,528C33,535 26,527 32,522", 0.28]]}
      start={start + 0.35}
      lasts={3.1}
    />
  </div>
);

/** Short sprigs in the bottom corners, and in the top ones too when `around`. */
export function CornerSprigs({ start, around }: { start: number; around?: boolean }) {
  const pair = (
    <>
      <Vine
        side="left"
        points={[
          [14, 712],
          [34, 668],
          [24, 622],
          [34, 585],
        ]}
        leaves={[
          [0.1, 1, 0, 46],
          [0.3, -1, 3, 34],
          [0.45, 1, 1, 40],
          [0.7, -1, 4, 28],
          [0.8, 1, 2, 32],
          [1, -1, 3, 32, 45],
        ]}
        blooms={[[12, 34, 672, 30, 0.3]]}
        start={start}
        lasts={1.6}
      />
      <Vine
        side="right"
        points={[
          [10, 712],
          [38, 674],
          [26, 634],
          [30, 604],
        ]}
        leaves={[
          [0.12, 1, 2, 44],
          [0.35, 1, 1, 42],
          [0.5, -1, 4, 28],
          [0.75, 1, 3, 34],
          [1, -1, 0, 30, 45],
        ]}
        blooms={[[8, 32, 680, 30, 0.3]]}
        start={start + 0.2}
        lasts={1.6}
      />
    </>
  );
  return (
    <>
      <div className="inv-vines">{pair}</div>
      {around && <div className="inv-vines is-upside-down">{pair}</div>}
    </>
  );
}
