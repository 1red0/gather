import type { SeatingTable } from "@/shared/domain/records";

import { featureHalfExtent } from "./features";
import { clampToRoom, SNAP, snap } from "./geometry";
import { tableHalfExtent } from "./table-size";
import type { PlanFeature, PlanTable, Point, Room, TableShape } from "./types";

/** Something that stands in the room: a table, or a room item such as the bar. */
export interface Item {
  type: "table" | "feature";
  id: number;
}

/** Whether a table stays where it is until somebody unlocks it. */
export const isLocked = ({ plan_locked }: Pick<PlanTable, "plan_locked">): boolean => Boolean(plan_locked);

/** An item on its way, and where it is now (saved when let go). */
export type Moving = Item & {
  at: Point;
  /** The other tables of its group, and where they are now. */
  others?: Array<Point & { id: number }> | undefined;
  /** A finger hides what it drags. */
  byFinger?: boolean;
};

export const isSame = (a: Item | null, b: Item | null): boolean => a?.type === b?.type && a?.id === b?.id;

/** How an item is found on the plan. */
export const itemKey = ({ type, id }: Item): string => `${type}-${id}`;

/** Half the space an item takes, turned as it is. */
export function halfExtentOf({ type, id }: Item, tables: PlanTable[], features: PlanFeature[]): Point {
  if (type === "table") {
    const table = tables.find((item) => item.id === id);
    return table ? tableHalfExtent(table) : { x: 0, y: 0 };
  }
  const feature = features.find((item) => item.id === id);
  return feature ? featureHalfExtent(feature) : { x: 0, y: 0 };
}

/** The way each arrow key goes. */
export const ARROWS: Partial<Record<string, Point>> = {
  ArrowLeft: { x: -1, y: 0 },
  ArrowRight: { x: 1, y: 0 },
  ArrowUp: { x: 0, y: -1 },
  ArrowDown: { x: 0, y: 1 },
};

/** Where an arrow key takes an item (a whole metre with Shift), or null for another key. */
export function nudged({ key, shiftKey }: { key: string; shiftKey: boolean }, from: Point): Point | null {
  const way = ARROWS[key];
  if (!way) return null;
  const step = shiftKey ? 1 : SNAP;
  // Only the arrow's direction moves (the other one keeps its exact value).
  return { x: way.x ? snap(from.x + way.x * step) : from.x, y: way.y ? snap(from.y + way.y * step) : from.y };
}

/** What is saved about a table on the plan. */
export interface TableChange extends Point {
  id: number;
  rotation?: number | null;
  shape?: TableShape | null;
  locked?: boolean;
}

export const withTableChange = (
  table: SeatingTable,
  { x, y, rotation = table.plan_rotation, shape = table.plan_shape, locked = table.plan_locked }: TableChange,
): SeatingTable => ({
  ...table,
  plan_x: x,
  plan_y: y,
  plan_rotation: rotation,
  plan_shape: shape,
  plan_locked: locked,
});

/** A table without a place on the plan. */
export const offThePlan = (table: SeatingTable): SeatingTable => ({
  ...table,
  plan_x: null,
  plan_y: null,
  plan_rotation: null,
  plan_locked: false,
});

/** Any angle as 0 to 359 degrees. */
export const turnTo = (degrees: number): number => ((degrees % 360) + 360) % 360;

/** A table turned by so many degrees, still inside the room. */
export function turnedTable(table: PlanTable, at: Point, by: number, room: Room): TableChange {
  const rotation = turnTo((table.plan_rotation ?? 0) + by);
  return { id: table.id, ...clampToRoom(at, tableHalfExtent(table, rotation), room), rotation };
}

/** A table made round or long, still inside the room. */
export const reshapedTable = (table: PlanTable, at: Point, shape: TableShape, room: Room): TableChange => ({
  id: table.id,
  ...clampToRoom(at, tableHalfExtent({ ...table, plan_shape: shape }), room),
  shape,
});

/** Changes to a room item that keep it inside the room at its new size or turn, as near as it can be to `from`. */
export function keptInside(
  feature: PlanFeature,
  changes: Partial<PlanFeature>,
  room: Room,
  from: Point = feature,
): Partial<PlanFeature> {
  const { x, y } = clampToRoom(from, featureHalfExtent({ ...feature, ...changes }), room);
  return { ...changes, ...(x !== feature.x && { x }), ...(y !== feature.y && { y }) };
}
