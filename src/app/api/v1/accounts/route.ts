import { getDb } from "@/lib/db";
import { accountCreateSchema } from "@/lib/domain/schemas";
import { readJson, respond } from "@/lib/http";
import { createAccount, listAccounts } from "@/lib/services/accounts";

/**
 * List every account
 *
 * @operationId listAccounts
 * @tag Accounts
 * @response 200:account[]:Done.
 * @responseSet account
 * @add 403:errorAnswer:Only for the master account.
 */
export function GET() {
  return respond(async () => listAccounts(await getDb()), { anyWedding: true });
}

/**
 * Make an account in no wedding yet
 *
 * @operationId createAccount
 * @tag Accounts
 * @body accountCreateSchema required
 * @response 200:accountPassword:Done.
 * @responseSet account,invalid
 * @add 403:errorAnswer:Only for the master account.
 * @add 409:errorAnswer:The username has an account.
 */
export function POST(request: Request) {
  return respond(async () => createAccount(await getDb(), (await readJson(request, accountCreateSchema)).username), {
    anyWedding: true,
  });
}
