import { randomUUID } from "node:crypto";

import type { Kysely, Selectable } from "kysely";

import { audited, currentActor } from "@/lib/audit";
import type { AttachmentsTable, Database } from "@/lib/db/types";
import { ATTACHMENT_TYPES, MAX_ATTACHMENT_BYTES, type Attachment, type AttachmentType } from "@/lib/domain/attachments";
import type { PaidTable, ReceiptAccess } from "@/lib/domain/enums";
import { receiptsOf } from "@/lib/domain/members";
import type { AttachmentInput } from "@/lib/domain/schemas";
import { HttpError } from "@/lib/errors";
import { firstBytes, getFileStore, type FileStore } from "@/lib/file-store";

import { PAID_RESOURCES } from "./simple-resource";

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

type Executor = Kysely<Database>;
type Row = Selectable<AttachmentsTable>;

/** How long the file of a removed attachment stays, for Undo. */
export const KEEP_REMOVED_MS = 30 * 24 * 60 * 60 * 1000;
/** When space runs out, removed files go sooner; not ones removed (or being uploaded) within this time. */
const KEEP_REMOVED_WHEN_FULL_MS = 60 * 60 * 1000;

/** A little under Vercel Blob's free 1 GB. */
const DEFAULT_CAP_MB = 900;
const capBytes = () => (Number(process.env.ATTACHMENTS_MAX_TOTAL_MB) || DEFAULT_CAP_MB) * 1024 * 1024;

export const NO_RECEIPT_ACCESS = "This account can't see receipts";
export const NO_RECEIPT_CHANGES = "This account can't add or remove receipts";

/** What an account may do with receipts. A view-only account can at most see them. */
export async function receiptAccess(db: Executor, userId: number | null): Promise<ReceiptAccess> {
  if (userId === null) return "none";
  const user = await db.selectFrom("users").select(["receipts", "role"]).where("id", "=", userId).executeTakeFirst();
  if (!user) return "none";
  return receiptsOf(user);
}

/** Throws 403 unless the signed-in account has this permission. The one place receipts are guarded. */
export async function requireReceipts(db: Executor, need: "see" | "manage"): Promise<void> {
  const access = await receiptAccess(db, currentActor().userId);
  if (access === "none") throw new HttpError(403, NO_RECEIPT_ACCESS);
  if (need === "manage" && access !== "manage") throw new HttpError(403, NO_RECEIPT_CHANGES);
}

/** Undoing that a receipt was added or removed takes the same permission as doing it. */
export async function requireReceiptsForUndo(db: Executor, entryId: number): Promise<void> {
  const entry = await db.selectFrom("audit_log").select("entity").where("id", "=", entryId).executeTakeFirst();
  if (entry?.entity === "attachments") await requireReceipts(db, "manage");
}

const toApi = (row: Row): Attachment => ({
  id: row.id,
  item_table: row.item_table,
  item_id: row.item_id,
  payment_id: row.payment_id,
  file_name: row.file_name,
  content_type: row.content_type as AttachmentType,
  size: row.size,
  created_at: Number(row.created_at),
});

/** Every attached file, or those of one item, oldest first. */
export async function listAttachments(db: Executor, item?: { table: PaidTable; id: number }): Promise<Attachment[]> {
  await requireReceipts(db, "see");
  let query = db.selectFrom("attachments").selectAll().where("removed_at", "is", null);
  if (item) query = query.where("item_table", "=", item.table).where("item_id", "=", item.id);
  return (await query.orderBy("id").execute()).map(toApi);
}

const notFound = () => new HttpError(404, "File not found");

async function findRow(db: Executor, id: number): Promise<Row> {
  const row = await db.selectFrom("attachments").selectAll().where("id", "=", id).executeTakeFirst();
  if (!row) throw notFound();
  return row;
}

