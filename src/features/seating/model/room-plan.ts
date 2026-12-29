/*
 * Geometry of the room plan, shared by the screen and the PDF. Everything is
 * in metres; a position is the centre of a table or item, measured from the
 * room's top-left corner, and a rotation is in degrees clockwise.
 */
import { t } from "@/shared/i18n";
import { PALETTE } from "@/shared/appearance/palette";

export type TableShape = "round" | "long";

export interface PlanTable {
  id: number;
  name?: string | null;
  table_type: string;
  capacity: number;
  plan_x?: number | null;
  plan_y?: number | null;
  plan_rotation?: number | null;
  plan_shape?: TableShape | null;
}

export interface PlanFeature {
  id: number;
  kind: string;
  label: string | null;
  x: number;
  y: number;
  width: number;
  length: number;
  rotation: number;
}

export interface Room {
  width: number;
  length: number;
}

export interface Point {
  x: number;
  y: number;
}

export interface Box {
  left: number;
  top: number;
  right: number;
  bottom: number;
}

/** How far a chair stands from the table's edge (to the chair's centre), and its radius. */
export const CHAIR_OFFSET = 0.35;
export const CHAIR_RADIUS = 0.22;
/** Room around a table's chairs that people need to get past. */
export const AISLE = 0.9;
/** Positions snap to this grid while dragging. */
export const SNAP = 0.1;
/** The largest coordinate the API accepts, in metres. */
const MAX_PLAN = 200;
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

const round = (value: number) => Math.round(value * 1000) / 1000;

