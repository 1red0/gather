import { emailSchema } from "@/server/auth/identity-fields";
import { getDb } from "@/server/db";
import { accountRemovalSchema, accountUpdateSchema } from "@/shared/domain/schemas/accounts";
import { parseId, readJson, respond, type RouteParams } from "@/server/http";
import { changeAccountEmail, changeWeddingLimit, deleteAccount, setBlocked } from "@/features/accounts/server/accounts";

/**
 * Change an account's email or limit of weddings, or block it
 *
 * One of them at a time.
 *
 * @operationId updateAccount
 * @tag Accounts
 * @path idParams
 * @body accountUpdateSchema required
 * @response 200:account:Done.
 * @responseSet account,invalid
 * @add 403:errorAnswer:Only for the master account.
 * @add 404:errorAnswer:No such account.
 * @add 409:errorAnswer:Another account has the email; or Google is linked; or it is the master account.
 */
export function PATCH(request: Request, { params }: RouteParams<"id">) {
  return respond(
    async () => {
      const change = await readJson(request, accountUpdateSchema);
      const id = parseId((await params).id);
      if ("wedding_limit" in change) return changeWeddingLimit(await getDb(), id, change.wedding_limit);
      if ("blocked" in change) return setBlocked(await getDb(), id, change.blocked);
      const { email } = change;
      return changeAccountEmail(await getDb(), id, email === null ? null : emailSchema.parse(email));
    },
    { anyWedding: true },
  );
}

/**
 * Delete an account
 *
 * Its weddings stay. One that would have no admin left needs a member to take it over, in `leave_weddings`.
 *
 * @operationId deleteAccount
 * @tag Accounts
 * @path idParams
 * @body accountRemovalSchema required
 * @response 200:ok:Done.
 * @responseSet account,invalid
 * @add 403:errorAnswer:Only for the master account.
 * @add 404:errorAnswer:No such account.
 * @add 409:errorAnswer:It is your own account; or a wedding would have no admin.
 */
export function DELETE(request: Request, { params }: RouteParams<"id">) {
  return respond(
    async () => {
      const { leave_weddings } = await readJson(request, accountRemovalSchema);
      return deleteAccount(await getDb(), parseId((await params).id), leave_weddings);
    },
    { anyWedding: true },
  );
}
