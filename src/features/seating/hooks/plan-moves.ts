import { placesBeside, type Resting } from "../model/room/beside";
import { clampToRoom } from "../model/room/geometry";
import { caught, middlesFor } from "../model/room/guides";
import { halfExtentOf, isLocked, type Item } from "../model/room/items";
import type { Room } from "../model/room/types";
import type { Group } from "./useGroup";
import type { ItemMoves } from "./useItemDrag";

/** Where things may go on the plan: inside the room, along with their group, and in line with what is near. */
export function planMoves(plan: Resting, room: Room, group: Group): Omit<ItemMoves, "onMoving" | "onMoved"> {
  const halfOf = (item: Item) => halfExtentOf(item, plan.tables, plan.features);
  const goingWith = (item: Item): Item[] =>
    group.has(item) ? group.members.map(({ id }) => ({ type: "table", id })) : [item];
  return {
    halfOf,
    isFixed: ({ type, id }) => type === "table" && plan.tables.some((table) => table.id === id && isLocked(table)),
    carry: (item, from, to) => group.carry(item, from, to) ?? { at: clampToRoom(to, halfOf(item), room) },
    align: (item, at, from, reach) => {
      const others = placesBeside(goingWith(item), plan).map((one) => one.at);
      return caught(at, from, middlesFor(others, room), reach);
    },
  };
}
