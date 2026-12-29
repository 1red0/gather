import { PALETTE } from "@/shared/appearance/palette";

import { round, turnedHalfSize } from "./geometry";
import type { PlanTable, Point, TableShape } from "./types";

/** How far a chair stands from the table's edge (to the chair's centre), and its radius. */
export const CHAIR_OFFSET = 0.35;

export const CHAIR_RADIUS = 0.22;

/** Space per seat along the edge of a table. */
const SEAT_SPACE = 0.6;

/** The wedding party sits on one side of a long table, facing the room. */
export const isHeadTable = (table: Pick<PlanTable, "table_type">) => table.table_type === "wedding_party";

export function tableShape(table: Pick<PlanTable, "table_type" | "plan_shape">): TableShape {
  return table.plan_shape ?? (isHeadTable(table) ? "long" : "round");
}

/** Seats along each long side: [front, back]. The head table only uses the front. */
function sideSeats(table: PlanTable): [number, number] {
  const seats = Math.max(1, table.capacity);
  if (isHeadTable(table)) return [seats, 0];
  return [Math.ceil(seats / 2), Math.floor(seats / 2)];
}

/** The tabletop: a diameter for round tables, length × depth for long ones (unturned). */
export function tableSize(table: PlanTable): { shape: TableShape; width: number; depth: number } {
  const shape = tableShape(table);
  if (shape === "round") {
    // Real round tables: 8 seats ≈ 1.5 m, 10 ≈ 1.8 m, 12 ≈ 2.1 m.
    const diameter = Math.min(3.2, Math.max(0.8, Math.round(table.capacity * 0.18 * 100) / 100));
    return { shape, width: diameter, depth: diameter };
  }
  const [front] = sideSeats(table);
  return { shape, width: round(Math.max(1.2, front * SEAT_SPACE)), depth: isHeadTable(table) ? 0.8 : 0.9 };
}

/** Where each chair stands, relative to the table's centre, before turning. */
export function chairOffsets(table: PlanTable): Point[] {
  const { shape, width, depth } = tableSize(table);
  const seats = Math.max(0, table.capacity);
  if (shape === "round") {
    const radius = width / 2 + CHAIR_OFFSET;
    return Array.from({ length: seats }, (_, index) => {
      const angle = (index / seats) * 2 * Math.PI - Math.PI / 2;
      return { x: round(radius * Math.cos(angle)), y: round(radius * Math.sin(angle)) };
    });
  }
  const [front, back] = sideSeats(table);
  const row = (count: number, y: number) =>
    Array.from({ length: count }, (_, index) => ({ x: round(-width / 2 + (width / count) * (index + 0.5)), y }));
  // Front faces the room (+y before turning): the head table's couple faces the guests.
  return [...row(front, round(depth / 2 + CHAIR_OFFSET)), ...row(back, round(-depth / 2 - CHAIR_OFFSET))];
}

/** Half the width and height a table takes with its chairs, once turned. */
export function tableHalfExtent(table: PlanTable, rotation = table.plan_rotation ?? 0): Point {
  const { shape, width, depth } = tableSize(table);
  const chairs = (CHAIR_OFFSET + CHAIR_RADIUS) * 2;
  if (shape === "round") return { x: (width + chairs) / 2, y: (width + chairs) / 2 };
  // Chairs on both long sides (a head table keeps the same room free behind it).
  return turnedHalfSize(width, depth + chairs, rotation);
}

/**
 * Colours that mark the special tables everywhere (plan, list, PDF): red for the wedding party,
 * blue for the parents. Other tables keep the app's green.
 */
export const TABLE_TYPE_COLORS: Partial<Record<string, { fill: string; stroke: string }>> = {
  wedding_party: { fill: PALETTE["table-red-soft"], stroke: PALETTE["table-red"] },
  parents: { fill: PALETTE["table-blue-soft"], stroke: PALETTE["table-blue"] },
};
