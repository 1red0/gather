"use client";

import { useId, type CSSProperties, type ReactNode } from "react";

import { hasCats, smoothLine, type Point } from "@/lib/client/invitation";
import type { InvitationDesign } from "@/lib/domain/enums";
import "./invitation.css";

import bloom0 from "./invitation-art/bloom-0.webp";
import bloom1 from "./invitation-art/bloom-1.webp";
import bloom2 from "./invitation-art/bloom-2.webp";
import bloom3 from "./invitation-art/bloom-3.webp";
import bloom4 from "./invitation-art/bloom-4.webp";
import bloom5 from "./invitation-art/bloom-5.webp";
import bloom6 from "./invitation-art/bloom-6.webp";
import bloom7 from "./invitation-art/bloom-7.webp";
import bloom8 from "./invitation-art/bloom-8.webp";
import bloom9 from "./invitation-art/bloom-9.webp";
import bloom10 from "./invitation-art/bloom-10.webp";
import bloom11 from "./invitation-art/bloom-11.webp";
import bloom12 from "./invitation-art/bloom-12.webp";
import bloom13 from "./invitation-art/bloom-13.webp";
import bloom14 from "./invitation-art/bloom-14.webp";
import bloom15 from "./invitation-art/bloom-15.webp";
import catsInk from "./invitation-art/cats-ink.webp";
import catsColour from "./invitation-art/cats.webp";
import hatInk from "./invitation-art/hat-ink.webp";
import hatColour from "./invitation-art/hat.webp";
import heart from "./invitation-art/heart.webp";
import heartLine from "./invitation-art/heart-line.webp";
import leaf0 from "./invitation-art/leaf-0.webp";
import leaf1 from "./invitation-art/leaf-1.webp";
import leaf2 from "./invitation-art/leaf-2.webp";
import leaf3 from "./invitation-art/leaf-3.webp";
import leaf4 from "./invitation-art/leaf-4.webp";
import tailInk from "./invitation-art/tail-ink.webp";
import tailColour from "./invitation-art/tail.webp";

/*
 * The drawings of the invitations: watercolour pieces cut from the couple's own
 * save the date (cats, flowers, hearts), and leaves drawn to go with them.
 * Every piece moves by CSS (src/app/invitation.css); --d says when it starts.
 */

const BLOOMS = [
  bloom0,
  bloom1,
  bloom2,
  bloom3,
  bloom4,
  bloom5,
  bloom6,
  bloom7,
  bloom8,
  bloom9,
  bloom10,
  bloom11,
  bloom12,
  bloom13,
  bloom14,
  bloom15,
];
const LEAVES = [leaf0, leaf1, leaf2, leaf3, leaf4];
/** The red hearts, small ones among the flowers included. */
export const HEARTS = [heart, bloom11, bloom3, bloom4, bloom9];

export const ALL_ART = [...BLOOMS, ...LEAVES, heartLine, catsInk, catsColour, hatInk, hatColour, tailInk, tailColour];

/** Inline style with CSS custom properties; numbers under "--d" and the like are seconds. */
export const vars = (values: Record<string, string | number>): CSSProperties =>
  Object.fromEntries(
    Object.entries(values).map(([name, value]) => [
      name,
      name.startsWith("--") && typeof value === "number" ? `${Math.round(value * 100) / 100}s` : value,
    ]),
  ) as CSSProperties;

/** The pieces are already small and must all be there when the drawing starts, so no lazy loading. */
export const Piece = ({
  art,
  className,
  style,
}: {
  art: { src: string };
  className?: string;
  style?: CSSProperties;
}) => (
  // eslint-disable-next-line @next/next/no-img-element
  <img src={art.src} alt="" className={className} style={style} draggable={false} />
);

const percent = (value: number, of: number) => `${Math.round((value / of) * 10000) / 100}%`;

type Leaf = readonly [share: number, side: 1 | -1, leaf: number, height: number, turn?: number];
/** A flower or heart by its middle: which, x, y, width, and at which share of the growth it opens. */
type Bloom = readonly [bloom: number, x: number, y: number, width: number, share: number];

interface Growth {
  width: number;
  height: number;
  /** When it starts growing and how long it takes. */
  start: number;
  lasts: number;
}

/** A pen line that draws itself. */
const Stem = ({ d, start, lasts, width = 1.7 }: { d: string; start: number; lasts: number; width?: number }) => (
  <path className="inv-stem" pathLength={1} d={d} strokeWidth={width} style={vars({ "--t": lasts, "--d": start })} />
);

