import { boxAt, MAX_PLAN, outsideRoom, round } from "./geometry";
import { AISLE, tableTouchesFeature, tooClose, type Standing } from "./overlaps";
import { isHeadTable, tableHalfExtent } from "./table-size";
import type { PlanFeature, PlanTable, Point, Room } from "./types";

export interface Placement extends Point {
  id: number;
  rotation: number;
  /** False when no free spot was found: the table waits below the room. */
  fits: boolean;
}

/** What the tables have to keep clear of, and how finely the room is searched. */
interface Search {
  room: Room;
  features: PlanFeature[];
  step: number;
}

/** What is decided so far, while the tables get their spots one after another. */
interface Progress {
  standing: Standing[];
  placements: Placement[];
  /** The grid's cells still free. */
  cells: Point[];
  /** Table sizes that found no cell, or no spot in the room. It only fills up, so the next one won't either. */
  noCellFor: string[];
  noRoomFor: string[];
  /** Where the next table without a spot goes, and how deep its row is so far. */
  spill: Point & { row: number };
}

/** Half of what a table takes before it is turned. */
const halfOf = (table: PlanTable): Point => tableHalfExtent(table, 0);
const sizeOf = (table: PlanTable): string => `${halfOf(table).x}x${halfOf(table).y}`;

function isFree({ room, features }: Search, standing: Standing[], one: Standing): boolean {
  return (
    !outsideRoom(boxAt(one.at, halfOf(one.table)), room) &&
    standing.every((other) => !tooClose(one, other)) &&
    features.every((feature) => !tableTouchesFeature(one, feature))
  );
}

/** From one number up to another, a step at a time. */
function stepsBetween(from: number, to: number, step: number): number[] {
  const steps: number[] = [];
  for (let value = from; value <= to; value += step) steps.push(value);
  return steps;
}

/** Down the middle of the room from its top wall: the head table faces the guests. */
const middleSpots = (table: PlanTable, { room, step }: Search): Point[] =>
  stepsBetween(halfOf(table).y + 0.1, room.length - halfOf(table).y, step).map((y) => ({
    x: round(room.width / 2),
    y: round(y),
  }));

/** The first free spot anywhere in the room, row by row. */
function scanRoom(search: Search, table: PlanTable, free: (at: Point) => boolean): Point | undefined {
  const { room, step } = search;
  const half = halfOf(table);
  const columns = stepsBetween(half.x + AISLE / 2, room.width - half.x + 1e-9, step).map(round);
  for (const y of stepsBetween(half.y + AISLE / 2, room.length - half.y + 1e-9, step).map(round)) {
    const x = columns.find((column) => free({ x: column, y }));
    if (x !== undefined) return { x, y };
  }
  return undefined;
}

/** Even rows and columns, centred in the room. One size for all, from the biggest table, so they line up. */
function gridCells(tables: PlanTable[], room: Room): Point[] {
  const halves = tables.map(halfOf);
  const cell = {
    x: Math.max(...halves.map(({ x }) => x * 2 + AISLE)),
    y: Math.max(...halves.map(({ y }) => y * 2 + AISLE)),
  };
  const centres = (size: number, space: number) => {
    const count = Math.max(1, Math.floor(space / size));
    return Array.from({ length: count }, (_, index) => round((space - count * size) / 2 + size / 2 + index * size));
  };
  const columns = centres(cell.x, room.width);
  return centres(cell.y, room.length).flatMap((y) => columns.map((x) => ({ x, y })));
}

/** Tables that find no room line up below the bottom wall, where they can be seen. */
function spillOver({ spill }: Progress, table: PlanTable, room: Room): { at: Point; spill: Progress["spill"] } {
  const { x: halfX, y: halfY } = halfOf(table);
  const rowIsFull = spill.x + halfX * 2 > Math.max(room.width, halfX * 2);
  const start = rowIsFull ? { x: 0, y: spill.y + spill.row + 0.4, row: 0 } : spill;
  return {
    at: { x: round(start.x + halfX), y: round(Math.min(MAX_PLAN - halfY, start.y + halfY)) },
    spill: { ...start, x: start.x + halfX * 2 + 0.4, row: Math.max(start.row, halfY * 2) },
  };
}

/** The best free spot for a table, and the grid's cell it is, if it is one. */
function findSpot(
  progress: Progress,
  table: PlanTable,
  search: Search,
): { spot?: Point | undefined; cell?: Point | undefined } {
  const { standing, cells, noCellFor, noRoomFor } = progress;
  const free = (at: Point) => isFree(search, standing, { table, at });
  const size = sizeOf(table);
  const cell = isHeadTable(table) || noCellFor.includes(size) ? undefined : cells.find(free);
  const tidy = isHeadTable(table) ? middleSpots(table, search).find(free) : cell;
  return { spot: tidy ?? (noRoomFor.includes(size) ? undefined : scanRoom(search, table, free)), cell };
}

function placeNext(progress: Progress, table: PlanTable, search: Search): Progress {
  const { spot, cell } = findSpot(progress, table, search);
  const { at, spill } = spot ? { at: spot, spill: progress.spill } : spillOver(progress, table, search.room);
  const size = sizeOf(table);
  return {
    standing: [...progress.standing, { table: { ...table, plan_rotation: 0 }, at }],
    placements: [...progress.placements, { id: table.id, ...at, rotation: 0, fits: spot !== undefined }],
    cells: progress.cells.filter((other) => other !== cell),
    noCellFor: isHeadTable(table) || cell ? progress.noCellFor : [...progress.noCellFor, size],
    noRoomFor: spot ? progress.noRoomFor : [...progress.noRoomFor, size],
    spill,
  };
}

/**
 * Finds a free spot for each table, keeping clear of `fixed` tables and room
 * items. The head table goes first, centred along the top wall (or below
 * whatever stands there), facing the room. The other tables go on an even
 * grid, row by row, centred across the room; where no grid cell is free, the
 * room is scanned for any spot that fits. Tables that find no spot at all go
 * below the room and show as sticking out.
 */
export function arrangeTables(
  tables: PlanTable[],
  room: Room,
  features: PlanFeature[],
  fixed: Standing[] = [],
): Placement[] {
  // Finer steps in small rooms; about 160 steps a side at most, so a full room stays quick.
  const step = Math.max(0.25, Math.ceil((Math.max(room.width, room.length) / 160) * 4) / 4);
  const others = tables.filter((table) => !isHeadTable(table)).sort((a, b) => a.id - b.id);
  const { placements } = [...tables.filter(isHeadTable), ...others].reduce<Progress>(
    (progress, table) => placeNext(progress, table, { room, features, step }),
    {
      standing: fixed,
      placements: [],
      cells: others.length ? gridCells(others, room) : [],
      noCellFor: [],
      noRoomFor: [],
      spill: { x: 0, y: room.length + 0.6, row: 0 },
    },
  );
  // Same order as given.
  const order = new Map(tables.map((table, index) => [table.id, index]));
  return placements.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
}

/** A table's position on the plan, or null when it hasn't been placed yet. */
const placedAt = ({ plan_x: x, plan_y: y }: PlanTable): Point | null => (x == null || y == null ? null : { x, y });

/** Where a table stands, and whether the couple put it there. */
export type Spot = Point & { placed: boolean };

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
  return new Map<number, Spot>([
    ...fixed.map(({ table, at }) => [table.id, { ...at, placed: true }] as const),
    ...arrangeTables(loose, room, features, fixed).map(({ id, x, y }) => [id, { x, y, placed: false }] as const),
  ]);
}
