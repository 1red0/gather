import type { Point } from "./types";

/** What something takes on the floor: a circle, or a rectangle turned about its centre. */
export type Shape = { center: Point; radius: number } | { center: Point; half: Point; rotation: number };
type Circle = Extract<Shape, { radius: number }>;
type Rectangle = Extract<Shape, { half: Point }>;

const isCircle = (shape: Shape): shape is Circle => "radius" in shape;

/** A rectangle's two directions, along its width and its length. */
function axesOf({ rotation }: Rectangle): [Point, Point] {
  const angle = (rotation * Math.PI) / 180;
  const [cos, sin] = [Math.cos(angle), Math.sin(angle)];
  return [
    { x: cos, y: sin },
    { x: -sin, y: cos },
  ];
}
const along = (a: Point, b: Point) => a.x * b.x + a.y * b.y;
const between = (from: Point, to: Point): Point => ({ x: to.x - from.x, y: to.y - from.y });

/** How far a point is from a rectangle's edge; negative inside it. */
function fromEdge(point: Point, rectangle: Rectangle): number {
  const way = between(rectangle.center, point);
  const [across, down] = axesOf(rectangle);
  const dx = Math.abs(along(way, across)) - rectangle.half.x;
  const dy = Math.abs(along(way, down)) - rectangle.half.y;
  return dx <= 0 && dy <= 0 ? Math.max(dx, dy) : Math.hypot(Math.max(dx, 0), Math.max(dy, 0));
}

function cornersOf(rectangle: Rectangle): Point[] {
  const { center, half } = rectangle;
  const [across, down] = axesOf(rectangle);
  return [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ].map(([i = 0, j = 0]) => ({
    x: center.x + across.x * half.x * i + down.x * half.y * j,
    y: center.y + across.y * half.x * i + down.y * half.y * j,
  }));
}

/** How far a rectangle reaches from its centre in one direction. */
function reach(rectangle: Rectangle, way: Point): number {
  const [across, down] = axesOf(rectangle);
  return Math.abs(along(across, way)) * rectangle.half.x + Math.abs(along(down, way)) * rectangle.half.y;
}

function rectanglesApart(a: Rectangle, b: Rectangle): number {
  const way = between(a.center, b.center);
  const widest = Math.max(
    ...[...axesOf(a), ...axesOf(b)].map((axis) => Math.abs(along(way, axis)) - reach(a, axis) - reach(b, axis)),
  );
  // They overlap when no direction separates them; otherwise a corner of one is the nearest to the other.
  if (widest <= 0) return widest;
  return Math.min(
    ...cornersOf(a).map((corner) => fromEdge(corner, b)),
    ...cornersOf(b).map((corner) => fromEdge(corner, a)),
  );
}

/** The free space between two things, in metres; negative when they overlap. */
export function spaceBetween(a: Shape, b: Shape): number {
  if (isCircle(a))
    return isCircle(b)
      ? Math.hypot(a.center.x - b.center.x, a.center.y - b.center.y) - a.radius - b.radius
      : fromEdge(a.center, b) - a.radius;
  return isCircle(b) ? fromEdge(b.center, a) - b.radius : rectanglesApart(a, b);
}
