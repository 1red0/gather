import { getDb } from "@/server/db";
import { parseId, respond, type RouteParams } from "@/server/http";
import { resetMemberPassword } from "@/features/weddings/server/members";

/**
 * Give a member a new temporary password
 *
 * @operationId resetMemberPassword
 * @tag Members
 * @path idParams
 * @header openWeddingHeader
 * @response 200:memberPassword:Done.
 * @responseSet wedding,invalid
 * @add 403:errorAnswer:Only for the master account.
 * @add 404:errorAnswer:No such member.
 * @add 409:errorAnswer:It is your own password.
 */
export function POST(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => resetMemberPassword(await getDb(), parseId((await params).id)));
}
