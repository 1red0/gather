/** Several tables that are moved and put in line together. */
import { boxAround, boxAt, clampToRoom, overlapBoxes, round } from "./geometry";
import { isLocked } from "./items";
import { tableHalfExtent } from "./table-size";
import type { Box, PlanTable, Point, Room } from "./types";

/** A table of the group, where it stands, and half of what it takes. */
export interface Member extends Point {
  id: number;
  half: Point;
}

/** A table's new place. */
export interface Place extends Point {
  id: number;
}

/** The tables with these ids that can move: those that are locked or wait beside the plan stay out. */
export const membersOf = (
  ids: number[],
  tables: PlanTable[],
  spots: Map<number, Point & { isWaiting?: boolean }>,
): Member[] =>
  ids.flatMap((id) => {
    const table = tables.find((one) => one.id === id);
    const spot = spots.get(id);
    if (!table || !spot || spot.isWaiting || isLocked(table)) return [];
    return [{ id, x: spot.x, y: spot.y, half: tableHalfExtent(table) }];
  });

/** What the whole group takes. */
export const boxOf = (members: Member[]): Box => boxAround(members.map((one) => boxAt(one, one.half)));

/** A group moved together, as far as the walls let its outermost tables go. */
export function movedTogether(members: Member[], by: Point, room: Room): Place[] {
  const box = boxOf(members);
  const within = (value: number, least: number, most: number) =>
    Math.min(Math.max(value, Math.min(least, 0)), Math.max(most, 0));
  const x = within(by.x, -box.left, room.width - box.right);
  const y = within(by.y, -box.top, room.length - box.bottom);
  return members.map((one) => ({ id: one.id, x: round(one.x + x), y: round(one.y + y) }));
}

const placeIn = (room: Room, { id, half }: Member, at: Point): Place => ({ id, ...clampToRoom(at, half, room) });
const cm = (value: number) => Math.round(value * 100) / 100;

/** All in one row (the same distance from the top) or in one column, on the middle of what the group took. */
export function inLine(members: Member[], as: "row" | "column", room: Room): Place[] {
  const box = boxOf(members);
  const middle = { x: cm((box.left + box.right) / 2), y: cm((box.top + box.bottom) / 2) };
  return members.map((one) => placeIn(room, one, as === "row" ? { x: one.x, y: middle.y } : { x: middle.x, y: one.y }));
}

/** With the same space between neighbours, along the way the group is longer; the two at the ends stay. */
export function evenlySpaced(members: Member[], room: Room): Place[] {
  const box = boxOf(members);
  const axis = box.right - box.left >= box.bottom - box.top ? "x" : "y";
  const inOrder = members.toSorted((a, b) => a[axis] - b[axis]);
  const [first, last] = [inOrder[0], inOrder.at(-1)];
  if (!first || !last) return [];
  const between = last[axis] - last.half[axis] - (first[axis] + first.half[axis]);
  const taken = inOrder.slice(1, -1).reduce((sum, { half }) => sum + half[axis] * 2, 0);
  const space = (between - taken) / Math.max(1, inOrder.length - 1);
  let edge = first[axis] - first.half[axis];
  return inOrder.map((one) => {
    const middle = edge + one.half[axis];
    edge = middle + one.half[axis] + space;
    return one === last ? placeIn(room, one, one) : placeIn(room, one, { x: one.x, y: one.y, [axis]: cm(middle) });
  });
}

/** The box between two corners, whichever way it was drawn. */
export const boxBetween = (a: Point, b: Point): Box => ({
  left: Math.min(a.x, b.x),
  top: Math.min(a.y, b.y),
  right: Math.max(a.x, b.x),
  bottom: Math.max(a.y, b.y),
});

/** The tables a box drawn on the plan touches. */
export const touchedBy = (box: Box, members: Member[]): number[] =>
  members.filter((one) => overlapBoxes(box, boxOf([one]))).map(({ id }) => id);