/** Leaves that unfold along a line as it grows. */
function LeavesAlong({
  points,
  leaves,
  width,
  height,
  start,
  lasts,
}: Growth & { points: readonly Point[]; leaves: readonly Leaf[] }) {
  const line = smoothLine(points);
  return leaves.map(([share, side, leaf, tall, turn = 0], index) => {
    const { x, y, angle } = line.at(share);
    const art = LEAVES[leaf];
    return (
      <Piece
        key={index}
        art={art}
        className="inv-leaf"
        style={vars({
          left: percent(x, width),
          top: percent(y, height),
          width: percent((tall * art.width) / art.height, width),
          "--r": `${Math.round(angle + side * 52 + turn)}deg`,
          "--in": `${-side * 45}deg`,
          "--d": start + lasts * (0.08 + share * 0.85),
        })}
      />
    );
  });
}

const Blooms = ({
  blooms,
  width,
  height,
  start,
  lasts,
  hearts,
}: Growth & { blooms: readonly Bloom[]; hearts?: boolean }) =>
  blooms.map(([bloom, x, y, wide, share], index) => (
    <Piece
      key={index}
      art={hearts ? HEARTS[bloom] : BLOOMS[bloom]}
      className="inv-bloom"
      style={vars({
        left: percent(x, width),
        top: percent(y, height),
        width: percent(wide, width),
        "--d": start + lasts * share + 0.25,
      })}
    />
  ));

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

const DRAWING = { width: 1680, height: 1550 };
/** The heart of the save the date, from the dip down each side. */
const HEART_LEFT: readonly Point[] = [
  [845, 290],
  [780, 180],
  [700, 110],
  [600, 55],
  [470, 32],
  [340, 45],
  [210, 110],
  [110, 220],
  [50, 360],
  [32, 490],
  [40, 600],
  [62, 660],
  [90, 720],
  [130, 815],
  [190, 900],
  [300, 1010],
  [420, 1110],
  [480, 1160],
];
const HEART_RIGHT: readonly Point[] = [
  [846, 290],
  [900, 190],
  [1000, 115],
  [1120, 60],
  [1240, 43],
  [1360, 58],
  [1480, 125],
  [1570, 230],
  [1620, 350],
  [1643, 500],
  [1632, 570],
  [1605, 650],
  [1575, 740],
  [1520, 820],
  [1440, 940],
  [1340, 1060],
  [1190, 1150],
];
/** From there to the tip, where the cats sit in the original. */
const TIP_LEFT: readonly Point[] = [
  [62, 660],
  [90, 720],
  [130, 815],
  [190, 900],
  [300, 1010],
  [420, 1120],
  [560, 1235],
  [710, 1340],
  [842, 1450],
];
const TIP_RIGHT: readonly Point[] = [
  [1605, 650],
  [1575, 740],
  [1520, 820],
  [1440, 940],
  [1340, 1050],
  [1210, 1160],
  [1070, 1265],
  [950, 1355],
  [842, 1450],
];

/** The flowers and hearts along the lower half, where they were painted. */
const GARLAND: readonly Bloom[] = [
  [0, 1614, 558, 77, 0],
  [1, 58, 613, 40, 0.11],
  [2, 1558, 715, 190, 0.31],
  [3, 152, 670, 55, 0.22],
  [4, 63, 675, 50, 0.23],
  [5, 118, 756, 98, 0.4],
  [6, 228, 808, 116, 0.5],
  [7, 1396, 832, 78, 0.55],
  [8, 1488, 868, 129, 0.62],
  [9, 1569, 824, 48, 0.53],
  [10, 324, 850, 85, 0.58],
  [11, 125, 857, 82, 0.6],
  [12, 226, 928, 119, 0.74],
  [13, 1340, 1025, 279, 0.93],
  [14, 370, 1056, 233, 1],
];
/** What fills the rest of the way when there are no cats. */
const GARLAND_TIP: readonly Bloom[] = [
  [15, 477, 1059, 32, 1],
  [12, 560, 1165, 112, 1.05],
  [5, 570, 1290, 92, 1.1],
  [8, 690, 1275, 126, 1.18],
  [10, 700, 1400, 84, 1.25],
  [7, 1180, 1070, 74, 1.02],
  [14, 1135, 1230, 218, 1.12],
  [6, 975, 1290, 112, 1.22],
  [11, 975, 1410, 60, 1.3],
  [13, 842, 1420, 225, 1.4],
];
const HEART_LEAVES_LEFT: readonly Leaf[] = [
  [0.07, -1, 4, 120],
  [0.12, 1, 1, 130],
  [0.18, -1, 2, 140],
  [0.23, 1, 3, 130],
  [0.29, -1, 0, 150],
  [0.34, 1, 4, 120],
  [0.4, -1, 1, 150],
  [0.45, 1, 2, 125],
  [0.51, -1, 3, 150],
  [0.56, 1, 0, 115],
  [0.61, -1, 4, 120],
];
const HEART_LEAVES_RIGHT: readonly Leaf[] = [
  [0.06, 1, 3, 125],
  [0.12, -1, 2, 125],
  [0.17, 1, 0, 145],
  [0.23, -1, 4, 115],
  [0.28, 1, 1, 150],
  [0.34, -1, 3, 125],
  [0.39, 1, 2, 145],
  [0.45, -1, 1, 120],
  [0.5, 1, 4, 130],
  [0.55, -1, 0, 110],
];

