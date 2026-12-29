/**
 * Where the leaves of the app's plants grow, on the screen (PageVines.tsx, GrowingNumbers.tsx,
 * HeartLeaves.tsx) and in the PDFs (src/shared/pdf/art): a vine, a leaf per seat, a
 * wreath of yes answers, a stem per cost.
 */
import { smoothLine, type Point } from "./vine-lines";
import { itemAt } from "@/shared/item-at";

/** A drawn leaf, 0 to 4; neighbours differ. */
export const leafArt = (index: number): number => itemAt([0, 3, 1, 4, 2], index % 5);

/** A bloom of the invitations by its number (bloom-13.webp is 13), or a heart. */
export type Bloom = "heart" | 4 | 5 | 6 | 7 | 8 | 9 | 10 | 12 | 13 | 14;

export interface VineShape {
  points: readonly Point[];
  /** How many leaves. */
  count: number;
  /** The smallest and largest leaf. */
  from?: number;
  to?: number;
  /** The part of the line that has leaves. */
  share?: readonly [from: number, to: number];
  blooms: ReadonlyArray<readonly [share: number, size: number, kind?: Bloom]>;
}

/** A piece of vine: leaves in turn on each side of a line, each by its foot, and blooms by their middle. */
export function growVine({ points, count, from = 24, to = 40, share = [0, 1], blooms }: VineShape) {
  const line = smoothLine(points);
  return {
    stem: line.d,
    leaves: Array.from({ length: count }, (_, index) => {
      const { x, y, angle } = line.at(share[0] + ((index + 0.5) / count) * (share[1] - share[0]));
      const side = index % 2 ? 1 : -1;
      return {
        art: leafArt(index * 2),
        x,
        y,
        height: from + ((index * 7) % 10) * ((to - from) / 9),
        turn: angle + side * (48 + ((index * 5) % 16)),
      };
    }),
    blooms: blooms.map(([at, size, kind = "heart"]) => ({ at, x: line.at(at).x, y: line.at(at).y, size, kind })),
  };
}

/** Something just planted: a pot and its stem, in a box of 120 by 110. */
export const POT = { pot: "M36,74H84L78,106H42ZM32,66H88V76H32Z", stem: "M60,66C58,52 62,44 60,34" };

/** The heart-shaped leaf, 100 high: its foot at 0,0 and its tip above it. Drawn by hand as two lines. */
export const HEART_LEAF = {
  edge: "M0,-15C-3,8 -46,14 -51,-24C-55,-58 -19,-72 1,-101C16,-73 55,-57 51,-25C47,12 6,9 0,-15Z",
  veins:
    "M0,-15C2,-42 -1,-70 1,-97M0,-17C-9,-3 -24,1 -38,-5M-14,-5C-19,-9 -28,-11 -37,-10M1,-17C10,-4 23,0 37,-6M14,-6C20,-10 28,-12 38,-11M0,-28C-15,-25 -32,-28 -46,-37M-17,-26C-24,-20 -34,-18 -45,-20M1,-30C16,-26 32,-30 46,-38M17,-27C25,-21 35,-19 46,-22M1,-45C-10,-46 -24,-52 -35,-61M-13,-47C-20,-44 -30,-44 -40,-48M1,-47C12,-48 24,-53 34,-62M14,-49C22,-46 30,-46 40,-50M1,-63C-6,-65 -13,-70 -19,-77M1,-65C7,-67 14,-72 19,-78M1,-78C-3,-80 -7,-83 -9,-87M1,-79C5,-81 8,-84 10,-88M0,-15L0,2",
};

/** Height of a stem that waves gently, in pixels from its middle, at a share of its length. */
export const wave = (share: number, waves: number): number =>
  Math.round(Math.sin(share * waves * 2 * Math.PI) * 30) / 10;

export interface StemLeaf {
  art: number;
  /** Share of the stem's length, in percent. */
  at: number;
  /** Pixels from the stem's middle line. */
  y: number;
  turn: number;
}

const alongStem = (count: number, waves: number): StemLeaf[] =>
  Array.from({ length: count }, (_, index) => {
    const at = (index + 0.5) / count;
    // Leaves above the stem lean forward; the ones below hang the same way.
    return { art: leafArt(index), at: Math.round(at * 1000) / 10, y: wave(at, waves), turn: index % 2 ? 118 : 40 };
  });

export const SEAT_WAVES = 3;
export type Seat = "taken" | "free" | "over";

/** One leaf per seat of a table: painted when taken, an outline when free, and more leaves for people over its capacity. */
export function seatLeaves(capacity: number, taken: number): Array<StemLeaf & { seat: Seat }> {
  return alongStem(Math.max(capacity, taken), SEAT_WAVES).map((leaf, index) => ({
    ...leaf,
    seat: seatAt(index, capacity, taken),
  }));
}

export const seatAt = (index: number, capacity: number, taken: number): Seat => {
  if (index >= taken) return "free";
  return index >= capacity ? "over" : "taken";
};

export const COST_WAVES = 5;
const COST_LEAVES = 18;

/** The leaves of a cost's stem that is `percent` of its line long; the flower stands at its end. */
export const costLeaves = (percent: number): StemLeaf[] =>
  alongStem(COST_LEAVES, COST_WAVES).filter((leaf) => leaf.at < percent - 2);

export const WREATH = { size: 184, radius: 66 };
const WREATH_LEAVES = 30;

export interface WreathPlant {
  x: number;
  y: number;
  turn: number;
}

/** A point of the wreath: 0 is its top, 100 is all the way round. */
export function onWreath(percent: number): WreathPlant {
  const angle = (percent / 100) * 2 * Math.PI;
  const radius = WREATH.radius + Math.sin(angle * 5) * 2;
  const round = (value: number) => Math.round(value * 10) / 10;
  return {
    x: round(WREATH.size / 2 + Math.sin(angle) * radius),
    y: round(WREATH.size / 2 - Math.cos(angle) * radius),
    turn: round((percent / 100) * 360),
  };
}

/** The part of the wreath that has grown: its stem, its leaves, and the hearts among them. */
export function wreath(percent: number): {
  stem: string;
  leaves: Array<WreathPlant & { art: number; at: number }>;
  hearts: WreathPlant[];
} {
  const grown = Math.min(100, Math.max(0, percent));
  if (grown === 0) return { stem: "", leaves: [], hearts: [] };
  const steps = Math.max(2, Math.ceil(grown / 2));
  const stem = Array.from({ length: steps + 1 }, (_, index) => onWreath((grown * index) / steps))
    .map(({ x, y }, index) => `${index ? "L" : "M"}${x},${y}`)
    .join("");
  const leaves = Array.from({ length: Math.max(1, Math.round((grown / 100) * WREATH_LEAVES)) }, (_, index) => {
    const at = Math.min(grown, ((index + 0.4) / WREATH_LEAVES) * 100);
    const point = onWreath(at);
    return { ...point, art: leafArt(index * 2), at, turn: point.turn + (index % 2 ? 142 : 38) };
  });
  return { stem, leaves, hearts: [0, 25, 50, 75].filter((at) => at < grown - 4 || at === 0).map(onWreath) };
}