/** The item (and payment) a file belongs to must exist. Returns the item's name for the history. */
async function describeOwner(db: Executor, owner: { item_table: PaidTable; item_id: number; payment_id?: number | null }): Promise<string> {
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

/**
 * Deletes for good what was removed before `cutoff`. The files go first: if the
 * store refuses, their rows stay, so the next clean-up tries again.
 */
export async function purgeRemoved(db: Executor, store: FileStore, cutoff: number): Promise<void> {
  const old = await db.selectFrom("attachments").select(["id", "storage_key"]).where("removed_at", "<", cutoff).execute();
  if (!old.length) return;
  try {
    await store.remove(old.map((row) => row.storage_key));
  } catch (error) {
    console.error("Could not delete old receipt files:", error);
    return;
  }
  await db.deleteFrom("attachments").where("id", "in", old.map((row) => row.id)).execute();
}

/** Bytes in the store: removed files count until they are deleted for good. */
async function usedBytes(db: Executor): Promise<number> {
  const row = await db.selectFrom("attachments").select((eb) => eb.fn.sum("size").as("total")).executeTakeFirst();
  return Number(row?.total ?? 0);
}

/** Notes a file about to be uploaded and says where to send it. It isn't attached until finishUpload(). */
export async function startUpload(db: Executor, input: AttachmentInput): Promise<{ id: number; upload_url: string }> {
  await requireReceipts(db, "manage");
  await describeOwner(db, input);
  const store = getFileStore();
  const now = Date.now();
  await purgeRemoved(db, store, now - KEEP_REMOVED_MS);
  const isFull = async () => (await usedBytes(db)) + input.size > capBytes();
  if (await isFull()) {
    await purgeRemoved(db, store, now - KEEP_REMOVED_WHEN_FULL_MS);
    if (await isFull()) throw new HttpError(409, "The storage for receipts is full. Remove files you no longer need, then try again.");
  }
  const storage_key = `receipts/${randomUUID()}.${ATTACHMENT_TYPES[input.content_type]}`;
  const url = await store.uploadUrl(storage_key, input.content_type, MAX_ATTACHMENT_BYTES);
  const { id } = await db
    .insertInto("attachments")
    .values({ ...input, payment_id: input.payment_id ?? null, storage_key, uploaded_by: currentActor().userId, created_at: now, removed_at: now })
    .returning("id")
    .executeTakeFirstOrThrow();
  return { id, upload_url: url ?? `/api/v1/attachments/${id}/content` };
}

/** Noted by startUpload() but not attached yet. */
const isWaiting = (row: Row) => row.removed_at != null && Number(row.removed_at) === Number(row.created_at);

/** Takes the file itself when there is no Blob store to send it to (development, tests). */
export async function receiveFile(db: Executor, id: number, request: Request): Promise<void> {
  await requireReceipts(db, "manage");
  const row = await findRow(db, id);
  const store = getFileStore();
  if (!isWaiting(row) || (await store.uploadUrl(row.storage_key, row.content_type, MAX_ATTACHMENT_BYTES)) !== null) throw notFound();
  const tooLarge = () => new HttpError(413, "The file is larger than 8 MB");
  if (Number(request.headers.get("content-length") ?? 0) > MAX_ATTACHMENT_BYTES) throw tooLarge();
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > MAX_ATTACHMENT_BYTES) throw tooLarge();
  await store.put(row.storage_key, bytes, row.content_type);
}

const startsWith = (bytes: Uint8Array, signature: number[], at = 0) => signature.every((byte, index) => bytes[at + index] === byte);
const ascii = (text: string) => [...text].map((char) => char.charCodeAt(0));

/** Whether a file's first bytes are those of the type it claims to be. */
const LOOKS_LIKE: Record<AttachmentType, (bytes: Uint8Array) => boolean> = {
  "image/jpeg": (bytes) => startsWith(bytes, [0xff, 0xd8, 0xff]),
  "image/png": (bytes) => startsWith(bytes, [0x89, 0x50, 0x4e, 0x47]),
  "image/webp": (bytes) => startsWith(bytes, ascii("RIFF")) && startsWith(bytes, ascii("WEBP"), 8),
  "application/pdf": (bytes) => startsWith(bytes, ascii("%PDF-")),
  "application/msword": (bytes) => startsWith(bytes, [0xd0, 0xcf, 0x11, 0xe0]),
  // A .docx is a zip file.
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document": (bytes) => startsWith(bytes, [0x50, 0x4b, 0x03, 0x04]),
};

/** Attaches an uploaded file, once what arrived is what was announced. */
export async function finishUpload(db: Executor, id: number): Promise<Attachment> {
  await requireReceipts(db, "manage");
  const row = await findRow(db, id);
  if (row.removed_at == null) return toApi(row); // Asked twice.
  if (!isWaiting(row)) throw notFound();
  const store = getFileStore();
  const file = await store.read(row.storage_key);
  if (!file) throw new HttpError(409, "The file did not arrive. Try again.");
  const start = await firstBytes(file.stream, 16);
  const problem = !LOOKS_LIKE[row.content_type as AttachmentType](start)
    ? "This isn't a photo, PDF or Word document the app can keep"
    : file.size > MAX_ATTACHMENT_BYTES
      ? "The file is larger than 8 MB"
      : null;
  if (problem) {
    await db.deleteFrom("attachments").where("id", "=", id).execute();
    await store.remove([row.storage_key]);
    throw new HttpError(422, problem);
  }
  return db.transaction().execute(async (trx) => {
    const owner = await describeOwner(trx, row);
    return audited(trx, { action: "create", entity: "attachments", refs: [{ table: "attachments", id }] }, async () => {
      const attached = await trx.updateTable("attachments").set({ removed_at: null, size: file.size }).where("id", "=", id).returningAll().executeTakeFirstOrThrow();
      return { result: toApi(attached), summary: `Added file "${row.file_name}" to ${owner}` };
    });
  });
}

/** Removes a file. `change_id` is the history entry to undo it by. */
export async function removeAttachment(db: Executor, id: number): Promise<{ ok: true; change_id: number | null }> {
  await requireReceipts(db, "manage");
  return db.transaction().execute(async (trx) => {
    const row = await findRow(trx, id);
    if (row.removed_at != null) throw notFound();
    const owner = await describeOwner(trx, row);
    let change_id: number | null = null;
    await audited(
      trx,
      { action: "delete", entity: "attachments", refs: [{ table: "attachments", id }], onRecorded: (entry) => (change_id = entry) },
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
  await requireReceipts(db, "manage");
  const row = await findRow(db, id);
  if (isWaiting(row)) throw notFound();
  const owner = await describeOwner(db, row);
  // The file first: nobody is told it is gone while the store still has it.
  // Trying again is safe, the store doesn't mind a file that is already gone.
  try {
    await getFileStore().remove([row.storage_key]);
  } catch (error) {
    console.error("Could not delete a receipt file:", error);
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
  await requireReceipts(db, "see");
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

