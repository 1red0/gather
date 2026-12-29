import { boxAt, circleTouchesBox, outsideRoom, overlapBoxes } from "./geometry";
import { featureHalfExtent } from "./features";
import { tableHalfExtent, tableShape } from "./table-size";
import type { Box, PlanFeature, PlanTable, Point, Room } from "./types";

/** Room around a table's chairs that people need to get past. */
export const AISLE = 0.9;
/** Things this close still count as only side by side. */
const TOUCHING = -0.01;

/** A table where it stands. */
export interface Standing {
  table: PlanTable;
  at: Point;
}

/** The circle a round table takes with its chairs, or null for a long table. */
const circleOf = ({ table, at }: Standing) =>
  tableShape(table) === "round" ? { center: at, radius: tableHalfExtent(table).x } : null;
const boxOf = ({ table, at }: Standing): Box => boxAt(at, tableHalfExtent(table));
const featureBox = (feature: PlanFeature): Box => boxAt(feature, featureHalfExtent(feature));

/** Whether two round tables stand closer than `gap`; null when one of them is long. */
function roundTablesOverlap(a: Standing, b: Standing, gap: number): boolean | null {
  const [circleA, circleB] = [circleOf(a), circleOf(b)];
  if (!circleA || !circleB) return null;
  return Math.hypot(a.at.x - b.at.x, a.at.y - b.at.y) < circleA.radius + circleB.radius + gap;
}

/** Whether two tables (with their chairs) touch. */
export function tablesOverlap(a: Standing, b: Standing): boolean {
  const roundOnes = roundTablesOverlap(a, b, TOUCHING);
  if (roundOnes !== null) return roundOnes;
  const [circleA, circleB] = [circleOf(a), circleOf(b)];
  if (circleA) return circleTouchesBox(circleA.center, circleA.radius, boxOf(b));
  if (circleB) return circleTouchesBox(circleB.center, circleB.radius, boxOf(a));
  return overlapBoxes(boxOf(a), boxOf(b), TOUCHING);
}

/** Tables need an aisle between them, not just to not touch. */
export const tooClose = (a: Standing, b: Standing): boolean =>
  roundTablesOverlap(a, b, AISLE) ?? overlapBoxes(boxOf(a), boxOf(b), AISLE);

/** Whether a table (with its chairs) touches a room item. */
export function tableTouchesFeature(standing: Standing, feature: PlanFeature): boolean {
  if (feature.kind === "entrance") return false; // a door marks a wall, people walk through it
  const circle = circleOf(standing);
  if (circle) return circleTouchesBox(circle.center, circle.radius, featureBox(feature));
  return overlapBoxes(boxOf(standing), featureBox(feature), TOUCHING);
}

export const tableOutside = (standing: Standing, room: Room): boolean => outsideRoom(boxOf(standing), room);

/** Which tables touch another table or a room item, or stand partly outside the room. */
export function findClashes(
  tables: PlanTable[],
  positions: Map<number, Point>,
  room: Room,
  features: PlanFeature[],
): Set<number> {
  const standing = tables.flatMap((table) => {
    const at = positions.get(table.id);
    return at ? [{ table, at }] : [];
  });
  const clashes = (one: Standing) =>
    tableOutside(one, room) ||
    features.some((feature) => tableTouchesFeature(one, feature)) ||
    standing.some((other) => other !== one && tablesOverlap(one, other));
  return new Set(standing.filter(clashes).map(({ table }) => table.id));
}

/** Room items that stick out of the room (after it was made smaller, or turned near a wall). */
export const featuresOutside = (features: PlanFeature[], room: Room): Set<number> =>
  new Set(features.filter((feature) => outsideRoom(featureBox(feature), room)).map((feature) => feature.id));
