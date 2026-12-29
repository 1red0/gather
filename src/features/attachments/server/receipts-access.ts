import { currentActor } from "@/server/actor";
import { HttpError } from "@/shared/errors";

import type { Executor } from "./file-rows";

export const NO_RECEIPT_ACCESS = "This account can't see receipts";

export const NO_RECEIPT_CHANGES = "This account can't add or remove receipts";

/** Throws 403 unless the signed-in member has this permission in the open wedding. The one place receipts are guarded. */
export function requireReceipts(need: "see" | "manage"): void {
  const { receipts = "none" } = currentActor();
  if (receipts === "none") throw new HttpError(403, NO_RECEIPT_ACCESS);
  if (need === "manage" && receipts !== "manage") throw new HttpError(403, NO_RECEIPT_CHANGES);
}

/** Undoing that a receipt was added or removed takes the same permission as doing it. */
export async function requireReceiptsForUndo(db: Executor, entryId: number): Promise<void> {
  const entry = await db.selectFrom("audit_log").select("entity").where("id", "=", entryId).executeTakeFirst();
  if (entry?.entity === "attachments") requireReceipts("manage");
}
