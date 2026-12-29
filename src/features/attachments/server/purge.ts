import type { FileStore } from "@/server/file-store";
import { reportError } from "@/server/monitoring";

import type { Executor } from "./file-rows";
import { everyCopy } from "./wedding-files";

/** How long the file of a removed attachment stays, for Undo. */
export const KEEP_REMOVED_MS = 30 * 24 * 60 * 60 * 1000;

/** When space runs out, removed files go sooner; not ones removed (or being uploaded) within this time. */
export const KEEP_REMOVED_WHEN_FULL_MS = 60 * 60 * 1000;

/**
 * Deletes for good what was removed before `cutoff`. The files go first: if the
 * store refuses, their rows stay, so the next clean-up tries again.
 */
export async function purgeRemoved(db: Executor, store: FileStore, cutoff: number): Promise<void> {
  const old = await db
    .selectFrom("attachments")
    .select(["id", "storage_key"])
    .where("removed_at", "<", cutoff)
    .execute();
  if (!old.length) return;
  try {
    await store.remove(everyCopy(old.map((row) => row.storage_key)));
  } catch (error) {
    reportError("Could not delete old receipt files", error);
    return;
  }
  await db
    .deleteFrom("attachments")
    .where(
      "id",
      "in",
      old.map((row) => row.id),
    )
    .execute();
}
