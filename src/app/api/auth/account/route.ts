import { signedInId } from "@/server/actor";
import { clearConfirmed, clearNewGoogleAccount, hasConfirmed } from "@/server/auth/google";
import { accountDeletionSchema } from "@/server/auth/schemas";
import { clearSessionCookie } from "@/server/auth/session";
import { getDb } from "@/server/db";
import { readJson, respond } from "@/server/http";
import { deleteOwnAccount, getOwnAccount } from "@/features/accounts/server/own-account";

/**
 * Get what deleting your account would take along
 *
 * @operationId getOwnAccount
 * @tag Own account
 * @response 200:ownAccount:Done.
 * @responseSet account
 */
export function GET() {
  return respond(async () => getOwnAccount(await getDb(), await hasConfirmed(signedInId())), {
    anyWedding: true,
  });
}

/**
 * Delete your own account
 *
 * For good. Each of your weddings is either deleted with it (`delete_weddings`; with its `name` typed again when others are in it) or left to one of its members (`leave_weddings`).
 *
 * @operationId deleteOwnAccount
 * @tag Own account
 * @response 200:ok:Done.
 * @responseSet account,invalid
 * @add 409:errorAnswer:It is the master account; or the weddings have changed meanwhile; or it has to be confirmed with Google first.
 * @add 429:errorAnswer:Too many wrong passwords.
 * @add 502:errorAnswer:The files of a wedding could not be deleted. Nothing was.
 * @openapi-override {"requestBody":{"required":true,"content":{"application/json":{"schema":{"type":"object","properties":{"current_password":{"type":"string","maxLength":1024},"delete_weddings":{"type":"array","maxItems":10000,"items":{"type":"object","properties":{"id":{"type":"integer","exclusiveMinimum":0,"maximum":9007199254740991},"name":{"type":"string","maxLength":200}},"required":["id"],"additionalProperties":false}},"leave_weddings":{"type":"array","maxItems":10000,"items":{"type":"object","properties":{"id":{"type":"integer","exclusiveMinimum":0,"maximum":9007199254740991},"user_id":{"type":"integer","exclusiveMinimum":0,"maximum":9007199254740991}},"required":["id","user_id"],"additionalProperties":false}}},"required":["delete_weddings","leave_weddings"],"additionalProperties":false}}}}}
 */
export function DELETE(request: Request) {
  return respond(
    async () => {
      const { current_password, ...settled } = await readJson(request, accountDeletionSchema);
      await deleteOwnAccount(await getDb(), {
        password: current_password,
        confirmed: await hasConfirmed(signedInId()),
        ...settled,
      });
      await clearSessionCookie();
      await clearConfirmed();
      await clearNewGoogleAccount();
      return { ok: true };
    },
    { anyWedding: true },
  );
}
