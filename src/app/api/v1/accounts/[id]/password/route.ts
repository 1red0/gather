import { getDb } from "@/server/db";
import { parseId, respond, type RouteParams } from "@/server/http";
import { resetAccountPassword } from "@/features/accounts/server/accounts";

/**
 * Give an account a new temporary password
 *
 * Signs them out everywhere and unlinks their Google account.
 *
 * @operationId resetAccountPassword
 * @tag Accounts
 * @path idParams
 * @response 200:accountPassword:Done.
 * @responseSet account,invalid
 * @add 403:errorAnswer:Only for the master account.
 * @add 404:errorAnswer:No such account.
 * @add 409:errorAnswer:It is your own password.
 */
export function POST(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => resetAccountPassword(await getDb(), parseId((await params).id)), { anyWedding: true });
}
