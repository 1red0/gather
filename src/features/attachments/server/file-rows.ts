import type { Kysely, Selectable } from "kysely";

import { PAID_RESOURCES } from "@/features/records/server/resources";
import type { AttachmentsTable } from "@/server/db/tables/expenses";
import type { Database } from "@/server/db/types";
import type { Attachment, AttachmentType } from "@/shared/domain/attachments";
import type { PaidTable } from "@/shared/domain/enums";
import { HttpError } from "@/shared/errors";

/*
 * Receipts, contracts and photos kept with an expense or one of its payments.
 *
 * Adding one takes three steps, because a file can be bigger than a Vercel
 * function accepts: startUpload() checks it and says where to send it, the
 * browser sends it straight to the store, and finishUpload() checks what
 * arrived and attaches it. Removing one only marks it (`removed_at`), so Undo
 * works; the file itself is deleted KEEP_REMOVED_MS later. The other choice,
 * deletePermanently(), deletes it from the store at once.
 */

export type Executor = Kysely<Database>;

export type Row = Selectable<AttachmentsTable>;

export const toApi = (row: Row): Attachment => ({
  id: row.id,
  item_table: row.item_table,
  item_id: row.item_id,
  payment_id: row.payment_id,
  file_name: row.file_name,
  content_type: row.content_type as AttachmentType,
  size: row.size,
  created_at: Number(row.created_at),
});

export const notFound = () => new HttpError(404, "File not found");

export async function findRow(db: Executor, id: number): Promise<Row> {
  const row = await db.selectFrom("attachments").selectAll().where("id", "=", id).executeTakeFirst();
  if (!row) throw notFound();
  return row;
}

/** The item (and payment) a file belongs to must exist. Returns the item's name for the history. */
export async function describeOwner(
  db: Executor,
  owner: { item_table: PaidTable; item_id: number; payment_id?: number | null },
): Promise<string> {
  const resource = PAID_RESOURCES[owner.item_table];
  const item = await db.selectFrom(owner.item_table).selectAll().where("id", "=", owner.item_id).executeTakeFirst();
  if (!item) throw new HttpError(404, `${resource.label} not found`);
  if (owner.payment_id != null) {
    const payment = await db
      .selectFrom("payments")
      .select("id")
      .where("id", "=", owner.payment_id)
      .where("item_table", "=", owner.item_table)
      .where("item_id", "=", owner.item_id)
      .executeTakeFirst();
    if (!payment) throw new HttpError(404, "Payment not found");
  }
  return resource.describe(item);
}
