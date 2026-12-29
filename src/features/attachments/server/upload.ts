import { randomUUID } from "node:crypto";

import { currentActor, currentEventId } from "@/server/actor";
import { audited } from "@/server/audit/record";
import { acrossEvents } from "@/server/db/event-scope";
import { firstBytes, getFileStore } from "@/server/file-store";
import {
  type Attachment,
  ATTACHMENT_TYPES,
  type AttachmentType,
  MAX_ATTACHMENT_BYTES,
} from "@/shared/domain/attachments";
import type { AttachmentInput } from "@/shared/domain/schemas/payments";
import { HttpError } from "@/shared/errors";

import { describeOwner, type Executor, findRow, notFound, type Row, toApi } from "./file-rows";
import { LOOKS_LIKE } from "./file-types";
import { KEEP_REMOVED_MS, KEEP_REMOVED_WHEN_FULL_MS, purgeRemoved } from "./purge";
import { requireReceipts } from "./receipts-access";
import { whyFull } from "./storage";
import { weddingFolder } from "./wedding-files";

/** Notes a file about to be uploaded and says where to send it. It isn't attached until finishUpload(). */
export async function startUpload(db: Executor, input: AttachmentInput): Promise<{ id: number; upload_url: string }> {
  requireReceipts("manage");
  await describeOwner(db, input);
  const store = getFileStore();
  const now = Date.now();
  await purgeRemoved(acrossEvents(db), store, now - KEEP_REMOVED_MS);
  if (await whyFull(db, input.size)) {
    // Only this wedding's: another one's keep their 30 days.
    await purgeRemoved(db, store, now - KEEP_REMOVED_WHEN_FULL_MS);
    const problem = await whyFull(db, input.size);
    if (problem) throw new HttpError(409, problem);
  }
  const wedding = await db
    .selectFrom("events")
    .select(["id", "created_at"])
    .where("id", "=", currentEventId())
    .executeTakeFirstOrThrow();
  const storage_key = `${weddingFolder(wedding)}${randomUUID()}.${ATTACHMENT_TYPES[input.content_type]}`;
  const url = await store.uploadUrl(storage_key, input.content_type, MAX_ATTACHMENT_BYTES);
  const { id } = await db
    .insertInto("attachments")
    .values({
      ...input,
      payment_id: input.payment_id ?? null,
      storage_key,
      uploaded_by: currentActor().userId,
      created_at: now,
      removed_at: now,
    })
    .returning("id")
    .executeTakeFirstOrThrow();
  return { id, upload_url: url ?? `/api/v1/attachments/${id}/content` };
}

/** Noted by startUpload() but not attached yet. */
export const isWaiting = (row: Row) => row.removed_at != null && Number(row.removed_at) === Number(row.created_at);

/** Takes the file itself when there is no Blob store to send it to (development, tests). */
export async function receiveFile(db: Executor, id: number, request: Request): Promise<void> {
  requireReceipts("manage");
  const row = await findRow(db, id);
  const store = getFileStore();
  if (!isWaiting(row) || (await store.uploadUrl(row.storage_key, row.content_type, MAX_ATTACHMENT_BYTES)) !== null)
    throw notFound();
  const tooLarge = () => new HttpError(413, "The file is larger than 8 MB");
  if (Number(request.headers.get("content-length") ?? 0) > MAX_ATTACHMENT_BYTES) throw tooLarge();
  const bytes = new Uint8Array(await request.arrayBuffer());
  if (bytes.length > MAX_ATTACHMENT_BYTES) throw tooLarge();
  await store.put(row.storage_key, bytes, row.content_type);
}

/** Why a file that arrived can't be kept; null when it can. */
function problemWith(row: Row, size: number, start: Uint8Array): string | null {
  if (!LOOKS_LIKE[row.content_type as AttachmentType](start))
    return "This isn't a photo, PDF or Word document the app can keep";
  return size > MAX_ATTACHMENT_BYTES ? "The file is larger than 8 MB" : null;
}

/** Attaches an uploaded file, once what arrived is what was announced. */
export async function finishUpload(db: Executor, id: number): Promise<Attachment> {
  requireReceipts("manage");
  const row = await findRow(db, id);
  if (row.removed_at == null) return toApi(row); // Asked twice.
  if (!isWaiting(row)) throw notFound();
  const store = getFileStore();
  const file = await store.read(row.storage_key);
  if (!file) throw new HttpError(409, "The file did not arrive. Try again.");
  const problem = problemWith(row, file.size, await firstBytes(file.stream, 16));
  if (problem) {
    await db.deleteFrom("attachments").where("id", "=", id).execute();
    await store.remove([row.storage_key]);
    throw new HttpError(422, problem);
  }
  return db.transaction().execute(async (trx) => {
    const owner = await describeOwner(trx, row);
    return audited(trx, { action: "create", entity: "attachments", refs: [{ table: "attachments", id }] }, async () => {
      const attached = await trx
        .updateTable("attachments")
        .set({ removed_at: null, size: file.size })
        .where("id", "=", id)
        .returningAll()
        .executeTakeFirstOrThrow();
      return { result: toApi(attached), summary: `Added file "${row.file_name}" to ${owner}` };
    });
  });
}
