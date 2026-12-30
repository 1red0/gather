import { boxAt, outsideRoom, round } from "../room/geometry";
import { tableFootprint } from "../room/overlaps";
import { spaceBetween, type Shape } from "../room/shapes";
import { tableHalfExtent } from "../room/table-size";
import type { PlanFeature, PlanTable, Point, Room } from "../room/types";
import { heartOf, obstaclesOf, outsideWalls, standsClear, type IsOutside, type Obstacle } from "./floor";

/** A table's place, and how it is turned. */
export interface Placement extends Point {
  id: number;
  rotation: number;
}

/** The room while tables are put in it one after another. */
export interface Floor {
  room: Room;
  features: PlanFeature[];
  obstacles: Obstacle[];
  isOutside: IsOutside;
  /** What the tables gather around. */
  heart: Point;
  /** The way kept free between tables, in metres. */
  aisle: number;
  /** What the tables already there take. */
  standing: Shape[];
}

export const emptyFloor = (room: Room, features: PlanFeature[]): Floor => ({
  room,
  features,
  obstacles: obstaclesOf(features),
  isOutside: outsideWalls(room, features),
  heart: heartOf(room, features),
  aisle: 0,
  standing: [],
});

/** What a table takes, turned as it is, wherever it stands. */
export const shapeAt = (table: PlanTable, { x, y }: Point): Shape => tableFootprint({ table, at: { x, y } });

export const isAlongside = (one: Shape, other: Shape, aisle: number): boolean =>
  spaceBetween(one, other) >= aisle - 0.001;

/** Whether a table can stand here: inside, clear of things, and with a way around it. */
export function isFree({ room, obstacles, isOutside, standing, aisle }: Floor, table: PlanTable, at: Point): boolean {
  if (outsideRoom(boxAt(at, tableHalfExtent(table)), room) || isOutside(at)) return false;
  const shape = shapeAt(table, at);
  return standsClear(shape, obstacles, aisle) && standing.every((other) => isAlongside(shape, other, aisle));
}

export const withTable = (floor: Floor, table: PlanTable, at: Point): Floor => ({
  ...floor,
  standing: [...floor.standing, shapeAt(table, at)],
});

export const placed = (table: PlanTable, { x, y }: Point): Placement => ({
  id: table.id,
  x: round(x),
  y: round(y),
  rotation: table.plan_rotation ?? 0,
});

export const distance = (a: Point, b: Point): number => Math.hypot(a.x - b.x, a.y - b.y);

/** From one number up to another, a step at a time. */
export const stepsBetween = (from: number, to: number, step: number): number[] =>
  Array.from({ length: Math.max(0, Math.floor((to - from) / step + 1e-9) + 1) }, (_, index) => from + index * step);

/** Every spot a table of this size could have, a quarter of a metre apart; further apart in a huge room. */
export function spotsIn(room: Room, half: Point): Point[] {
  const step = Math.max(0.25, Math.ceil((Math.max(room.width, room.length) / 160) * 4) / 4);
  const columns = stepsBetween(half.x, room.width - half.x, step);
  return stepsBetween(half.y, room.length - half.y, step).flatMap((y) => columns.map((x) => ({ x, y })));
}

/** The spot with the lowest score, or undefined without any. */
export function lowest<Spot>(spots: Spot[], score: (spot: Spot) => number): Spot | undefined {
  let best: { spot: Spot; score: number } | undefined;
  for (const spot of spots) {
    const value = score(spot);
    if (!best || value < best.score) best = { spot, score: value };
  }
  return best?.spot;
}
