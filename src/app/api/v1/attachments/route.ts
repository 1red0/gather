import { getDb } from "@/server/db";
import { PAID_TABLES } from "@/shared/domain/enums";
import { attachmentSchema } from "@/shared/domain/schemas/payments";
import { parseEnum, parseId, readJson, respond } from "@/server/http";
import { listAttachments } from "@/features/attachments/server/attachments";
import { startUpload } from "@/features/attachments/server/upload";
import { moveOldFilesOnce } from "@/features/attachments/server/wedding-files";

/**
 * List receipts, contracts and photos
 *
 * All of them, or those of one expense with both `item_table` and `item_id`.
 *
 * @operationId listAttachments
 * @tag Receipts
 * @query attachmentsQuery
 * @header openWeddingHeader
 * @response 200:attachment[]:Done.
 * @responseSet wedding,invalid
 * @add 403:errorAnswer:They may not do this with receipts.
 */
export function GET(request: Request) {
  return respond(async () => {
    const params = new URL(request.url).searchParams;
    const table = params.get("item_table");
    const id = params.get("item_id");
    const item =
      table === null && id === null
        ? undefined
        : { table: parseEnum(table ?? "", PAID_TABLES, "item_table"), id: parseId(id ?? "", "item_id") };
    const db = await getDb();
    const files = await listAttachments(db, item);
    moveOldFilesOnce(db);
    return files;
  });
}

/**
 * Start uploading a file
 *
 * `PUT` the file to the `upload_url` of the answer, then complete it. Until then it isn't attached.
 *
 * @operationId startUpload
 * @tag Receipts
 * @header openWeddingHeader
 * @body attachmentSchema required
 * @response 200:startedUpload:Done.
 * @responseSet wedding,invalid
 * @add 403:errorAnswer:They may not do this with receipts.
 * @add 404:errorAnswer:No such expense or payment.
 * @add 409:errorAnswer:The storage is full.
 */
export function POST(request: Request) {
  return respond(async () => startUpload(await getDb(), await readJson(request, attachmentSchema)));
}
