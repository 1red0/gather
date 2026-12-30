import { arrange } from "../arranging/arrange";
import { MAX_PLAN, round } from "./geometry";
import { tableHalfExtent } from "./table-size";
import type { PlanFeature, PlanTable, Point, Room } from "./types";

/** A table's position on the plan, or null when it hasn't been placed yet. */
const placedAt = ({ plan_x: x, plan_y: y }: PlanTable): Point | null => (x == null || y == null ? null : { x, y });

/** Where a table stands, and whether the couple put it there. */
export interface Spot extends Point {
  placed: boolean;
  /** Set when nobody placed it and the room has no place for it: it waits below the bottom wall. */
  isWaiting?: true;
}

/** Tables without a place line up below the bottom wall, where they can be seen. */
function lineUp(tables: PlanTable[], room: Room): Array<[number, Spot]> {
  let next = { x: 0, y: room.length + 0.6, row: 0 };
  return tables.map((table) => {
    const half = tableHalfExtent(table);
    if (next.x > 0 && next.x + half.x * 2 > room.width) next = { x: 0, y: next.y + next.row + 0.4, row: 0 };
    const at = { x: round(next.x + half.x), y: round(Math.min(MAX_PLAN - half.y, next.y + half.y)) };
    next = { ...next, x: next.x + half.x * 2 + 0.4, row: Math.max(next.row, half.y * 2) };
    return [table.id, { ...at, placed: false, isWaiting: true }];
  });
}

/**
 * Where every table stands: its saved spot, or a free spot found for it (not
 * saved until the couple moves it or arranges the room).
 */
export function layoutTables(tables: PlanTable[], room: Room, features: PlanFeature[]): Map<number, Spot> {
  const fixed = tables.flatMap((table) => {
    const at = placedAt(table);
    return at ? [{ table, at }] : [];
  });
  const loose = tables.filter((table) => !placedAt(table));
  const { placements, missing } = arrange(
    { tables: loose, room, features, fixed, empty: new Set(), mayTurn: false },
    "rows",
  );
  return new Map<number, Spot>([
    ...fixed.map(({ table, at }) => [table.id, { ...at, placed: true }] as const),
    ...placements.map(({ id, x, y }) => [id, { x, y, placed: false }] as const),
    ...lineUp(missing, room),
  ]);
}
