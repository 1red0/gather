import { round } from "../room/geometry";
import type { Standing } from "../room/overlaps";
import { spaceBetween } from "../room/shapes";
import { isHeadTable, tableHalfExtent, tableShape } from "../room/table-size";
import type { PlanFeature, PlanTable, Point, Room } from "../room/types";
import { placeBeside, placeCouple } from "./family";
import { spotsFor, type Pattern } from "./patterns";
import {
  distance,
  emptyFloor,
  isAlongside,
  isFree,
  lowest,
  placed,
  shapeAt,
  spotsIn,
  withTable,
  type Floor,
  type Placement,
} from "./standing";

/** The ways tried between tables, the most comfortable first. People squeeze past at 0.4 m. */
const AISLES = [1.8, 1.4, 1.1, 0.9, 0.7, 0.55, 0.4];

/** As close as tables may stand: what fits at all, fits like this. */
const TIGHT = [0.4];

/** What is to be arranged, and around what. */
export interface Task {
  tables: PlanTable[];
  room: Room;
  features: PlanFeature[];
  /** Tables that stay where they are. */
  fixed: Standing[];
  /** Tables nobody sits at yet: they go last and furthest from the couple. */
  empty: ReadonlySet<number>;
  /** Whether the couple's table may be turned to look at the party. */
  mayTurn: boolean;
}

export interface Arranged {
  placements: Placement[];
  /** Tables that found no place. */
  missing: PlanTable[];
}

/** What is decided so far. */
interface Progress extends Arranged {
  floor: Floor;
}

const stand = (progress: Progress, table: PlanTable, at: Point): Progress => ({
  ...progress,
  floor: withTable(progress.floor, table, at),
  placements: [...progress.placements, placed(table, at)],
});
const miss = (progress: Progress, table: PlanTable): Progress => ({
  ...progress,
  missing: [...progress.missing, table],
});

const area = (table: PlanTable) => tableHalfExtent(table).x * tableHalfExtent(table).y;

/** Tables that can share one pattern: round ones of about the same size, long ones turned alike. The biggest go first. */
function groupsOf(tables: PlanTable[]): PlanTable[][] {
  const groups: PlanTable[][] = [];
  for (const table of tables.toSorted((a, b) => area(b) - area(a))) {
    const fits = groups.find(([biggest]) => {
      if (!biggest || tableShape(biggest) !== tableShape(table)) return false;
      const isTurnedAlike = tableShape(table) === "round" || biggest.plan_rotation === table.plan_rotation;
      return isTurnedAlike && area(table) >= area(biggest) * 0.72;
    });
    if (fits) fits.push(table);
    else groups.push([table]);
  }
  return groups;
}

/** The spots of one laying that are free, as many as there are tables. Rings can cross, so each is checked against the others. */
function freeSpots(floor: Floor, biggest: PlanTable, spots: Point[], count: number): Point[] {
  const taken: Point[] = [];
  const shapes: Array<ReturnType<typeof shapeAt>> = [];
  for (const at of spots) {
    if (taken.length === count) break;
    const shape = shapeAt(biggest, at);
    if (!isFree(floor, biggest, at) || !shapes.every((other) => isAlongside(shape, other, floor.aisle))) continue;
    taken.push(at);
    shapes.push(shape);
  }
  return taken;
}

/** A row with fewer tables than the others stands in its middle, when nothing is in the way. */
function centred(floor: Floor, biggest: PlanTable, spots: Point[]): Point[] {
  const rows = Map.groupBy(spots, ({ y }) => round(y));
  const pitch = tableHalfExtent(biggest).x * 2 + floor.aisle;
  return [...rows.values()].flatMap((row) => {
    const xs = row.map(({ x }) => x);
    const [first, last] = [Math.min(...xs), Math.max(...xs)];
    const isWhole = last - first < pitch * (row.length - 1) * 1.5 + 0.01;
    const moved = row.map(({ x, y }) => ({ x: x + floor.heart.x - (first + last) / 2, y }));
    return isWhole && moved.every((at) => isFree(floor, biggest, at)) ? moved : row;
  });
}

/** Rows from the top, each from the left: how people read the numbers in a room. */
const readingOrder =
  (rowHeight: number) =>
  (a: Point, b: Point): number =>
    Math.round((a.y - b.y) / rowHeight) || a.x - b.x;

/** Gives each table its spot: the empty ones the furthest from the couple, the rest in the order of their numbers. */
function share(tables: PlanTable[], spots: Point[], empty: Task["empty"], couple: Point): Array<[PlanTable, Point]> {
  const byDistance = spots.toSorted((a, b) => distance(a, couple) - distance(b, couple));
  const numbered = tables.toSorted((a, b) => (a.table_number ?? a.id) - (b.table_number ?? b.id));
  const used = numbered.filter(({ id }) => !empty.has(id));
  const unused = numbered.filter(({ id }) => empty.has(id));
  const biggest = tables[0];
  const order = readingOrder(biggest ? tableHalfExtent(biggest).y * 2 : 1);
  const near = byDistance.slice(0, used.length).toSorted(order);
  const far = byDistance.slice(used.length).toSorted(order);
  return [...used, ...unused].flatMap((table, index) => {
    const at = [...near, ...far][index];
    return at ? [[table, at] as [PlanTable, Point]] : [];
  });
}

