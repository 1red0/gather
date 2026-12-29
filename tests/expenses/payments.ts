/**
 * Payments (#134): each keeps its own day, currency and that day's BNR rate,
 * and each item is priced in RON or EUR. What is left to pay stays fixed in
 * the item's currency, whatever the rate does later.
 */
import type { PlannerData } from "@/shared/domain/records";
import { itemAt } from "@/shared/item-at";
import { call } from "../support/api";

export type Attires = PlannerData["attires"];
export const add = async (body: Record<string, unknown>) =>
  (await call("attires", "POST", { body: { attire_type: "bride", description: "Rochie", ...body } }))
    .body as Attires[number];
export const edit = (id: number, body: Record<string, unknown>) =>
  call("attire", "PATCH", { params: { id: String(id) }, body });
export const read = async (id: number) =>
  (await call("attire", "GET", { params: { id: String(id) } })).body as Attires[number];
export const undoLatest = async () => {
  const entry = itemAt((await call("history", "GET")).body as Array<{ id: number }>, 0);
  return call("undo", "POST", { params: { id: String(entry.id) } });
};
