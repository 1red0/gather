import { getDb } from "@/server/db";
import { parseId, respond, respondWith, type RouteParams } from "@/server/http";
import { openAttachment } from "@/features/attachments/server/attachments";
import { receiveFile } from "@/features/attachments/server/upload";

/** The browser asks for files by address alone, so their wedding is in it. */
const namedIn = (request: Request) => ({ wedding: new URL(request.url).searchParams.get("wedding") });

/**
 * Download a file
 *
 * @operationId getAttachmentContent
 * @tag Receipts
 * @path idParams
 * @query fileQuery
 * @header openWeddingHeader
 * @response 200
 * @responseDescription The file.
 * @responseSet wedding,invalid
 * @add 403:errorAnswer:They may not do this with receipts.
 * @add 404:errorAnswer:No such file.
 * @openapi-override {"responses":{"200":{"content":{"image/jpeg":{},"image/png":{},"image/webp":{},"application/pdf":{},"application/msword":{},"application/vnd.openxmlformats-officedocument.wordprocessingml.document":{}}}}}
 */
export function GET(request: Request, { params }: RouteParams<"id">) {
  return respondWith(async () => openAttachment(await getDb(), parseId((await params).id)), namedIn(request));
}

/**
 * Send the file of a started upload
 *
 * Only on a server without a file store of its own; use the `upload_url` you were given.
 *
 * @operationId putAttachmentContent
 * @tag Receipts
 * @path idParams
 * @query fileQuery
 * @header openWeddingHeader
 * @response 200:ok:Done.
 * @responseSet wedding,invalid
 * @add 403:errorAnswer:They may not do this with receipts.
 * @add 404:errorAnswer:No upload is waiting for this file.
 * @add 413:errorAnswer:The file is larger than 8 MB.
 * @openapi-override {"requestBody":{"required":true,"content":{"application/octet-stream":{}}}}
 */
export function PUT(request: Request, { params }: RouteParams<"id">) {
  return respond(async () => {
    await receiveFile(await getDb(), parseId((await params).id), request);
    return { ok: true };
  }, namedIn(request));
}