function turn(point: Point, degrees: number): Point {
  const angle = (degrees * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return { x: point.x * cos - point.y * sin, y: point.x * sin + point.y * cos };
}

/** The box a rectangle of this size takes when turned. */
function turnedHalfSize(width: number, depth: number, degrees: number): Point {
  const angle = (degrees * Math.PI) / 180;
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  return { x: (width * cos + depth * sin) / 2, y: (width * sin + depth * cos) / 2 };
}

/** Half the width and height a table takes with its chairs, once turned. */
export function tableHalfExtent(table: PlanTable, rotation = table.plan_rotation ?? 0): Point {
  const { shape, width, depth } = tableSize(table);
  const chairs = (CHAIR_OFFSET + CHAIR_RADIUS) * 2;
  if (shape === "round") return { x: (width + chairs) / 2, y: (width + chairs) / 2 };
  // Chairs on both long sides (a head table keeps the same room free behind it).
  return turnedHalfSize(width, depth + chairs, rotation);
}

export function featureHalfExtent(feature: Pick<PlanFeature, "width" | "length" | "rotation">): Point {
  return turnedHalfSize(feature.width, feature.length, feature.rotation);
}

export function boxAt(center: Point, half: Point): Box {
  return { left: center.x - half.x, top: center.y - half.y, right: center.x + half.x, bottom: center.y + half.y };
}

const overlapBoxes = (a: Box, b: Box, gap = 0) =>
  a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap;

/** The circle a round table takes with its chairs, or null for a long table. */
function tableCircle(table: PlanTable, center: Point): { center: Point; radius: number } | null {
  if (tableShape(table) !== "round") return null;
  return { center, radius: tableHalfExtent(table).x };
}

/** Whether two tables (with their chairs) touch. */
export function tablesOverlap(a: PlanTable, aAt: Point, b: PlanTable, bAt: Point): boolean {
  const ca = tableCircle(a, aAt);
  const cb = tableCircle(b, bAt);
  if (ca && cb) return Math.hypot(aAt.x - bAt.x, aAt.y - bAt.y) < ca.radius + cb.radius - 0.01;
  const boxA = boxAt(aAt, tableHalfExtent(a));
  const boxB = boxAt(bAt, tableHalfExtent(b));
  const circle = ca ?? cb;
  if (circle) return circleTouchesBox(circle.center, circle.radius, ca ? boxB : boxA);
  return overlapBoxes(boxA, boxB, -0.01);
}

function circleTouchesBox(center: Point, radius: number, box: Box): boolean {
  const nearestX = Math.max(box.left, Math.min(center.x, box.right));
  const nearestY = Math.max(box.top, Math.min(center.y, box.bottom));
  return Math.hypot(center.x - nearestX, center.y - nearestY) < radius - 0.01;
}

/** Whether a table (with its chairs) touches a room item. */
export function tableTouchesFeature(table: PlanTable, at: Point, feature: PlanFeature): boolean {
  if (feature.kind === "entrance") return false; // a door marks a wall, people walk through it
  const box = boxAt(feature, featureHalfExtent(feature));
  const circle = tableCircle(table, at);
  if (circle) return circleTouchesBox(at, circle.radius, box);
  return overlapBoxes(boxAt(at, tableHalfExtent(table)), box, -0.01);
}

/** Whether a box sticks out of the room. */
export function outsideRoom(box: Box, room: Room): boolean {
  const slack = 0.01;
  return box.left < -slack || box.top < -slack || box.right > room.width + slack || box.bottom > room.length + slack;
}

export const snap = (value: number, step = SNAP) => Math.round(value / step) * step;

/** Keeps a centre inside the room, given half the size of what stands there. */
export function clampToRoom(point: Point, half: Point, room: Room): Point {
  const clamp = (value: number, halfSize: number, size: number) =>
    halfSize * 2 >= size ? size / 2 : Math.min(size - halfSize, Math.max(halfSize, value));
  return { x: round(clamp(point.x, half.x, room.width)), y: round(clamp(point.y, half.y, room.length)) };
}

/** A table's position on the plan, or null when it hasn't been placed yet. */
export function placedAt(table: PlanTable): Point | null {
  return table.plan_x == null || table.plan_y == null ? null : { x: Number(table.plan_x), y: Number(table.plan_y) };
}

export interface Placement extends Point {
  id: number;
  rotation: number;
  /** False when no free spot was found: the table was put in the room's centre. */
  fits: boolean;
}

/**
 * Finds a free spot for each table, keeping clear of `fixed` tables and room
 * items. The head table goes first, centred along the top wall (or below
 * whatever stands there), facing the room. The other tables go on an even
 * grid, row by row, centred across the room; where no grid cell is free, the
 * room is scanned for any spot that fits. Tables that find no spot at all go
 * to the room's centre and show as overlapping.
 */
export function arrangeTables(
  tables: PlanTable[],
  room: Room,
  features: PlanFeature[],
  fixed: Array<{ table: PlanTable; at: Point }> = [],
): Placement[] {
  const taken: Array<{ table: PlanTable; at: Point }> = [...fixed];
  const out: Placement[] = [];
  const fits = (table: PlanTable, at: Point) =>
    !outsideRoom(boxAt(at, tableHalfExtent(table, 0)), room) &&
    taken.every((other) => !tablesOverlapWithAisle(table, at, other.table, other.at)) &&
    features.every((feature) => !tableTouchesFeature(table, at, feature));
  // Tables that find no room line up below the bottom wall, where they can be seen.
  let spill = { x: 0, y: room.length + 0.6, row: 0 };
  const outsideSpot = (table: PlanTable): Point => {
    const half = tableHalfExtent(table, 0);
    if (spill.x + half.x * 2 > Math.max(room.width, half.x * 2)) spill = { x: 0, y: spill.y + spill.row + 0.4, row: 0 };
    const at = { x: round(spill.x + half.x), y: round(Math.min(MAX_PLAN - half.y, spill.y + half.y)) };
    spill = { ...spill, x: spill.x + half.x * 2 + 0.4, row: Math.max(spill.row, half.y * 2) };
    return at;
  };
  const place = (table: PlanTable, at: Point | null) => {
    const spot = at ?? outsideSpot(table);
    taken.push({ table: { ...table, plan_rotation: 0 }, at: spot });
    out.push({ id: table.id, x: spot.x, y: spot.y, rotation: 0, fits: at !== null });
  };
  // Finer steps in small rooms; about 160 steps a side at most, so a full room stays quick.
  const step = Math.max(0.25, Math.ceil((Math.max(room.width, room.length) / 160) * 4) / 4);
  // A size that found no spot won't find one for the next table of that size either.
  const noRoomFor = new Set<string>();
  const scan = (table: PlanTable): Point | null => {
    const half = tableHalfExtent(table, 0);
    const size = `${half.x}x${half.y}`;
    if (noRoomFor.has(size)) return null;
    for (let y = half.y + AISLE / 2; y <= room.length - half.y + 1e-9; y += step) {
      for (let x = half.x + AISLE / 2; x <= room.width - half.x + 1e-9; x += step) {
        const at = { x: round(x), y: round(y) };
        if (fits(table, at)) return at;
      }
    }
    noRoomFor.add(size);
    return null;
  };

  const heads = tables.filter(isHeadTable);
  const others = tables.filter((table) => !isHeadTable(table)).sort((a, b) => a.id - b.id);
  for (const table of heads) {
    const half = tableHalfExtent(table, 0);
    let spot: Point | null = null;
    for (let y = half.y + 0.1; y <= room.length - half.y && !spot; y += step) {
      const at = { x: round(room.width / 2), y: round(y) };
      if (fits(table, at)) spot = at;
    }
    place(table, spot ?? scan(table));
  }

  if (others.length) {
    // One cell size for all, from the biggest table, so rows and columns line up.
    const cell = others.reduce(
      (size, table) => {
        const half = tableHalfExtent(table, 0);
        return { x: Math.max(size.x, half.x * 2 + AISLE), y: Math.max(size.y, half.y * 2 + AISLE) };
      },
      { x: 0, y: 0 },
    );
    const columns = Math.max(1, Math.floor(room.width / cell.x));
    const rows = Math.max(1, Math.floor(room.length / cell.y));
    const left = (room.width - columns * cell.x) / 2 + cell.x / 2;
    const top = (room.length - rows * cell.y) / 2 + cell.y / 2;
    const cells: Point[] = [];
    for (let row = 0; row < rows; row++) {
      for (let column = 0; column < columns; column++)
        cells.push({ x: round(left + column * cell.x), y: round(top + row * cell.y) });
    }
    // Cells only fill up: a size that found no free cell won't find one later either.
    const noCellFor = new Set<string>();
    for (const table of others) {
      const half = tableHalfExtent(table, 0);
      const size = `${half.x}x${half.y}`;
      const index = noCellFor.has(size) ? -1 : cells.findIndex((at) => fits(table, at));
      if (index < 0) noCellFor.add(size);
      let spot: Point | null = null;
      if (index >= 0) [spot] = cells.splice(index, 1);
      place(table, spot ?? scan(table));
    }
  }
  // Same order as given.
  const order = new Map(tables.map((table, index) => [table.id, index]));
  return out.sort((a, b) => (order.get(a.id) ?? 0) - (order.get(b.id) ?? 0));
}

/** Tables need an aisle between them, not just to not touch. */
function tablesOverlapWithAisle(a: PlanTable, aAt: Point, b: PlanTable, bAt: Point): boolean {
  const ca = tableCircle(a, aAt);
  const cb = tableCircle(b, bAt);
  if (ca && cb) return Math.hypot(aAt.x - bAt.x, aAt.y - bAt.y) < ca.radius + cb.radius + AISLE;
  return overlapBoxes(boxAt(aAt, tableHalfExtent(a)), boxAt(bAt, tableHalfExtent(b)), AISLE);
}

/**
 * Where every table stands: its saved spot, or a free spot found for it (not
 * saved until the couple moves it or arranges the room).
 */
export function layoutTables(
  tables: PlanTable[],
  room: Room,
  features: PlanFeature[],
): Map<number, Point & { placed: boolean }> {
  const out = new Map<number, Point & { placed: boolean }>();
  const fixed: Array<{ table: PlanTable; at: Point }> = [];
  const loose: PlanTable[] = [];
  for (const table of tables) {
    const at = placedAt(table);
    if (at) {
      out.set(table.id, { ...at, placed: true });
      fixed.push({ table, at });
    } else loose.push(table);
  }
  for (const spot of arrangeTables(loose, room, features, fixed))
    out.set(spot.id, { x: spot.x, y: spot.y, placed: false });
  return out;
}

/** Which tables touch another table or a room item, or stand partly outside the room. */
export function findClashes(
  tables: PlanTable[],
  positions: Map<number, Point>,
  room: Room,
  features: PlanFeature[],
): Set<number> {
  const clashes = new Set<number>();
  for (let i = 0; i < tables.length; i++) {
    const a = tables[i];
    const aAt = positions.get(a.id);
    if (!aAt) continue;
    if (
      outsideRoom(boxAt(aAt, tableHalfExtent(a)), room) ||
      features.some((feature) => tableTouchesFeature(a, aAt, feature))
    )
      clashes.add(a.id);
    for (let j = i + 1; j < tables.length; j++) {
      const b = tables[j];
      const bAt = positions.get(b.id);
      if (bAt && tablesOverlap(a, aAt, b, bAt)) {
        clashes.add(a.id);
        clashes.add(b.id);
      }
    }
  }
  return clashes;
}

/** Room items that stick out of the room (after it was made smaller, or turned near a wall). */
export function featuresOutside(features: PlanFeature[], room: Room): Set<number> {
  return new Set(
    features
      .filter((feature) => outsideRoom(boxAt(feature, featureHalfExtent(feature)), room))
      .map((feature) => feature.id),
  );
}

/** The area everything takes, the room included, so nothing drawn outside the walls is out of sight. */
export function planBounds(
  tables: PlanTable[],
  positions: Map<number, Point>,
  features: PlanFeature[],
  room: Room,
): Box {
  const bounds: Box = { left: 0, top: 0, right: room.width, bottom: room.length };
  const grow = (box: Box) => {
    bounds.left = Math.min(bounds.left, box.left);
    bounds.top = Math.min(bounds.top, box.top);
    bounds.right = Math.max(bounds.right, box.right);
    bounds.bottom = Math.max(bounds.bottom, box.bottom);
  };
  for (const table of tables) {
    const at = positions.get(table.id);
    if (at) grow(boxAt(at, tableHalfExtent(table)));
  }
  for (const feature of features) grow(boxAt(feature, featureHalfExtent(feature)));
  return bounds;
}

/** Turns a point given relative to a centre and moves it there. */
export function placePoint(center: Point, offset: Point, rotation: number): Point {
  const turned = turn(offset, rotation);
  return { x: center.x + turned.x, y: center.y + turned.y };
}

/** Default size of a new room item, in metres. */
export const FEATURE_SIZES: Record<string, { width: number; length: number }> = {
  dance_floor: { width: 6, length: 6 },
  stage: { width: 5, length: 3 },
  dj: { width: 2.5, length: 1.5 },
  bar: { width: 4, length: 1 },
  buffet: { width: 4, length: 1 },
  cake: { width: 1.2, length: 1.2 },
  candy_bar: { width: 3, length: 1 },
  salt_bar: { width: 3, length: 1 },
  gentlemens_corner: { width: 3, length: 2.5 },
  photo_corner: { width: 3, length: 2 },
  entrance: { width: 2, length: 0.4 },
  wall: { width: 4, length: 0.2 },
  other: { width: 2, length: 2 },
};

/** A free spot for a new item: the first one, scanning from the centre outwards, that touches nothing. */
export function spotForFeature(
  size: { width: number; length: number },
  room: Room,
  tables: PlanTable[],
  positions: Map<number, Point>,
  features: PlanFeature[],
  kind = "other",
): Point {
  const half = { x: size.width / 2, y: size.length / 2 };
  // A door goes on the wall facing the head table, in the middle.
  if (kind === "entrance") return { x: round(room.width / 2), y: round(room.length - half.y) };
  const fits = (at: Point) => {
    const box = boxAt(at, half);
    if (outsideRoom(box, room)) return false;
    if (
      features.some(
        (feature) => feature.kind !== "entrance" && overlapBoxes(box, boxAt(feature, featureHalfExtent(feature)), 0.2),
      )
    )
      return false;
    return tables.every((table) => {
      const at2 = positions.get(table.id);
      return !at2 || !overlapBoxes(box, boxAt(at2, tableHalfExtent(table)), 0.2);
    });
  };
  const center = clampToRoom({ x: room.width / 2, y: room.length / 2 }, half, room);
  // Somewhere free first; with no room left, below the bottom wall (flagged, to drag in).
  const below = {
    x: round(Math.min(room.width, MAX_PLAN) / 2),
    y: round(Math.min(MAX_PLAN - half.y, room.length + half.y + 0.6)),
  };
  for (let ring = 0; ring < 60; ring++) {
    const distance = ring * 0.5;
    for (let k = 0; k < Math.max(1, ring * 8); k++) {
      const angle = (k / Math.max(1, ring * 8)) * 2 * Math.PI;
      const at = {
        x: round(snap(center.x + distance * Math.cos(angle))),
        y: round(snap(center.y + distance * Math.sin(angle))),
      };
      if (fits(at)) return at;
    }
  }
  return below;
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

/** The room plan as the API returns it. */
export interface RoomPlanData extends Room {
  /** False until the couple saves a size. */
  saved: boolean;
  features: PlanFeature[];
}

/** The room the plan shows: the saved size, or one that fits the tables. */
export function roomFor(data: RoomPlanData, tables: PlanTable[]): Room {
  return data.saved ? { width: data.width, length: data.length } : suggestedRoom(tables, data);
}

/** Things that can be added to the room, in the order the menu lists them. */
export const FEATURE_KINDS = [
  "dance_floor",
  "stage",
  "dj",
  "bar",
  "buffet",
  "cake",
  "candy_bar",
  "salt_bar",
  "gentlemens_corner",
  "photo_corner",
  "entrance",
  "wall",
  "other",
] as const;

/** Items drawn without a name on the plan and in the PDF (a wall is just a wall). */
export const isUnlabelled = (kind: string) => kind === "wall";

export function featureName(feature: Pick<PlanFeature, "kind" | "label">): string {
  if (feature.label) return feature.label;
  const names: Record<string, string> = {
    dance_floor: t("Dance floor"),
    stage: t("Stage"),
    dj: t("DJ / band"),
    bar: t("Bar"),
    buffet: t("Buffet"),
    cake: t("Cake table"),
    candy_bar: t("Candy bar"),
    salt_bar: t("Salt bar"),
    gentlemens_corner: t("Gentlemen's corner"),
    photo_corner: t("Photo corner"),
    entrance: t("Entrance"),
    wall: t("Wall"),
    other: t("Other"),
  };
  return names[feature.kind] ?? feature.kind;
}

/**
 * Colours that mark the special tables everywhere (plan, list, PDF): red for the wedding party,
 * blue for the parents. Other tables keep the app's green.
 */
export const TABLE_TYPE_COLORS: Partial<Record<string, { fill: string; stroke: string }>> = {
  wedding_party: { fill: PALETTE["table-red-soft"], stroke: PALETTE["table-red"] },
  parents: { fill: PALETTE["table-blue-soft"], stroke: PALETTE["table-blue"] },
};