/** The ink heart with its flowers. With cats at its foot, or closed by more flowers; with leaves when it is a vine. */
export function HeartDrawing({
  start,
  cats,
  leafy,
  live = start + 3.2,
  children,
}: {
  start: number;
  cats?: boolean;
  leafy?: boolean;
  live?: number;
  children?: ReactNode;
}) {
  const mask = useId();
  const growth = { ...DRAWING, start: start + 0.2, lasts: 2 };
  return (
    <div className="inv-drawing">
      <svg viewBox="0 0 1680 1550" aria-hidden="true">
        <mask id={mask} maskUnits="userSpaceOnUse" x="0" y="0" width="1680" height="1550">
          <g className="inv-pen" style={vars({ "--d": start })}>
            <path pathLength={1} d={smoothLine(HEART_LEFT).d} />
            <path pathLength={1} d={smoothLine(HEART_RIGHT).d} />
          </g>
        </mask>
        <image href={heartLine.src} width="1680" height="1550" mask={`url(#${mask})`} />
        {!cats && (
          <>
            <Stem d={smoothLine(TIP_LEFT).d} start={start + 1.1} lasts={1.2} width={5} />
            <Stem d={smoothLine(TIP_RIGHT).d} start={start + 1.1} lasts={1.2} width={4} />
          </>
        )}
      </svg>
      {leafy && (
        <>
          <LeavesAlong points={HEART_LEFT} leaves={HEART_LEAVES_LEFT} {...growth} />
          <LeavesAlong points={HEART_RIGHT} leaves={HEART_LEAVES_RIGHT} {...growth} />
        </>
      )}
      <Blooms blooms={cats ? GARLAND : [...GARLAND, ...GARLAND_TIP]} {...DRAWING} start={start + 0.7} lasts={1} />
      {cats && <Cats drawn={start + 1.5} live={live} />}
      {children}
    </div>
  );
}

const Lid = ({
  x,
  y,
  width,
  height,
  yellow,
  start,
}: {
  x: number;
  y: number;
  width: number;
  height: number;
  yellow?: boolean;
  start: number;
}) => (
  <g className={`inv-lid${yellow ? " is-yellow" : ""}`} style={vars({ "--d": start })}>
    <ellipse cx={x} cy={y} rx={width} ry={height} />
    <path d={`M${x - width + 2},${y} q${width - 2},${height * 0.6} ${2 * width - 4},0`} />
  </g>
);

