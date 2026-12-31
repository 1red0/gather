import type { Box, Point, Room } from "./types";

/** Positions snap to this grid while dragging. */
export const SNAP = 0.1;

/** The largest coordinate the API accepts, in metres. */
export const MAX_PLAN = 200;

export const round = (value: number) => Math.round(value * 1000) / 1000;

function turn(point: Point, degrees: number): Point {
  const angle = (degrees * Math.PI) / 180;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return { x: point.x * cos - point.y * sin, y: point.x * sin + point.y * cos };
}

/** The box a rectangle of this size takes when turned. */
export function turnedHalfSize(width: number, depth: number, degrees: number): Point {
  const angle = (degrees * Math.PI) / 180;
  const cos = Math.abs(Math.cos(angle));
  const sin = Math.abs(Math.sin(angle));
  return { x: (width * cos + depth * sin) / 2, y: (width * sin + depth * cos) / 2 };
}

export function boxAt(center: Point, half: Point): Box {
  return { left: center.x - half.x, top: center.y - half.y, right: center.x + half.x, bottom: center.y + half.y };
}

export const overlapBoxes = (a: Box, b: Box, gap = 0) =>
  a.left < b.right + gap && b.left < a.right + gap && a.top < b.bottom + gap && b.top < a.bottom + gap;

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

/** Turns a point given relative to a centre and moves it there. */
export function placePoint(center: Point, offset: Point, rotation: number): Point {
  const turned = turn(offset, rotation);
  return { x: center.x + turned.x, y: center.y + turned.y };
}

/** What several things take together. */
export const boxAround = (boxes: Box[]): Box => ({
  left: Math.min(...boxes.map(({ left }) => left)),
  top: Math.min(...boxes.map(({ top }) => top)),
  right: Math.max(...boxes.map(({ right }) => right)),
  bottom: Math.max(...boxes.map(({ bottom }) => bottom)),
});
