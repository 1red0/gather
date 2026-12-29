import { getDb } from "@/server/db";
import { parseId, respond, type RouteParams } from "@/server/http";
import { handOver } from "@/features/weddings/server/members";

/**
 * Hand the wedding over to a member
 *
 * @operationId handOverWedding
 * @tag Members
 * @path idParams
 * @header openWeddingHeader
 * @response 200:member[]:Done.
 * @responseSet wedding,invalid
 * @add 403:errorAnswer:Only for the wedding's owner.
 * @add 404:errorAnswer:No such member.
 * @add 409:errorAnswer:They own as many weddings as they may; or still have a temporary password; or it is yourself.
 */
export function POST(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => handOver(await getDb(), parseId((await params).id)));
}