/** Bride and groom: sketched, then painted when `drawn` says so (already there without it). They blink, a tail sways, and the groom tips his hat from `live` on. */
export function Cats({ drawn, live }: { drawn?: number; live?: number }) {
  const layer = (className: string, ink: { src: string }, colour: { src: string }) => (
    <div className={className} style={live === undefined ? undefined : vars({ "--hat": live, "--sway": live + 0.8 })}>
      {drawn !== undefined && <Piece art={ink} className="inv-sketch" style={vars({ "--d": drawn })} />}
      <Piece
        art={colour}
        className={drawn === undefined ? undefined : "inv-paint"}
        style={drawn === undefined ? undefined : vars({ "--d": drawn + 0.75 })}
      />
    </div>
  );
  return (
    <div className={`inv-cats${live === undefined ? "" : " is-live"}`}>
      {layer("inv-tail", tailInk, tailColour)}
      {layer("inv-bodies", catsInk, catsColour)}
      {layer("inv-hat", hatInk, hatColour)}
      {live !== undefined && (
        <svg viewBox="0 0 1680 1550" aria-hidden="true">
          <Lid x={634} y={940} width={15} height={16} start={live + 0.2} />
          <Lid x={768} y={938} width={15} height={16} start={live + 0.2} />
          <Lid x={937} y={953} width={15} height={18} yellow start={live + 1.3} />
          <Lid x={1077} y={971} width={17} height={19} yellow start={live + 1.3} />
        </svg>
      )}
    </div>
  );
}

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
    const leaf = [0, 3, 1, 4, 2][(index * 2 + first) % 5];
    return [
      0.05 + (index / (count - 1)) * 0.93,
      (index + first) % 2 ? 1 : -1,
      leaf,
      [104, 86, 96, 74, 90][(index * 3 + first) % 5],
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

const MEADOW = { width: 540, height: 300 };
/** Foot, height, lean, flower, its width, and the leaves. */
const STALKS: ReadonlyArray<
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
const GRASS = [12, 48, 60, 104, 118, 150, 204, 216, 258, 310, 322, 362, 410, 424, 462, 508];

/** Flowers that grow from the bottom of the screen, as wide as it is. */
export const Meadow = ({ start }: { start: number }) => (
  <div className="inv-meadow">
    {[-3, -2, -1, 0, 1, 2, 3].map((tile) => (
      <div key={tile} style={{ left: `${tile * 99}%` }}>
        <svg viewBox="0 0 540 300" aria-hidden="true">
          {GRASS.map((x, index) => (
            <Stem
              key={x}
              d={`M${x},304Q${x + (index % 2 ? 5 : -4)},${276 - (index % 3) * 9} ${x + (index % 2 ? 15 : -13)},${258 - (index % 4) * 9}`}
              start={start + (index % 5) * 0.12}
              lasts={0.7}
              width={1.3}
            />
          ))}
          {STALKS.map(([x, tall, lean], index) => (
            <Stem
              key={x}
              d={smoothLine(stalk(x, tall, lean)).d}
              start={start + 0.2 + (index % 4) * 0.22}
              lasts={1.5}
              width={1.8}
            />
          ))}
        </svg>
        {STALKS.map(([x, tall, lean, bloom, wide, leaves], index) => {
          const growth = { ...MEADOW, start: start + 0.2 + (index % 4) * 0.22, lasts: 1.5 };
          return (
            <div key={x}>
              <LeavesAlong points={stalk(x, tall, lean)} leaves={leaves} {...growth} />
              <Blooms blooms={[[bloom, x + lean, 304 - tall, wide, 0.85]]} {...growth} />
            </div>
          );
        })}
      </div>
    ))}
  </div>
);
const stalk = (x: number, tall: number, lean: number): Point[] => [
  [x, 306],
  [x - lean * 0.5, 306 - tall * 0.4],
  [x + lean * 0.2, 306 - tall * 0.75],
  [x + lean, 304 - tall],
];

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
        art={HEARTS[index % HEARTS.length]}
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

const EDGE = { width: 420, height: 120 };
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
      [0, 3, 1, 4, 2][(index * 2) % 5],
      up ? [38, 31, 35, 28][index % 4] : 20,
      up ? 12 : 0,
    ];
  });
const onEdge = (
  from: number,
  seed: number,
  hearts: readonly (readonly [heart: number, x: number, up: number, width: number])[],
): Bloom[] =>
  hearts.map(([heart, x, up, width], index) => [
    heart,
    x,
    EDGE_Y - up,
    width,
    from + ((index * seed) % hearts.length) / hearts.length,
  ]);

