import type { PlanFeature, Point, Room } from "../room/types";
import { distance, stepsBetween } from "./standing";

/** The ways tables can be laid out. */
export const PATTERNS = ["around", "rows", "staggered"] as const;
export type Pattern = (typeof PATTERNS)[number];

/** What a pattern is drawn for: tables of one size, in this room. */
export interface Drawn {
  room: Room;
  heart: Point;
  features: PlanFeature[];
  /** Half of what the biggest of them takes, turned as it is. */
  half: Point;
  /** Whether they are round, and can stand closer in every second row. */
  isRound: boolean;
  aisle: number;
}

/** One side of the room: its length, half a table, and from one table to the next. */
interface Side {
  length: number;
  half: number;
  pitch: number;
}

/** Evenly from one wall to the other; a single one in the middle. */
function fromWallToWall({ length, half, pitch }: Side): number[] {
  const space = length - half * 2;
  if (space < 0) return [];
  const count = Math.floor(space / pitch + 1e-9) + 1;
  return count === 1 ? [length / 2] : stepsBetween(half, length - half, space / (count - 1));
}

/** Even steps both ways from a point, with one on it or none (`shift` 0 or a half). */
function outFrom(middle: number, { length, half, pitch }: Side, shift: number): number[] {
  const before = Math.floor((middle + shift * pitch - half) / pitch + 1e-9);
  return stepsBetween(middle + (shift - before) * pitch, length - half, pitch).filter((at) => at >= half - 1e-9);
}

const waysAlong = (middle: number, side: Side): number[][] => [
  outFrom(middle, side, 0),
  outFrom(middle, side, 0.5),
  fromWallToWall(side),
];

/** A table wherever a row crosses a column. */
const crossings = (xs: number[], ys: number[]): Point[] => ys.flatMap((y) => xs.map((x) => ({ x, y })));

/** Straight rows and columns, laid nine ways: whichever holds the most tables is taken. */
function rows({ room, heart, half, aisle }: Drawn): Point[][] {
  const across = waysAlong(heart.x, { length: room.width, half: half.x, pitch: half.x * 2 + aisle });
  const down = waysAlong(heart.y, { length: room.length, half: half.y, pitch: half.y * 2 + aisle });
  return down.flatMap((ys) => across.map((xs) => crossings(xs, ys)));
}

/** Every second row moved by half a step, so round tables stand in the gaps of the row before. */
function staggered({ room, heart, half, isRound, aisle }: Drawn): Point[][] {
  const pitch = half.x * 2 + aisle;
  const side = { length: room.width, half: half.x, pitch };
  const between = isRound ? pitch * Math.sqrt(0.75) : half.y * 2 + aisle;
  const down = waysAlong(heart.y, { length: room.length, half: half.y, pitch: between });
  const everySecond = (ys: number[], shift: number) =>
    ys.flatMap((y, row) => crossings(outFrom(heart.x, side, row % 2 ? 0.5 - shift : shift), [y]));
  return down.flatMap((ys) => [everySecond(ys, 0), everySecond(ys, 0.5)]);
}

/** One ring: two columns and two rows, `out` metres from the dance floor's edge to the tables' middle. */
function ring({ room, heart, half, aisle }: Drawn, floor: Room, out: Point): Point[] {
  const [a, b] = [floor.width / 2 + out.x, floor.length / 2 + out.y];
  const along = (middle: number, reach: number, side: Side): number[] => {
    const from = Math.max(side.half, middle - reach);
    const to = Math.min(side.length - side.half, middle + reach);
    return fromWallToWall({ ...side, length: to - from + side.half * 2 }).map((at) => at + from - side.half);
  };
  const ys = along(heart.y, b, { length: room.length, half: half.y, pitch: half.y * 2 + aisle });
  const xs = along(heart.x, a, { length: room.width, half: half.x, pitch: half.x * 2 + aisle });
  return [
    ...[heart.x - a, heart.x + a].flatMap((x) => ys.map((y) => ({ x, y }))),
    ...[heart.y - b, heart.y + b].flatMap((y) => xs.map((x) => ({ x, y }))),
  ];
}

/** Rings around the dance floor, or in a room without one, around its middle or the table there. */
function around(drawn: Drawn): Point[][] {
  const { room, heart, features, half, aisle } = drawn;
  const dance = features.find(({ kind }) => kind === "dance_floor");
  const isTurned = dance !== undefined && dance.rotation % 180 !== 0;
  const floor = {
    width: (isTurned ? dance.length : dance?.width) ?? 0,
    length: (isTurned ? dance.width : dance?.length) ?? 0,
  };
  const count = Math.ceil(Math.max(room.width, room.length) / Math.min(half.x, half.y));
  /** All rings, the first one this far from the edge of the floor to its tables. */
  const rings = (gap: number) =>
    Array.from({ length: count }, (_, index) =>
      ring(drawn, floor, {
        x: half.x + gap + index * (half.x * 2 + aisle),
        y: half.y + gap + index * (half.y * 2 + aisle),
      }),
    ).flat();
  if (dance) return [0.5, 0.9, 1.4].map((gap) => rings(Math.min(gap, aisle + 0.5)));
  return [rings(aisle / 2), [heart, ...rings(half.x + aisle)]];
}

const DRAW: Record<Pattern, (drawn: Drawn) => Point[][]> = { around, rows, staggered };

/** The spots a pattern gives, laid several ways; in each, the best spots come first. */
export function spotsFor(pattern: Pattern, drawn: Drawn): Point[][] {
  const { heart } = drawn;
  const ways = DRAW[pattern](drawn);
  // The rings are in order already. Rows fill up one by one from the heart of the party.
  if (pattern === "around") return ways;
  const rank = ({ x, y }: Point) => Math.abs(y - heart.y) * 2 + distance({ x, y }, heart);
  return ways.map((spots) => spots.toSorted((a, b) => rank(a) - rank(b)));
}
