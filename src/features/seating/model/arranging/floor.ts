import { isUnlabelled } from "../room/features";
import { placePoint } from "../room/geometry";
import { featureFootprint } from "../room/overlaps";
import { spaceBetween, type Shape } from "../room/shapes";
import type { PlanFeature, Point, Room } from "../room/types";

/** Kept free in front of a door, and in front of a stage, in metres. */
const DOOR_ZONE = 1.5;
const STAGE_ZONE = 1;
/** Things people don't walk up to need less room beside them than an aisle. */
const BESIDE = 0.2;

/** Something tables keep away from, by `gap` or by the aisle when that is narrower. */
export interface Obstacle {
  shape: Shape;
  gap: number;
}

/** The part of the floor behind walls, such as the corner an L-shaped room doesn't have. */
export type IsOutside = (at: Point) => boolean;

/** What takes a place on the floor, as the tables see it. */
function obstacleOf(feature: PlanFeature): Obstacle[] {
  if (feature.kind === "entrance") return [{ shape: featureFootprint(feature, DOOR_ZONE), gap: 0 }];
  if (isUnlabelled(feature.kind) || feature.kind === "other")
    return [{ shape: featureFootprint(feature), gap: BESIDE }];
  const itself = { shape: featureFootprint(feature), gap: 0.5 };
  return feature.kind === "stage" ? [itself, { shape: featureFootprint(feature, STAGE_ZONE), gap: 0 }] : [itself];
}

export const obstaclesOf = (features: PlanFeature[]): Obstacle[] => features.flatMap(obstacleOf);

export const standsClear = (shape: Shape, obstacles: Obstacle[], aisle: number): boolean =>
  obstacles.every((other) => spaceBetween(shape, other.shape) >= Math.min(other.gap, aisle) - 0.001);

/** The room as small squares, to find out which of them walls cut off. */
interface Squares {
  size: number;
  columns: number;
  rows: number;
}

function wallSquares({ size, columns, rows }: Squares, walls: PlanFeature[]): Set<number> {
  const blocked = new Set<number>();
  const shapes = walls.map((wall) => featureFootprint(wall));
  for (let index = 0; index < columns * rows; index++) {
    const center = { x: ((index % columns) + 0.5) * size, y: (Math.floor(index / columns) + 0.5) * size };
    if (shapes.some((shape) => spaceBetween({ center, radius: size * 0.75 }, shape) < 0)) blocked.add(index);
  }
  return blocked;
}

/** Every square that can be walked to from this one. */
function reachable({ columns, rows }: Squares, from: number, seen: Set<number>): number[] {
  const found = [from];
  seen.add(from);
  // The list grows while it is read.
  for (const index of found) {
    const column = index % columns;
    const beside = [
      ...(column > 0 ? [index - 1] : []),
      ...(column < columns - 1 ? [index + 1] : []),
      index - columns,
      index + columns,
    ];
    for (const next of beside) {
      if (next < 0 || next >= columns * rows || seen.has(next)) continue;
      seen.add(next);
      found.push(next);
    }
  }
  return found;
}

/** Finds what walls cut off from the rest: every part of the floor that is under a third of it. */
export function outsideWalls(room: Room, features: PlanFeature[]): IsOutside {
  const walls = features.filter(({ kind }) => kind === "wall");
  if (!walls.length) return () => false;
  const size = Math.max(0.25, Math.max(room.width, room.length) / 160);
  const squares = { size, columns: Math.ceil(room.width / size), rows: Math.ceil(room.length / size) };
  const seen = wallSquares(squares, walls);
  const cutOff = new Set<number>();
  for (let index = 0; index < squares.columns * squares.rows; index++) {
    if (seen.has(index)) continue;
    const part = reachable(squares, index, seen);
    if (part.length < (squares.columns * squares.rows) / 3) for (const one of part) cutOff.add(one);
  }
  return ({ x, y }) => cutOff.has(Math.floor(y / size) * squares.columns + Math.floor(x / size));
}

/** The free place at each door, for the preview. */
export const doorZones = (features: PlanFeature[]): PlanFeature[] =>
  features.filter(({ kind }) => kind === "entrance").map((door) => ({ ...door, length: door.length + DOOR_ZONE * 2 }));

/** What the party looks at: the dance floor, or else the middle of the room. */
export function heartOf(room: Room, features: PlanFeature[]): Point {
  const floor = features.find(({ kind }) => kind === "dance_floor");
  return floor ? { x: floor.x, y: floor.y } : { x: room.width / 2, y: room.length / 2 };
}

/** The way a head table's guests look when it is turned by so many degrees. */
export const facing = (rotation: number): Point => placePoint({ x: 0, y: 0 }, { x: 0, y: 1 }, rotation);
