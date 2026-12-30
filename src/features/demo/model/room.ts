/** The demo's room plan: the room, what is in it, and where the tables stand. */
import { movedByResize } from "@/features/seating/model/room/resize";
import type { Room } from "@/features/seating/model/room/types";
import { plainText } from "@/shared/client/format";
import { itemAt } from "@/shared/item-at";

import { describeFeature, LISTS } from "./demo-lists";
import { change, get, newRow, put, type DemoStore, type Ref, type Values } from "./store";
import { summarize } from "./tables";

export const room = ({ rows }: DemoStore) => ({
  width: itemAt(rows.room_plan, 0).width,
  length: itemAt(rows.room_plan, 0).length,
  saved: true,
  features: rows.room_features,
});

export function saveRoom(store: DemoStore, { width = 0, length = 0 }: Partial<Room>) {
  const size = { width, length };
  const { rows } = store;
  const moved = movedByResize({ features: rows.room_features, tables: rows.tables }, room(store), size);
  const change_id = change(store, {
    action: "update",
    summary: `Set the room size to ${plainText(width)} × ${plainText(length)} m`,
    refs: [
      ["room_plan", 1],
      ...moved.features.map(({ id }): Ref => ["room_features", id]),
      ...moved.tables.map(({ id }): Ref => ["tables", id]),
    ],
    work: () => {
      Object.assign(itemAt(rows.room_plan, 0), size);
      for (const { id, x, y } of moved.features) Object.assign(get(store, "room_features", id), { x, y });
      for (const one of moved.tables) Object.assign(get(store, "tables", one.id), placed(one));
    },
  });
  return { ...room(store), change_id };
}

interface TablePlace {
  id: number;
  x: number;
  y: number;
  rotation?: number;
  shape?: string | null;
  locked?: boolean;
}

interface PlacedTables {
  tables: TablePlace[];
  /** Placed too, unless they were already. */
  unplaced?: TablePlace[];
  /** Taken off the plan. */
  off?: number[];
}

const placed = ({ x, y, rotation, shape, locked }: TablePlace) => ({
  plan_x: x,
  plan_y: y,
  ...(rotation !== undefined && { plan_rotation: rotation }),
  ...(shape !== undefined && { plan_shape: shape }),
  ...(locked !== undefined && { plan_locked: locked }),
});

/** What happened to one table, in the words of the history. */
function placedOne(store: DemoStore, { id, locked }: TablePlace): string {
  const verbs = { true: "Locked", false: "Unlocked", undefined: "Moved" };
  return `${verbs[`${locked}`]} ${LISTS.tables.describe(get(store, "tables", id))} on the room plan`;
}

export function placeTables(store: DemoStore, { tables = [], unplaced = [], off = [] }: Partial<PlacedTables>) {
  const isLoose = ({ id }: TablePlace) => get(store, "tables", id).plan_x === null;
  const places = [...tables, ...unplaced.filter(isLoose)];
  const change_id = change(store, {
    action: "update",
    summary:
      tables.length === 1 ? placedOne(store, itemAt(tables, 0)) : `Arranged ${places.length} tables on the room plan`,
    refs: [...places.map(({ id }) => id), ...off].map((id) => ["tables", id]),
    work: () => {
      for (const one of places) Object.assign(get(store, "tables", one.id), placed(one));
      for (const id of off) Object.assign(get(store, "tables", id), { plan_x: null, plan_y: null });
    },
  });
  const { width, length } = room(store);
  return {
    tables: [...places.map(({ id }) => id), ...off].map((id) => summarize(store, get(store, "tables", id))),
    room: { width, length },
    change_id,
  };
}

export function addFeature(store: DemoStore, body: Values) {
  const feature = newRow(store, "room_features", body);
  const change_id = change(store, {
    action: "create",
    summary: `Added ${describeFeature(feature)}`,
    refs: [["room_features", feature.id]],
    work: () => put(store, ["room_features", feature.id], feature),
  });
  const { width, length } = room(store);
  return { feature, room: { width, length }, change_id };
}

export function editFeature(store: DemoStore, id: number, body: Values) {
  const feature = get(store, "room_features", id);
  const moved = Object.keys(body).every((field) => field === "x" || field === "y");
  const change_id = change(store, {
    action: "update",
    summary: `${moved ? "Moved" : "Edited"} ${describeFeature(feature)}`,
    refs: [["room_features", id]],
    work: () => Object.assign(feature, body),
  });
  return { feature, change_id };
}

export function deleteFeature(store: DemoStore, id: number) {
  const change_id = change(store, {
    action: "delete",
    summary: `Deleted ${describeFeature(get(store, "room_features", id))}`,
    refs: [["room_features", id]],
    work: () => put(store, ["room_features", id], null),
  });
  return { ok: true, change_id };
}
