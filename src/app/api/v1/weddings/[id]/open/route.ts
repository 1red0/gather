import { getDb } from "@/server/db";
import { parseId, respond, type RouteParams } from "@/server/http";
import { openWedding } from "@/features/weddings/server/weddings";

/**
 * Open a wedding in this session
 *
 * @operationId openWedding
 * @tag Weddings
 * @path idParams
 * @response 200:openedWedding:Done.
 * @responseSet account,invalid
 * @add 404:errorAnswer:No such wedding.
 */
export function POST(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => openWedding(await getDb(), parseId((await params).id)), { anyWedding: true });
}
