import { featureHalfExtent, isUnlabelled } from "./features";
import { boxAt, clampToRoom, outsideRoom, overlapBoxes, round, snap } from "./geometry";
import { tableHalfExtent } from "./table-size";
import type { Box, PlanFeature, PlanTable, Point, Room } from "./types";

/** Left free around a new item, in metres. */
const GAP = 0.2;

/** Spots on wider and wider circles around a point, half a metre apart. */
const spotsAround = ({ x, y }: Point, furthest: number): Point[] =>
  Array.from({ length: Math.min(60, Math.ceil(furthest * 2) + 1) }, (_, ring) => {
    const count = Math.max(1, ring * 8);
    return Array.from({ length: count }, (__, index) => {
      const angle = (index / count) * 2 * Math.PI;
      return {
        x: round(snap(x + ring * 0.5 * Math.cos(angle))),
        y: round(snap(y + ring * 0.5 * Math.sin(angle))),
      };
    });
  }).flat();

/** A table's saved place, and whether somebody put it there: one that nobody did makes room. */
type Spot = Point & { placed?: boolean };

/** What stands in the room already. */
export interface Standing {
  room: Room;
  tables: PlanTable[];
  positions: Map<number, Spot>;
  features: PlanFeature[];
}

const featureBoxes = ({ features }: Standing): Box[] =>
  // A door is walked through.
  features.filter(({ kind }) => kind !== "entrance").map((feature) => boxAt(feature, featureHalfExtent(feature)));
const tableBoxes = ({ tables, positions }: Standing): Box[] =>
  tables.flatMap((table) => {
    const at = positions.get(table.id);
    return at && at.placed !== false ? [boxAt(at, tableHalfExtent(table))] : [];
  });

/** Where an item of this kind usually stands: the stage and the band at the top wall, what guests walk up to at the side. */
function usualSpot(kind: string, room: Room): Point {
  if (kind === "stage" || kind === "dj") return { x: room.width / 2, y: 0 };
  const inTheMiddle = isUnlabelled(kind) || ["dance_floor", "other"].includes(kind);
  return { x: inTheMiddle ? room.width / 2 : room.width, y: room.length / 2 };
}

/**
 * The spot nearest to a point, always inside the room, where something this big
 * touches nothing. In a full room it stands on as little as possible, rather on
 * tables, which are moved more easily, than on other items.
 */
function freeSpotNear(near: Point, half: Point, standing: Standing, beside: Box[] = []): Point {
  const { room } = standing;
  const [items, tables] = [[...featureBoxes(standing), ...beside], tableBoxes(standing)];
  const touched = (at: Point, boxes: Box[]) =>
    boxes.filter((other) => overlapBoxes(boxAt(at, half), other, GAP)).length;
  const start = clampToRoom(near, half, room);
  let best = { at: start, cost: Infinity };
  for (const at of spotsAround(start, Math.hypot(room.width, room.length))) {
    if (outsideRoom(boxAt(at, half), room)) continue;
    const cost = touched(at, items) * 100 + touched(at, tables);
    if (cost < best.cost) best = { at, cost };
    if (cost === 0) break;
  }
  return best.at;
}

/** A spot for a new item: the nearest free one to where its kind usually stands. */
export function spotForFeature(
  { kind, width, length }: Pick<PlanFeature, "kind" | "width" | "length">,
  standing: Standing,
): Point {
  const { room } = standing;
  const half = { x: width / 2, y: length / 2 };
  // A door goes on the wall facing the head table, in the middle.
  if (kind === "entrance") return { x: round(room.width / 2), y: round(room.length - half.y) };
  return freeSpotNear(usualSpot(kind, room), half, standing);
}

/** The free spot nearest to what is copied, for a copy that takes as much. */
export const spotForCopy = (at: Point, half: Point, standing: Standing): Point =>
  freeSpotNear(at, half, standing, [boxAt(at, half)]);
