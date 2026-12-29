import { getDb } from "@/server/db";
import { weddingLimitSchema } from "@/shared/domain/schemas/accounts";
import { readJson, respond } from "@/server/http";
import { getUsualLimit, setUsualLimit } from "@/features/weddings/server/wedding-limit";

/**
 * Get how many weddings an account may usually own
 *
 * @operationId getUsualWeddingLimit
 * @tag Accounts
 * @response 200:usualLimit:Done.
 * @responseSet account
 * @add 403:errorAnswer:Only for the master account.
 */
export function GET() {
  return respond(async () => getUsualLimit(await getDb()), { anyWedding: true });
}

/**
 * Change how many weddings an account may usually own
 *
 * @operationId setUsualWeddingLimit
 * @tag Accounts
 * @body weddingLimitSchema required
 * @response 200:usualLimit:Done.
 * @responseSet account,invalid
 * @add 403:errorAnswer:Only for the master account.
 */
export function PUT(request: Request) {
  return respond(async () => setUsualLimit(await getDb(), (await readJson(request, weddingLimitSchema)).limit), {
    anyWedding: true,
  });
}
