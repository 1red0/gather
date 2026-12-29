import { audited } from "@/server/audit/record";
import { getFileStore } from "@/server/file-store";
import { reportError } from "@/server/monitoring";
import type { Attachment } from "@/shared/domain/attachments";
import type { PaidTable } from "@/shared/domain/enums";
import { HttpError } from "@/shared/errors";

import { describeOwner, type Executor, findRow, notFound, toApi } from "./file-rows";
import { requireReceipts } from "./receipts-access";
import { isWaiting } from "./upload";
import { everyCopy } from "./wedding-files";

/** Every attached file, or those of one item, oldest first. */
export async function listAttachments(db: Executor, item?: { table: PaidTable; id: number }): Promise<Attachment[]> {
  requireReceipts("see");
  let query = db.selectFrom("attachments").selectAll().where("removed_at", "is", null);
  if (item) query = query.where("item_table", "=", item.table).where("item_id", "=", item.id);
  return (await query.orderBy("id").execute()).map(toApi);
}

/** Removes a file. `change_id` is the history entry to undo it by. */
export async function removeAttachment(db: Executor, id: number): Promise<{ ok: true; change_id: number | null }> {
  requireReceipts("manage");
  return db.transaction().execute(async (trx) => {
    const row = await findRow(trx, id);
    if (row.removed_at != null) throw notFound();
    const owner = await describeOwner(trx, row);
    let change_id: number | null = null;
    await audited(
      trx,
      {
        action: "delete",
        entity: "attachments",
        refs: [{ table: "attachments", id }],
        onRecorded: (entry) => (change_id = entry),
      },
      async () => {
        await trx.updateTable("attachments").set({ removed_at: Date.now() }).where("id", "=", id).execute();
        return { result: null, summary: `Removed file "${row.file_name}" from ${owner}` };
      },
    );
    return { ok: true, change_id };
  });
}

/**
 * Deletes a file, attached or removed earlier, from the store too. Nothing
 * brings it back; the history only keeps that it happened.
 */
export async function deletePermanently(db: Executor, id: number): Promise<{ ok: true; change_id: null }> {
  requireReceipts("manage");
  const row = await findRow(db, id);
  if (isWaiting(row)) throw notFound();
  const owner = await describeOwner(db, row);
  // The file first: nobody is told it is gone while the store still has it.
  // Trying again is safe, the store doesn't mind a file that is already gone.
  try {
    await getFileStore().remove(everyCopy([row.storage_key]));
  } catch (error) {
    reportError("Could not delete a receipt file", error);
    throw new HttpError(502, "The file could not be deleted from the storage. Try again.");
  }
  await db.transaction().execute((trx) =>
    audited(trx, { action: "delete", entity: "attachments", refs: [{ table: "attachments", id }] }, async () => {
      await trx.deleteFrom("attachments").where("id", "=", id).execute();
      return { result: null, summary: `Permanently deleted file "${row.file_name}" from ${owner}` };
    }),
  );
  return { ok: true, change_id: null };
}

/** The file itself, to show in the browser (photos, PDFs) or save (Word documents). */
export async function openAttachment(db: Executor, id: number): Promise<Response> {
  requireReceipts("see");
  const row = await findRow(db, id);
  if (row.removed_at != null) throw notFound();
  const file = await getFileStore().read(row.storage_key);
  if (!file) throw notFound();
  const shown = row.content_type === "application/pdf" || row.content_type.startsWith("image/");
  return new Response(file.stream, {
    headers: {
      "Content-Type": row.content_type,
      "Content-Length": String(file.size),
      "Content-Disposition": `${shown ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(row.file_name).replace(/['()*]/g, (char) => `%${char.charCodeAt(0).toString(16)}`)}`,
      "Cache-Control": "private, no-store",
    },
  });
}
