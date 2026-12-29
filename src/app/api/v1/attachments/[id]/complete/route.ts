import { getDb } from "@/server/db";
import { parseId, respond, type RouteParams } from "@/server/http";
import { finishUpload } from "@/features/attachments/server/attachments";

/**
 * Attach an uploaded file
 *
 * @operationId completeUpload
 * @tag Receipts
 * @path idParams
 * @header openWeddingHeader
 * @response 200:attachment:Done.
 * @responseSet wedding,invalid
 * @add 403:errorAnswer:They may not do this with receipts.
 * @add 404:errorAnswer:No such file.
 * @add 409:errorAnswer:The file did not arrive.
 */
export function POST(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => finishUpload(await getDb(), parseId((await params).id)));
}
