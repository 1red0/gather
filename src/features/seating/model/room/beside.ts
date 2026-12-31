/** What is moved, and everything it is measured against and put in line with. */
import { boxAt } from "./geometry";
import { halfExtentOf, isSame, type Item, type Moving } from "./items";
import type { Box, PlanFeature, PlanTable, Point } from "./types";

/** What stands in the room, where it was last put down. */
export interface Resting {
  tables: PlanTable[];
  features: PlanFeature[];
  spots: Map<number, Point & { isWaiting?: boolean }>;
}

/** Everything in the room but what is moved; what waits outside doesn't count. */
export function placesBeside(moved: Item[], { tables, features, spots }: Resting): Array<{ item: Item; at: Point }> {
  const placedTables = tables.flatMap(({ id }) => {
    const spot = spots.get(id);
    return spot && !spot.isWaiting ? [{ item: { type: "table" as const, id }, at: { x: spot.x, y: spot.y } }] : [];
  });
  const items = features.map(({ id, x, y }) => ({ item: { type: "feature" as const, id }, at: { x, y } }));
  return [...placedTables, ...items].filter(({ item }) => !moved.some((one) => isSame(one, item)));
}

/** Everything on its way: the tables of a group go along with the one that is held. */
export const allMoving = ({ type, id, at, others = [] }: Moving): Array<{ item: Item; at: Point }> => [
  { item: { type, id }, at },
  ...others.map(({ id: other, x, y }) => ({ item: { type: "table" as const, id: other }, at: { x, y } })),
];

/** What a thing takes where it is, turned as it is. */
export const boxOfItem = ({ item, at }: { item: Item; at: Point }, { tables, features }: Resting): Box =>
  boxAt(at, halfExtentOf(item, tables, features));