/** One group in its pattern; whoever finds no spot in it is left for later. */
function placeGroup(progress: Progress, group: PlanTable[], pattern: Pattern, task: Task): Progress {
  const { floor } = progress;
  const [biggest] = group;
  if (!biggest) return progress;
  const drawn = { ...floor, half: tableHalfExtent(biggest), isRound: tableShape(biggest) === "round" };
  const ways = spotsFor(pattern, drawn).map((spots) => freeSpots(floor, biggest, spots, group.length));
  const sprawl = (spots: Point[]) =>
    spots.reduce((sum, at) => sum + distance(at, floor.heart), 0) / (spots.length || 1);
  const best = lowest(ways, (spots) => (group.length - spots.length) * 1000 + sprawl(spots)) ?? [];
  const spots = pattern === "rows" ? centred(floor, biggest, best) : best;
  const couple = progress.placements.find(({ id }) => task.tables.some((one) => one.id === id && isHeadTable(one)));
  // The biggest go first when not everyone has a spot: they are the hardest to place elsewhere.
  const seated = group.slice(0, spots.length);
  const standing = share(seated, spots, task.empty, couple ?? floor.heart).reduce(
    (now, [table, at]) => stand(now, table, at),
    progress,
  );
  return group.slice(spots.length).reduce((now, table) => miss(now, table), standing);
}

/** Gives those the pattern left out any free spot, the nearest to the party first. */
function fillIn(progress: Progress): Progress {
  const { missing } = progress;
  const sizes = Map.groupBy(missing, (table) => JSON.stringify([tableHalfExtent(table), table.plan_rotation]));
  return [...sizes.values()].reduce<Progress>(
    (before, tables) => {
      const [first] = tables;
      if (!first) return before;
      let now = before;
      let spots = spotsIn(now.floor.room, tableHalfExtent(first)).filter((at) => isFree(before.floor, first, at));
      for (const table of tables) {
        const at = lowest(spots, (spot) => distance(spot, before.floor.heart));
        now = at ? stand(now, table, at) : miss(now, table);
        if (at)
          spots = spots.filter((spot) => spaceBetween(shapeAt(first, spot), shapeAt(first, at)) >= now.floor.aisle);
      }
      return now;
    },
    { ...progress, missing: [] },
  );
}

/** Where the couple sit and which way they look. */
interface Couple {
  at: Point;
  rotation: number;
}

/** Puts the couple's table by the stage, unless it stays where it is. */
function placeHead(start: Progress, { tables, fixed, mayTurn }: Task): { progress: Progress; couple?: Couple } {
  const head = tables.find(isHeadTable);
  if (!head) {
    const there = fixed.find(({ table }) => isHeadTable(table));
    if (!there) return { progress: start };
    return { progress: start, couple: { at: there.at, rotation: there.table.plan_rotation ?? 0 } };
  }
  const spot = placeCouple(start.floor, head, mayTurn);
  if (!spot) return { progress: miss(start, head) };
  const { table, at } = spot;
  return { progress: stand(start, table, at), couple: { at, rotation: table.plan_rotation ?? 0 } };
}

/** The couple, and the parents beside them. */
function placeFamily(start: Progress, task: Task): Progress {
  const { progress, couple } = placeHead(start, task);
  return task.tables
    .filter(({ table_type }) => table_type === "parents")
    .reduce((now, table) => {
      const at = couple && placeBeside(now.floor, table, couple);
      return at ? stand(now, table, at) : miss(now, table);
    }, progress);
}

function arrangeAt(aisle: number, start: Floor, pattern: Pattern, task: Task): Arranged {
  const floor = { ...start, aisle };
  const family = placeFamily({ floor, placements: [], missing: [] }, task);
  const guests = task.tables.filter((table) => !isHeadTable(table) && table.table_type !== "parents");
  const inPattern = groupsOf(guests).reduce((now, group) => placeGroup(now, group, pattern, task), family);
  if (!inPattern.missing.length || aisle > 0.9) return inPattern;
  return fillIn(inPattern);
}

function arrangeWith(aisles: number[], task: Task, pattern: Pattern): Arranged {
  const start = emptyFloor(task.room, task.features);
  const floor = { ...start, standing: task.fixed.map(({ table, at }) => shapeAt(table, at)) };
  let best: Arranged = { placements: [], missing: task.tables };
  for (const aisle of aisles) {
    const { placements, missing } = arrangeAt(aisle, floor, pattern, task);
    if (missing.length < best.missing.length) best = { placements, missing };
    if (!best.missing.length) break;
  }
  return best;
}

/**
 * Finds a place for every table: the widest aisle at which they all fit, or
 * the one that leaves the fewest without a place. Nothing is ever put outside
 * the room, on a wall, in front of a door or on something else.
 */
export const arrange = (task: Task, pattern: Pattern): Arranged => arrangeWith(AISLES, task, pattern);

/** Whether everything has a place, with the tables close together. */
export const allFit = (task: Task, pattern: Pattern): boolean => !arrangeWith(TIGHT, task, pattern).missing.length;
