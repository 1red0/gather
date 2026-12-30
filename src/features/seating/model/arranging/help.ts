import { MAX_PLAN } from "../room/geometry";
import { movedByResize } from "../room/resize";
import type { PlanFeature, Room } from "../room/types";
import { allFit, type Task } from "./arrange";
import type { Pattern } from "./patterns";

/** What would give every table a place. */
export type Help = { kind: "dance_floor" | "room"; size: Room } | { kind: "fewer" };

/** How much smaller the dance floor, and how much bigger the room, are tried. A floor under 3 m is no help. */
const SMALLER = [0.85, 0.7, 0.55];
const BIGGER = [1.1, 1.25, 1.5, 2];
const LEAST_FLOOR = 3;

const toHalf = (value: number, round: (value: number) => number) => round(value * 2) / 2;

/** The task with a dance floor of another size, in the same place. */
const withFloor = (task: Task, floor: PlanFeature, size: Room): Task => ({
  ...task,
  features: task.features.map((feature) => (feature === floor ? { ...feature, ...size } : feature)),
});

function smallerFloor(task: Task, pattern: Pattern): Room | undefined {
  const floor = task.features.find(({ kind }) => kind === "dance_floor");
  if (!floor) return undefined;
  return SMALLER.map((by) => ({
    width: toHalf(floor.width * by, Math.floor),
    length: toHalf(floor.length * by, Math.floor),
  }))
    .filter(({ width, length }) => Math.min(width, length) >= LEAST_FLOOR)
    .find((size) => allFit(withFloor(task, floor, size), pattern));
}

/** The task in a bigger room, where what stood at a wall stays at it. */
function inRoom(task: Task, size: Room): Task {
  const tables = task.fixed.map(({ table, at }) => ({ ...table, plan_x: at.x, plan_y: at.y }));
  const moved = movedByResize({ features: task.features, tables }, task.room, size);
  const placeOf = (list: Array<{ id: number; x: number; y: number }>, { id }: { id: number }) => {
    const at = list.find((one) => one.id === id);
    return at && { x: at.x, y: at.y };
  };
  return {
    ...task,
    room: size,
    features: task.features.map((feature) => ({ ...feature, ...placeOf(moved.features, feature) })),
    fixed: task.fixed.map(({ table, at }) => ({ table, at: placeOf(moved.tables, table) ?? at })),
  };
}

function biggerRoom(task: Task, pattern: Pattern): Room | undefined {
  const { width, length } = task.room;
  return BIGGER.map((by) => ({
    width: Math.min(MAX_PLAN, toHalf(width * by, Math.ceil)),
    length: Math.min(MAX_PLAN, toHalf(length * by, Math.ceil)),
  })).find((size) => allFit(inRoom(task, size), pattern));
}

/** Looks for the smallest change that gives every table a place: to the dance floor first, then to the room. */
export function helpFor(task: Task, pattern: Pattern): Help {
  const floor = smallerFloor(task, pattern);
  if (floor) return { kind: "dance_floor", size: floor };
  const room = biggerRoom(task, pattern);
  return room ? { kind: "room", size: room } : { kind: "fewer" };
}
