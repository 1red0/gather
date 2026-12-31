import { currentActor } from "../actor";
import { hidesMoney } from "../budget-access";
import type { Readable } from "./history";

/** What of the history the person who asks may read about. */
export const mayRead = (): Readable => ({
  receipts: (currentActor().receipts ?? "none") !== "none",
  budget: !hidesMoney(),
});
