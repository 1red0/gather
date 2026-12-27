/** Where the leaves of the app's plants grow (src/components/Plants.tsx): a leaf per seat, a wreath of yes answers, a stem per cost. */

/** A drawn leaf, 0 to 4; neighbours differ. */
export const leafArt = (index: number): number => [0, 3, 1, 4, 2][index % 5];

/** Height of a stem that waves gently, in pixels from its middle, at a share of its length. */
export const wave = (share: number, waves: number): number => Math.round(Math.sin(share * waves * 2 * Math.PI) * 30) / 10;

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
  return alongStem(Math.max(capacity, taken), SEAT_WAVES).map((leaf, index) => ({ ...leaf, seat: seatAt(index, capacity, taken) }));
}

export const seatAt = (index: number, capacity: number, taken: number): Seat => {
  if (index >= taken) return "free";
  return index >= capacity ? "over" : "taken";
};

export const COST_WAVES = 5;
const COST_LEAVES = 18;

/** The leaves of a cost's stem that is `percent` of its line long; the flower stands at its end. */
export const costLeaves = (percent: number): StemLeaf[] => alongStem(COST_LEAVES, COST_WAVES).filter((leaf) => leaf.at < percent - 2);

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
  return { x: round(WREATH.size / 2 + Math.sin(angle) * radius), y: round(WREATH.size / 2 - Math.cos(angle) * radius), turn: round((percent / 100) * 360) };
}

/** The part of the wreath that has grown: its stem, its leaves, and the hearts among them. */
export function wreath(percent: number): { stem: string; leaves: Array<WreathPlant & { art: number; at: number }>; hearts: WreathPlant[] } {
  const grown = Math.min(100, Math.max(0, percent));
  if (grown === 0) return { stem: "", leaves: [], hearts: [] };
  const steps = Math.max(2, Math.ceil(grown / 2));
  const stem = Array.from({ length: steps + 1 }, (_, index) => onWreath((grown * index) / steps)).map(({ x, y }, index) => `${index ? "L" : "M"}${x},${y}`).join("");
  const leaves = Array.from({ length: Math.max(1, Math.round((grown / 100) * WREATH_LEAVES)) }, (_, index) => {
    const at = Math.min(grown, ((index + 0.4) / WREATH_LEAVES) * 100);
    const point = onWreath(at);
    return { ...point, art: leafArt(index * 2), at, turn: point.turn + (index % 2 ? 142 : 38) };
  });
  return { stem, leaves, hearts: [0, 25, 50, 75].filter((at) => at < grown - 4 || at === 0).map(onWreath) };
}
