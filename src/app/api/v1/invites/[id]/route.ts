import { getDb } from "@/server/db";
import { parseId, respond, type RouteParams } from "@/server/http";
import { cancelInvite } from "@/features/weddings/server/invites";

/**
 * Cancel an invite link
 *
 * @operationId cancelInvite
 * @tag Members
 * @path idParams
 * @header openWeddingHeader
 * @response 200:ok:Done.
 * @responseSet wedding,invalid
 * @add 403:errorAnswer:Only for the wedding's admins.
 * @add 404:errorAnswer:It was already used or cancelled.
 */
export function DELETE(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => cancelInvite(await getDb(), parseId((await params).id)));
}
