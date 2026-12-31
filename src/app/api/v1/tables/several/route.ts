import { addTables } from "@/features/seating/server/tables";
import { getDb } from "@/server/db";
import { readJson, respond } from "@/server/http";
import { severalTablesSchema } from "@/shared/domain/schemas/tables";

/**
 * Add several tables
 *
 * Adds up to 50 guest tables with the same number of seats, each with the lowest free number. It is a single change in
 * the history.
 *
 * @operationId createTables
 * @tag Tables
 * @header newRecordHeaders
 * @body severalTablesSchema required
 * @response 200:addedTables:Done.
 * @responseSet wedding,invalid
 * @add 409:errorAnswer:These tables were added before.
 */
export function POST(request: Request) {
  return respond(async () => addTables(await getDb(), await readJson(request, severalTablesSchema)));
}
