import { tableHalfExtent } from "../room/table-size";
import type { PlanFeature, PlanTable, Point, Room } from "../room/types";
import { facing } from "./floor";
import { distance, isFree, lowest, spotsIn, stepsBetween, type Floor } from "./standing";

/** Turned so that whoever sits at the head table has a wall behind them: top, right, bottom, left. */
const TURNS = [0, 90, 180, 270];

/** Down a wall, right in front of it. */
function alongWall(half: Point, room: Room, rotation: number): Point[] {
  const { x, y } = facing(rotation);
  if (Math.abs(y) > 0.5) {
    const at = y > 0 ? half.y : room.length - half.y;
    return stepsBetween(half.x, room.width - half.x, 0.25).map((column) => ({ x: column, y: at }));
  }
  const at = x > 0 ? half.x : room.width - half.x;
  return stepsBetween(half.y, room.length - half.y, 0.25).map((row) => ({ x: at, y: row }));
}

const nearest = (at: Point, features: PlanFeature[], kind: string): number | null => {
  const distances = features.filter((feature) => feature.kind === kind).map((feature) => distance(at, feature));
  return distances.length ? Math.min(...distances) : null;
};

/** How well the couple would sit here: looking at the party, by the stage, away from the door. Lower is better. */
function coupleScore({ features, heart, room }: Floor, at: Point, rotation: number): number {
  const way = facing(rotation);
  const far = distance(at, heart) || 1;
  const looksAway = 1 - ((heart.x - at.x) * way.x + (heart.y - at.y) * way.y) / far;
  const toStage = nearest(at, features, "stage");
  // Without a stage: the middle of a wall, the top one first.
  const fromMiddle = Math.abs(way.y) > 0.5 ? Math.abs(at.x - room.width / 2) : Math.abs(at.y - room.length / 2);
  const toDoor = nearest(at, features, "entrance") ?? Infinity;
  return looksAway * 8 + (toStage ?? fromMiddle + (rotation ? 1 : 0)) + Math.max(0, 6 - toDoor);
}

/** The couple's table with its place; it keeps the turn somebody gave it. */
export function placeCouple(floor: Floor, table: PlanTable, mayTurn: boolean): { table: PlanTable; at: Point } | null {
  const turns = mayTurn && !table.plan_rotation ? TURNS : [table.plan_rotation ?? 0];
  const spots = turns.flatMap((rotation) => {
    const turned = { ...table, plan_rotation: rotation };
    const half = tableHalfExtent(turned);
    const free = (at: Point) => isFree(floor, turned, at);
    const atWall = TURNS.includes(rotation) ? alongWall(half, floor.room, rotation).filter(free) : [];
    // Where every wall is taken, anywhere will do.
    const at = atWall.length ? atWall : spotsIn(floor.room, half).filter(free);
    return at.map((spot) => ({ table: turned, at: spot }));
  });
  return lowest(spots, ({ table: turned, at }) => coupleScore(floor, at, turned.plan_rotation)) ?? null;
}

/** Beside the couple, and not in front of them. */
export function placeBeside(floor: Floor, table: PlanTable, couple: { at: Point; rotation: number }): Point | null {
  const way = facing(couple.rotation);
  const inTheirView = (at: Point) => {
    const [dx, dy] = [at.x - couple.at.x, at.y - couple.at.y];
    const ahead = dx * way.x + dy * way.y;
    const aside = Math.abs(dx * way.y) + Math.abs(dy * way.x);
    return ahead > 0 && ahead > aside ? 3 : 0;
  };
  const free = spotsIn(floor.room, tableHalfExtent(table)).filter((at) => isFree(floor, table, at));
  return lowest(free, (at) => distance(at, couple.at) + inTheirView(at)) ?? null;
}
