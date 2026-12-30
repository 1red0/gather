/** The demo's room plan: the room, what is in it, and where the tables stand. */
import { plainText } from "@/shared/client/format";
import { itemAt } from "@/shared/item-at";

import { describeFeature, LISTS } from "./demo-lists";
import { change, get, newRow, put, type DemoStore, type Values } from "./store";
import { summarize } from "./tables";

export const room = ({ rows }: DemoStore) => ({
  width: itemAt(rows.room_plan, 0).width,
  length: itemAt(rows.room_plan, 0).length,
  saved: true,
  features: rows.room_features,
});

export function saveRoom(store: DemoStore, body: Values) {
  const change_id = change(store, {
    action: "update",
    summary: `Set the room size to ${plainText(body.width)} × ${plainText(body.length)} m`,
    refs: [["room_plan", 1]],
    work: () => Object.assign(itemAt(store.rows.room_plan, 0), body),
  });
  return { ...room(store), change_id };
}

interface TablePlace {
  id: number;
  x: number;
  y: number;
  rotation?: number;
  shape?: string | null;
}

interface PlacedTables {
  tables: TablePlace[];
  /** Placed too, unless they were already. */
  unplaced?: TablePlace[];
}

const placed = ({ x, y, rotation, shape }: TablePlace) => ({
  plan_x: x,
  plan_y: y,
  ...(rotation !== undefined && { plan_rotation: rotation }),
  ...(shape !== undefined && { plan_shape: shape }),
});

export function placeTables(store: DemoStore, { tables = [], unplaced = [] }: Partial<PlacedTables>) {
  const isLoose = ({ id }: TablePlace) => get(store, "tables", id).plan_x === null;
  const places = [...tables, ...unplaced.filter(isLoose)];
  const change_id = change(store, {
    action: "update",
    summary:
      tables.length === 1
        ? `Moved ${LISTS.tables.describe(get(store, "tables", itemAt(tables, 0).id))} on the room plan`
        : `Arranged ${places.length} tables on the room plan`,
    refs: places.map(({ id }) => ["tables", id]),
    work: () => places.forEach((one) => Object.assign(get(store, "tables", one.id), placed(one))),
  });
  const { width, length } = room(store);
  return {
    tables: places.map(({ id }) => summarize(store, get(store, "tables", id))),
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
  return { feature, change_id };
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
