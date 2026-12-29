import { featureHalfExtent } from "./features";
import { boxAt, clampToRoom, MAX_PLAN, outsideRoom, overlapBoxes, round, snap } from "./geometry";
import { tableHalfExtent } from "./table-size";
import type { Box, PlanFeature, PlanTable, Point, Room } from "./types";

/** Left free around a new item, in metres. */
const GAP = 0.2;

/** Spots on wider and wider circles around a point, half a metre apart. */
const spotsAround = ({ x, y }: Point): Point[] =>
  Array.from({ length: 60 }, (_, ring) => {
    const count = Math.max(1, ring * 8);
    return Array.from({ length: count }, (__, index) => {
      const angle = (index / count) * 2 * Math.PI;
      return {
        x: round(snap(x + ring * 0.5 * Math.cos(angle))),
        y: round(snap(y + ring * 0.5 * Math.sin(angle))),
      };
    });
  }).flat();

/** What stands in the room already. */
interface Standing {
  tables: PlanTable[];
  positions: Map<number, Point>;
  features: PlanFeature[];
}
/** The space it takes. A door is walked through. */
const takenBoxes = ({ tables, positions, features }: Standing): Box[] => [
  ...features.filter(({ kind }) => kind !== "entrance").map((feature) => boxAt(feature, featureHalfExtent(feature))),
  ...tables.flatMap((table) => {
    const at = positions.get(table.id);
    return at ? [boxAt(at, tableHalfExtent(table))] : [];
  }),
];

/** A free spot for a new item: the first one, scanning from the centre outwards, that touches nothing. */
export function spotForFeature(
  { kind, width, length }: Pick<PlanFeature, "kind" | "width" | "length">,
  { room, ...standing }: { room: Room } & Standing,
): Point {
  const half = { x: width / 2, y: length / 2 };
  // A door goes on the wall facing the head table, in the middle.
  if (kind === "entrance") return { x: round(room.width / 2), y: round(room.length - half.y) };
  const taken = takenBoxes(standing);
  const isFree = (at: Point) => {
    const box = boxAt(at, half);
    return !outsideRoom(box, room) && taken.every((other) => !overlapBoxes(box, other, GAP));
  };
  const center = clampToRoom({ x: room.width / 2, y: room.length / 2 }, half, room);
  // Somewhere free first; with no room left, below the bottom wall (flagged, to drag in).
  return (
    spotsAround(center).find(isFree) ?? {
      x: round(Math.min(room.width, MAX_PLAN) / 2),
      y: round(Math.min(MAX_PLAN - half.y, room.length + half.y + 0.6)),
    }
  );
}
