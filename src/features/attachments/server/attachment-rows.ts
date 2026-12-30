import type { Kysely } from "kysely";

import type { RowRef } from "@/server/audit/snapshots";
import type { Database } from "@/server/db/types";
import type { PaidTable } from "@/shared/domain/enums";

/*
 * What happens to receipts when the expense or payment they belong to is
 * deleted: they are marked as removed in the same change, so undoing it
 * brings them back too.
 */

type Executor = Kysely<Database>;

const attached = (db: Executor, table: PaidTable, itemId: number) =>
  db
    .selectFrom("attachments")
    .where("item_table", "=", table)
    .where("item_id", "=", itemId)
    .where("removed_at", "is", null);

/** The history references of an item's files, its payments' included. */
export async function attachmentRefs(db: Executor, table: PaidTable, itemId: number): Promise<RowRef[]> {
  const rows = await attached(db, table, itemId).select("id").execute();
  return rows.map(({ id }) => ({ table: "attachments", id }));
}

/** Removes the files of a deleted item, or only those of some of its payments; answers how many there were. */
export async function detachFiles(
  db: Executor,
  table: PaidTable,
  itemId: number,
  paymentIds?: number[],
): Promise<number> {
  let query = db
    .updateTable("attachments")
    .set({ removed_at: Date.now() })
    .where("item_table", "=", table)
    .where("item_id", "=", itemId)
    .where("removed_at", "is", null);
  if (paymentIds) query = query.where("payment_id", "in", paymentIds);
  const { numUpdatedRows } = await query.executeTakeFirst();
  return Number(numUpdatedRows);
}
