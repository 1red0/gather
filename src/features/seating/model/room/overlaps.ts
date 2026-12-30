import { featureHalfExtent } from "./features";
import { boxAt, outsideRoom } from "./geometry";
import type { Item } from "./items";
import { spaceBetween, type Shape } from "./shapes";
import { tableHalfExtent, tableShape } from "./table-size";
import type { PlanFeature, PlanTable, Point, Room } from "./types";

/** Room around a table's chairs that people need to get past. */
export const AISLE = 0.9;
/** Things that overlap by less than this still count as only side by side, and an aisle this much short as whole. */
const SLACK = 0.01;
/** What has to stay free in front of a door, in metres. */
const DOORWAY = 1;

/** A table where it stands. */
export interface Standing {
  table: PlanTable;
  at: Point;
}

/** What a table takes with its chairs. */
export function tableFootprint({ table, at }: Standing): Shape {
  const half = tableHalfExtent(table, 0);
  if (tableShape(table) === "round") return { center: at, radius: half.x };
  return { center: at, half, rotation: table.plan_rotation ?? 0 };
}

/** What a room item takes, with this much more in front of it and behind it. */
export const featureFootprint = ({ x, y, width, length, rotation }: PlanFeature, more = 0): Shape => ({
  center: { x, y },
  half: { x: width / 2, y: length / 2 + more },
  rotation,
});

const touch = (a: Shape, b: Shape) => spaceBetween(a, b) < -SLACK;

/** Whether two tables (with their chairs) touch. */
export const tablesOverlap = (a: Standing, b: Standing): boolean => touch(tableFootprint(a), tableFootprint(b));

/** Whether a table stands clear of the room, not just of the others. */
export const tableOutside = ({ table, at }: Standing, room: Room): boolean =>
  outsideRoom(boxAt(at, tableHalfExtent(table)), room);

const isOutside = (feature: PlanFeature, room: Room) => outsideRoom(boxAt(feature, featureHalfExtent(feature)), room);

const isDoor = ({ kind }: PlanFeature) => kind === "entrance";

/** Kinds that may stand on each other: walls that meet, a DJ on the stage. */
const SHARES: Partial<Record<string, string[]>> = {
  wall: ["wall"],
  stage: ["dj"],
  dj: ["stage"],
};

/** Something in the room, and what it takes. */
interface Thing {
  item: Item;
  shape: Shape;
  feature?: PlanFeature;
}

const mayShare = (a: Thing, b: Thing): boolean =>
  a.feature !== undefined && b.feature !== undefined && Boolean(SHARES[a.feature.kind]?.includes(b.feature.kind));

/** What is wrong on the plan. */
export interface Problems {
  /** Tables and room items that touch something, with what they touch. */
  overlapping: Array<{ item: Item; others: Item[] }>;
  /** What stands partly outside the room (after it was made smaller, or turned near a wall). */
  outside: Item[];
  /** What stands in front of a door. */
  blocking: Item[];
}

/** What is on the plan, and where. */
export interface OnPlan {
  tables: PlanTable[];
  positions: Map<number, Point>;
  features: PlanFeature[];
}

const standingTables = ({ tables, positions }: OnPlan): Standing[] =>
  tables.flatMap((table) => {
    const at = positions.get(table.id);
    return at ? [{ table, at }] : [];
  });

const tableItem = ({ table: { id } }: Standing): Item => ({ type: "table", id });
const featureItem = ({ id }: PlanFeature): Item => ({ type: "feature", id });

const thingsOn = (standing: Standing[], features: PlanFeature[]): Thing[] => [
  ...standing.map((one) => ({ item: tableItem(one), shape: tableFootprint(one) })),
  ...features.map((feature) => ({ item: featureItem(feature), shape: featureFootprint(feature), feature })),
];

/** What overlaps, sticks out of the room or stands in front of a door. */
export function findProblems(plan: OnPlan, room: Room): Problems {
  const standing = standingTables(plan);
  // A door is walked through: what stands on it is in its way.
  const things = thingsOn(standing, plan.features).filter(({ feature }) => !feature || !isDoor(feature));
  const othersOf = (one: Thing) =>
    things.filter((other) => other !== one && !mayShare(one, other) && touch(one.shape, other.shape));
  const doorways = plan.features.filter(isDoor).map((door) => featureFootprint(door, DOORWAY));
  const isInDoorway = ({ feature, shape }: Thing) =>
    feature?.kind !== "wall" && doorways.some((doorway) => touch(shape, doorway));
  return {
    overlapping: things
      .map((one) => ({ item: one.item, others: othersOf(one).map(({ item }) => item) }))
      .filter(({ others }) => others.length > 0),
    outside: [
      ...standing.filter((one) => tableOutside(one, room)).map(tableItem),
      ...plan.features.filter((feature) => isOutside(feature, room)).map(featureItem),
    ],
    blocking: things.filter(isInDoorway).map(({ item }) => item),
  };
}

/** The way between two tables, in metres. */
export interface Aisle {
  space: number;
  between: [number, number];
}

/** The narrowest way between two tables that don't touch, when people need more; null when every way is wide enough. */
export function narrowestAisle(plan: OnPlan): Aisle | null {
  const standing = standingTables(plan).map((one) => ({ id: one.table.id, shape: tableFootprint(one) }));
  const ways = standing.flatMap((one, index) =>
    standing.slice(index + 1).map((other) => ({
      space: spaceBetween(one.shape, other.shape),
      between: [one.id, other.id] as [number, number],
    })),
  );
  const narrow = ways.filter(({ space }) => space >= -SLACK && space < AISLE - SLACK);
  return narrow.reduce<Aisle | null>((least, way) => (least && least.space <= way.space ? least : way), null);
}

/** Tables need an aisle between them, not just to not touch. */
export const tooClose = (a: Standing, b: Standing): boolean =>
  spaceBetween(tableFootprint(a), tableFootprint(b)) < AISLE - SLACK;

/** Whether a table (with its chairs) stands on a room item, or in front of a door. */
export const tableTouchesFeature = (standing: Standing, feature: PlanFeature): boolean =>
  touch(tableFootprint(standing), featureFootprint(feature, isDoor(feature) ? DOORWAY : 0));
