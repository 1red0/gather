import { getDb } from "@/server/db";
import { parsePagination, respond } from "@/server/http";
import { listAvailableTables } from "@/features/seating/server/table-summary";

/**
 * List tables with a free seat
 *
 * @operationId listAvailableTables
 * @tag Tables
 * @query paginationSchema
 * @header openWeddingHeader
 * @response 200:table[]:Done.
 * @responseSet wedding,invalid
 */
export function GET(request: Request) {
  return respond(async () => {
    const { offset, limit } = parsePagination(request);
    return listAvailableTables(await getDb(), offset, limit);
  });
}
