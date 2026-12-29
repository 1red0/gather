import { refuse } from "@/shared/errors";
import { currentActor } from "@/server/actor";

import type { Executor } from "./file-rows";

/** Throws 403 unless the signed-in member has this permission in the open wedding. The one place receipts are guarded. */
export function requireReceipts(need: "see" | "manage"): void {
  const { receipts = "none" } = currentActor();
  if (receipts === "none") throw refuse(403, "noReceiptAccess");
  if (need === "manage" && receipts !== "manage") throw refuse(403, "noReceiptChanges");
}

/** Undoing that a receipt was added or removed takes the same permission as doing it. */
export async function requireReceiptsForUndo(db: Executor, entryId: number): Promise<void> {
  const entry = await db.selectFrom("audit_log").select("entity").where("id", "=", entryId).executeTakeFirst();
  if (entry?.entity === "attachments") requireReceipts("manage");
}
