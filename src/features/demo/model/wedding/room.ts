/** The demo's room plan: what is in it and where the tables stand. */
import type { WeddingWriter } from "./writer";
import { itemAt } from "@/shared/item-at";

export function addRoom({ rows, add }: WeddingWriter): void {
  add("room_plan", { width: 22, length: 16 });
  add("room_features", { kind: "dance_floor", x: 11, y: 8, width: 6, length: 5 });
  add("room_features", { kind: "stage", x: 11, y: 14.3, width: 5, length: 2.6 });
  add("room_features", { kind: "bar", x: 19.6, y: 0.9, width: 4, length: 1 });
  add("room_features", { kind: "cake", x: 1.6, y: 14.4, width: 1.2, length: 1.2 });
  add("room_features", { kind: "entrance", x: 19, y: 15.8, width: 2, length: 0.4 });
  for (const [id, x, y] of [
    [1, 11, 1.9],
    [2, 5.2, 2.4],
    [3, 2.9, 6.3],
    [4, 19, 6.3],
    [5, 2.9, 10.6],
    [6, 19, 10.6],
    [7, 6.4, 13],
    [8, 15.8, 13],
  ] as const) {
    Object.assign(itemAt(rows.tables, id - 1), { plan_x: x, plan_y: y, plan_rotation: 0 });
  }
}
