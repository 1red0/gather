import { getDb } from "@/server/db";
import { accountCreateSchema } from "@/shared/domain/schemas/accounts";
import { readJson, respond } from "@/server/http";
import { createAccount, listAccounts } from "@/features/accounts/server/accounts";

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
