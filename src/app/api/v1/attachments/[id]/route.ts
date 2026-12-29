import { getDb } from "@/server/db";
import { parseId, respond, type RouteParams } from "@/server/http";
import { deletePermanently, removeAttachment } from "@/features/attachments/server/attachments";

/**
 * Remove a file
 *
 * It can be brought back for 30 days, unless `permanently` is true.
 *
 * @operationId deleteAttachment
 * @tag Receipts
 * @path idParams
 * @query deletionQuery
 * @header openWeddingHeader
 * @response 200:okWithChange:Done.
 * @responseSet wedding,invalid
 * @add 403:errorAnswer:They may not do this with receipts.
 * @add 404:errorAnswer:No such file.
 * @add 502:errorAnswer:The storage didn't delete the file.
 */
export function DELETE(request: Request, { params }: RouteParams<"id">) {
  return respond(async () => {
    const remove =
      new URL(request.url).searchParams.get("permanently") === "true" ? deletePermanently : removeAttachment;
    return remove(await getDb(), parseId((await params).id));
  });
}