/** A leafy stem along the whole edge, or only its left part. */
function EdgeVine({ short }: { short?: boolean }) {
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

const EDGE_HEARTS = onEdge(0, 3, [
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
const EDGE_FLOWERS = onEdge(0.1, 4, [
  [13, 40, 14, 58],
  [7, 78, 8, 24],
  [12, 104, 16, 34],
  [11, 130, 6, 19],
  [5, 150, 12, 28],
]);
const EDGE_FLOWERS_RIGHT = onEdge(0.2, 3, [
  [8, 276, 8, 26],
  [11, 300, 6, 18],
  [6, 324, 12, 34],
  [14, 368, 16, 58],
  [10, 402, 6, 24],
]);
/** What grows behind the card. */
const EDGE_STALKS = STALKS.filter((_, index) => index !== 4 && index !== 8);

/** The invitation carried on to the form: something of its drawing on the card's top edge. The cats sit there themselves. */
export function FormMotif({ design }: { design: InvitationDesign }) {
  const growth = { ...EDGE, start: 0.5, lasts: 1.2 };
  const flowers = (blooms: readonly Bloom[]) => <Blooms blooms={blooms} {...growth} />;
  const hearts = (blooms: readonly Bloom[]) => <Blooms hearts blooms={blooms} {...growth} />;
  const LEFT_HEARTS = EDGE_HEARTS.filter(([, x]) => x < 140);
  const drawing: Record<InvitationDesign, ReactNode> = {
    "cats-heart": flowers(EDGE_FLOWERS),
    "cats-vine": (
      <>
        <EdgeVine short />
        {flowers([[12, 60, 88, 30, 0.6]])}
      </>
    ),
    "cats-paws": hearts(LEFT_HEARTS),
    "cats-postcard": (
      <>
        {flowers([
          [12, 50, 88, 36, 0.2],
          [10, 82, 94, 22, 0.4],
        ])}
        {hearts([[0, 112, 92, 24, 0.7]])}
      </>
    ),
    wreath: (
      <>
        <EdgeVine />
        {hearts([
          [0, 210, 92, 34, 1.5],
          [1, 108, 93, 20, 0.8],
          [2, 312, 95, 20, 1.6],
          [4, 30, 88, 16, 0.4],
          [1, 394, 92, 17, 1.9],
        ])}
      </>
    ),
    "flower-postcard": (
      <>
        <EdgeVine short />
        {hearts([
          [0, 194, 95, 28, 1],
          [1, 66, 92, 18, 0.5],
          [2, 222, 97, 17, 1.2],
        ])}
      </>
    ),
    vines: (
      <>
        <EdgeVine />
        {flowers([
          [13, 34, 90, 50, 0.3],
          [12, 214, 90, 28, 1.2],
          [14, 392, 90, 46, 1.8],
          [7, 130, 88, 18, 0.8],
        ])}
      </>
    ),
    "flower-heart": (
      <>
        {flowers([...EDGE_FLOWERS, ...EDGE_FLOWERS_RIGHT])}
        {hearts([
          [0, 212, 92, 28, 1.3],
          [1, 184, 96, 16, 1.4],
          [4, 242, 95, 15, 1.5],
        ])}
      </>
    ),
    hearts: hearts(EDGE_HEARTS),
    envelope: <>{hearts([[0, 210, 92, 48, 0.6]])}</>,
    meadow: (
      <>
        <svg viewBox="0 0 420 120" aria-hidden="true">
          {EDGE_STALKS.map(([x, tall, lean]) => (
            <Stem
              key={x}
              d={smoothLine(edgeStalk(x, tall, lean)).d}
              start={0.5 + (x % 4) * 0.15}
              lasts={1.1}
              width={1.5}
            />
          ))}
        </svg>
        {EDGE_STALKS.map(([x, tall, lean, bloom, wide, leaves]) => {
          const points = edgeStalk(x, tall, lean);
          const top = points[points.length - 1];
          const each = { ...growth, start: 0.5 + (x % 4) * 0.15, lasts: 1.1 };
          return (
            <div key={x}>
              <LeavesAlong
                points={points}
                leaves={leaves.map(([share, side, leaf, height]) => [share * 0.9 + 0.1, side, leaf, height * 0.5])}
                {...each}
              />
              <Blooms blooms={[[bloom, top[0], top[1], wide * 0.55, 0.85]]} {...each} />
            </div>
          );
        })}
      </>
    ),
  };
  return (
    <div className={`inv-motif${design === "meadow" ? " is-behind" : ""}`} aria-hidden="true">
      {drawing[design]}
      {hasCats(design) && (
        <div className="inv-sitting">
          <Cats live={1.6} />
        </div>
      )}
    </div>
  );
}
const edgeStalk = (x: number, tall: number, lean: number): Point[] =>
  stalk((x / 540) * 400 + 6, tall * 0.42, lean * 0.6).map(([left, y]) => [left, y - 306 + 118]);
