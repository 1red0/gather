import { featureHalfExtent } from "./features";
import { clampToRoom } from "./geometry";
import { tableHalfExtent } from "./table-size";
import type { PlanFeature, PlanTable, Point, Room } from "./types";

/** This close to a wall, something stands at it. */
const AT_WALL = 0.3;

/** Where something stands on one side of the room once that side has another length. */
function movedAlong(at: number, half: number, from: number, to: number): number {
  const atFarWall = from - (at + half) <= AT_WALL && at - half > AT_WALL;
  return atFarWall ? at + to - from : at;
}

type Moved = Point & { id: number };
const isMoved = (from: Point, to: Point) => from.x !== to.x || from.y !== to.y;

/**
 * What has to move when the room gets another size: doors and whatever else
 * stood at a wall stay at that wall, and the rest is kept inside.
 */
export function movedByResize(
  { features, tables }: { features: PlanFeature[]; tables: PlanTable[] },
  from: Room,
  to: Room,
): { features: Moved[]; tables: Moved[] } {
  return {
    features: features.flatMap((feature) => {
      const half = featureHalfExtent(feature);
      const wanted = {
        x: movedAlong(feature.x, half.x, from.width, to.width),
        y: movedAlong(feature.y, half.y, from.length, to.length),
      };
      const at = clampToRoom(wanted, half, to);
      return isMoved(feature, at) ? [{ id: feature.id, ...at }] : [];
    }),
    tables: tables.flatMap((table) => {
      if (table.plan_x == null || table.plan_y == null) return [];
      const spot = { x: table.plan_x, y: table.plan_y };
      const at = clampToRoom(spot, tableHalfExtent(table), to);
      return isMoved(spot, at) ? [{ id: table.id, ...at }] : [];
    }),
  };
}
