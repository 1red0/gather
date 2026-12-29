import { getDb } from "@/server/db";
import { parseId, respond, type RouteParams } from "@/server/http";
import { countSeated, getTable } from "@/features/seating/server/table-summary";

/**
 * Get whether a table has a free seat
 *
 * @operationId isTableAvailable
 * @tag Tables
 * @path idParams
 * @header openWeddingHeader
 * @response 200:tableAvailable:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such table.
 */
export function GET(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => {
    const db = await getDb();
    const table = await getTable(db, parseId((await params).id));
    return table.capacity > (await countSeated(db, table.id));
  });
}
