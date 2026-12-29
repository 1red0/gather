import { featureHalfExtent } from "./features";
import { boxAt } from "./geometry";
import { AISLE } from "./overlaps";
import { tableHalfExtent } from "./table-size";
import type { Box, PlanFeature, PlanTable, Point, Room, RoomPlanData } from "./types";

/** The area everything takes, the room included, so nothing drawn outside the walls is out of sight. */
export function planBounds(
  tables: PlanTable[],
  positions: Map<number, Point>,
  features: PlanFeature[],
  room: Room,
): Box {
  const boxes: Box[] = [
    { left: 0, top: 0, right: room.width, bottom: room.length },
    ...tables.flatMap((table) => {
      const at = positions.get(table.id);
      return at ? [boxAt(at, tableHalfExtent(table))] : [];
    }),
    ...features.map((feature) => boxAt(feature, featureHalfExtent(feature))),
  ];
  return {
    left: Math.min(...boxes.map(({ left }) => left)),
    top: Math.min(...boxes.map(({ top }) => top)),
    right: Math.max(...boxes.map(({ right }) => right)),
    bottom: Math.max(...boxes.map(({ bottom }) => bottom)),
  };
}

/** The room a plan starts with before the couple sets its size. */
const DEFAULT_ROOM: Readonly<Room> = Object.freeze({ width: 20, length: 14 });

/**
 * A room big enough for these tables, for a plan whose size hasn't been set:
 * the default 20 × 14 m, grown in both directions when the tables need more.
 */
export function suggestedRoom(tables: PlanTable[], fallback: Room = DEFAULT_ROOM): Room {
  const needed =
    tables.reduce((sum, table) => {
      const half = tableHalfExtent(table, 0);
      return sum + (half.x * 2 + AISLE) * (half.y * 2 + AISLE);
    }, 0) * 1.35;
  const area = fallback.width * fallback.length;
  if (needed <= area) return { width: fallback.width, length: fallback.length };
  const grow = Math.sqrt(needed / area);
  return { width: Math.ceil(fallback.width * grow), length: Math.ceil(fallback.length * grow) };
}

/** The room the plan shows: the saved size, or one that fits the tables. */
export function roomFor(data: RoomPlanData, tables: PlanTable[]): Room {
  return data.saved ? { width: data.width, length: data.length } : suggestedRoom(tables, data);
}
