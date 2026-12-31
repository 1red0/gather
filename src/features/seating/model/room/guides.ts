import { round } from "./geometry";
import type { Box, Point, Room } from "./types";

/** A line through the middles of things that stand in line, in metres. */
export interface Line {
  from: Point;
  to: Point;
}

/** The free space beside what is moved, up to the next thing or the wall. */
export interface Gap extends Line {
  space: number;
}

type Axis = "x" | "y";
const other = (axis: Axis): Axis => (axis === "x" ? "y" : "x");
const isLevel = (a: number, b: number) => Math.abs(a - b) < 0.005;

/** The nearest of these to a value, when one is within reach. */
function nearest(value: number, wanted: number[], reach: number): number | null {
  const near = wanted.filter((one) => Math.abs(one - value) <= reach);
  return near.length ? near.reduce((best, one) => (Math.abs(one - value) < Math.abs(best - value) ? one : best)) : null;
}

/** What something can stand in line with: the middle of every other thing, and of the room. */
export const middlesFor = (others: Point[], room: Room): Point[] => [
  { x: round(room.width / 2), y: round(room.length / 2) },
  ...others,
];

/** A place that catches on the middles near it, each way on its own. A way it wasn't moved stays as it was. */
export function caught(at: Point, from: Point, middles: Point[], reach: number): Point {
  const along = (axis: Axis) => {
    if (isLevel(at[axis], from[axis])) return from[axis];
    const lines = middles.map((middle) => middle[axis]);
    return nearest(at[axis], lines, reach) ?? at[axis];
  };
  return { x: along("x"), y: along("y") };
}

/** The lines from what is moved to everything it stands in line with. */
export function guideLines(at: Point, middles: Point[]): Line[] {
  const lineAlong = (axis: Axis): Line[] => {
    const level = middles.filter((middle) => isLevel(middle[axis], at[axis])).map((middle) => middle[other(axis)]);
    if (!level.length) return [];
    const ends = [...level, at[other(axis)]];
    const end = (value: number): Point => (axis === "x" ? { x: at.x, y: value } : { x: value, y: at.y });
    return [{ from: end(Math.min(...ends)), to: end(Math.max(...ends)) }];
  };
  return [...lineAlong("x"), ...lineAlong("y")];
}

/** The sides of a box along an axis. */
const sides = (box: Box, axis: Axis): [number, number] =>
  axis === "x" ? [box.left, box.right] : [box.top, box.bottom];

/** What two boxes have in common across an axis, or null when nothing of one is beside the other. */
function shared(a: Box, b: Box, axis: Axis): [number, number] | null {
  const [first, second] = [sides(a, other(axis)), sides(b, other(axis))];
  const common: [number, number] = [Math.max(first[0], second[0]), Math.min(first[1], second[1])];
  return common[1] > common[0] ? common : null;
}

/** Under this, in metres, things stand together: there is nothing to measure. */
const LEAST_GAP = 0.05;

/** How far it is from a box to the next thing on each side, or to the wall when nothing is in between. */
export function gapsAround(box: Box, others: Box[], room: Room): Gap[] {
  const walls: Box = { left: 0, top: 0, right: room.width, bottom: room.length };
  const gapTowards = (axis: Axis, way: -1 | 1): Gap => {
    const edge = sides(box, axis)[way === 1 ? 1 : 0];
    let to = sides(walls, axis)[way === 1 ? 1 : 0];
    let across = (sides(box, other(axis))[0] + sides(box, other(axis))[1]) / 2;
    for (const one of others) {
      const common = shared(box, one, axis);
      const near = sides(one, axis)[way === 1 ? 0 : 1];
      if (!common || (near - edge) * way < 0 || (to - near) * way <= 0) continue;
      to = near;
      across = (common[0] + common[1]) / 2;
    }
    const end = (value: number): Point => (axis === "x" ? { x: value, y: across } : { x: across, y: value });
    return { from: end(edge), to: end(to), space: round((to - edge) * way) };
  };
  return [gapTowards("x", -1), gapTowards("x", 1), gapTowards("y", -1), gapTowards("y", 1)].filter(
    ({ space }) => space >= LEAST_GAP,
  );
}
