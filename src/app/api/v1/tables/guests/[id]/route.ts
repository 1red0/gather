import { getDb } from "@/server/db";
import { parseId, parsePagination, respond, type RouteParams } from "@/server/http";
import { listTableGuests } from "@/features/seating/server/table-summary";

/**
 * List the guests at a table
 *
 * @operationId listTableGuests
 * @tag Tables
 * @path idParams
 * @query paginationSchema
 * @header openWeddingHeader
 * @response 200:guest[]:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such table.
 */
export function GET(request: Request, { params }: RouteParams<"id">) {
  return respond(async () => {
    const { offset, limit } = parsePagination(request);
    return listTableGuests(await getDb(), parseId((await params).id), offset, limit);
  });
}
