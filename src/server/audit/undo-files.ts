import { HttpError } from "@/shared/errors";

import { type AuditedTable, type Executor, refKey, type RowRef, snapshot, type Snapshot } from "./snapshots";

/*
 * Keeps receipts in step with an undo: a file never stays without the expense
 * or payment it belongs to.
 */

/** The item, and the payment if it has one, that a file belongs to. */
const ownersOf = (file: { item_table: string; item_id: number; payment_id: number | null }): RowRef[] => [
  { table: file.item_table as AuditedTable, id: file.item_id },
  ...(file.payment_id == null ? [] : [{ table: "payments" as const, id: file.payment_id }]),
];

/** Marks as removed the files of expenses and payments that are gone; returns those files as they were before. */
export async function removeFilesOf(db: Executor, removed: RowRef[]): Promise<Snapshot[]> {
  if (!removed.length) return [];
  const gone = new Set(removed.map(refKey));
  const files = await db
    .selectFrom("attachments")
    .select(["id", "item_table", "item_id", "payment_id"])
    .where("removed_at", "is", null)
    .execute();
  const ids = files.filter((file) => ownersOf(file).some((owner) => gone.has(refKey(owner)))).map(({ id }) => id);
  if (!ids.length) return [];
  const before = await snapshot(
    db,
    ids.map((id) => ({ table: "attachments", id })),
  );
  await db.updateTable("attachments").set({ removed_at: Date.now() }).where("id", "in", ids).execute();
  return before;
}

/** Throws when one of these files was brought back and the expense or payment it belongs to is gone. */
export async function refuseHomelessFiles(db: Executor, restored: RowRef[]): Promise<void> {
  for (const { id } of restored) {
    const file = await db
      .selectFrom("attachments")
      .selectAll()
      .where("id", "=", id)
      .where("removed_at", "is", null)
      .executeTakeFirst();
    const owners = file ? await snapshot(db, ownersOf(file)) : [];
    if (owners.some((owner) => !owner.row))
      throw new HttpError(409, "What this file belonged to was deleted. Bring that back first.");
  }
}
