import { getDb } from "@/server/db";
import { tableCreateSchema } from "@/shared/domain/schemas";
import { parsePagination, readJson, respond } from "@/server/http";
import { createTable, listTables } from "@/features/seating/server/tables";

/**
 * List tables
 *
 * @operationId listTables
 * @tag Tables
 * @query paginationSchema
 * @header openWeddingHeader
 * @response 200:table[]:Done.
 * @responseSet wedding,invalid
 */
export function GET(request: Request) {
  return respond(async () => {
    const { offset, limit } = parsePagination(request);
    return listTables(await getDb(), offset, limit);
  });
}

/**
 * Add a table
 *
 * Without a `table_number` it gets the lowest free one. The wedding party table is always number 1, and seats the
 * couple and godparents.
 *
 * @operationId createTable
 * @tag Tables
 * @header openWeddingHeader
 * @body tableCreateSchema required
 * @response 200:table:Done.
 * @responseSet wedding,invalid
 * @add 409:errorAnswer:The number is taken; or there is one of this type already; or the couple and godparents don't fit.
 */
export function POST(request: Request) {
  return respond(async () => createTable(await getDb(), await readJson(request, tableCreateSchema)));
}
