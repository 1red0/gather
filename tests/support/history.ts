/** The change history, as a test reads it and takes changes back. */
import { at, call, ok } from "./api";
import { itemAt } from "@/shared/item-at";

export interface Change {
  id: number;
  summary: string;
  entity: string;
  entity_id: number | null;
}

/** The latest changes, newest first, narrowed to what is asked for. */
export const history = async (asked: Record<string, string> = {}) =>
  (await ok("history", "GET", {
    query: String(new URLSearchParams({ limit: "100", ...asked })),
  })) as unknown as Change[];
export const lastChange = async () => itemAt(await history(), 0);
export const undo = (id: number) => call("undo", "POST", at(id));
