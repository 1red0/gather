"use client";

import { useRef } from "react";

import { itemKey, keptInside, turnedTable, type Item, type TableChange } from "../model/room/items";
import type { PlanFeature, PlanTable, Point } from "../model/room/types";
import type { RoomLayout } from "./useRoomLayout";

const isSpot = (a: Point, b: Point) => a.x === b.x && a.y === b.y;
const pointOf = ({ x, y }: Point): Point => ({ x, y });

/**
 * Turning something near a wall pushes it into the room. It is turned about
 * the spot it had before the first turn, so a full circle brings it back
 * there; moving it in between starts afresh.
 */
export function useTurns({ room, positions }: RoomLayout) {
  const turns = useRef(new Map<string, { from: Point; to: Point }>());

  /** Turns an item that stands `at` this point, and remembers where that took it. */
  function turned<Change>(item: Item, at: Point, turn: (centre: Point) => Change): Change {
    const last = turns.current.get(itemKey(item));
    const from = last && isSpot(last.to, at) ? last.from : pointOf(at);
    const change = turn(from);
    turns.current.set(itemKey(item), { from, to: pointOf({ ...at, ...change }) });
    return change;
  }

  return {
    table(table: PlanTable, by: number): TableChange | null {
      const at = positions.get(table.id);
      return at ? turned({ type: "table", id: table.id }, at, (centre) => turnedTable(table, centre, by, room)) : null;
    },
    feature: (feature: PlanFeature, rotation: number): Partial<PlanFeature> =>
      turned({ type: "feature", id: feature.id }, feature, (centre) => keptInside(feature, { rotation }, room, centre)),
  };
}
