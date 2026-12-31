import { copyTable } from "@/features/seating/server/table-copies";
import { getDb } from "@/server/db";
import { parseId, readJson, respond, type RouteParams } from "@/server/http";
import { tableCopySchema } from "@/shared/domain/schemas/tables";

/**
 * Copy a table
 *
 * Adds a table of the same type, with as many seats, as round and turned as much, without its name, notes and guests.
 * It gets the lowest free number.
 *
 * @operationId copyTable
 * @tag Tables
 * @path idParams
 * @header newRecordHeaders
 * @body tableCopySchema required
 * @response 200:copiedTable:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such table.
 * @add 409:errorAnswer:There is only one table of this type.
 */
export function POST(request: Request, { params }: RouteParams<"id">) {
  return respond(async () => {
    const id = parseId((await params).id);
    return copyTable(await getDb(), id, await readJson(request, tableCopySchema));
  });
}
