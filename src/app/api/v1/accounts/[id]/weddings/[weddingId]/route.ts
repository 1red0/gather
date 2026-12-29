import { getDb } from "@/server/db";
import { accountAccessSchema } from "@/shared/domain/schemas/accounts";
import { parseId, readJson, respond, type RouteParams } from "@/server/http";
import { giveAccess, takeAccess } from "@/features/accounts/server/accounts";

type Params = RouteParams<"id" | "weddingId">;

const ids = async ({ params }: Params) => {
  const { id, weddingId } = await params;
  return [parseId(id), parseId(weddingId, "weddingId")] as const;
};

/**
 * Let an account into a wedding, or change its role there
 *
 * @operationId giveAccess
 * @tag Accounts
 * @path accountWeddingParams
 * @body accountAccessSchema required
 * @response 200:account:Done.
 * @responseSet account,invalid
 * @add 403:errorAnswer:Only for the master account.
 * @add 404:errorAnswer:No such account or wedding.
 * @add 409:errorAnswer:The wedding's owner stays its admin.
 */
export function PUT(request: Request, context: Params) {
  return respond(
    async () => giveAccess(await getDb(), ...(await ids(context)), (await readJson(request, accountAccessSchema)).role),
    { anyWedding: true },
  );
}

/**
 * Take an account out of a wedding
 *
 * @operationId takeAccess
 * @tag Accounts
 * @path accountWeddingParams
 * @response 200:account:Done.
 * @responseSet account,invalid
 * @add 403:errorAnswer:Only for the master account.
 * @add 404:errorAnswer:No such account or wedding.
 * @add 409:errorAnswer:The wedding's owner stays its admin.
 */
export function DELETE(_request: Request, context: Params) {
  return respond(async () => takeAccess(await getDb(), ...(await ids(context))), { anyWedding: true });
}
