/** The change history, as a test reads it and takes changes back. */
import { at, call, ok } from "./api";
import { itemAt } from "@/shared/item-at";

export interface Change {
  id: number;
  summary: string;
  entity: string;
  entity_id: number | null;
}

/** The latest changes, newest first. */
export const history = async () => (await ok("history", "GET", { query: "limit=100" })) as unknown as Change[];
export const lastChange = async () => itemAt(await history(), 0);
export const undo = (id: number) => call("undo", "POST", at(id));
