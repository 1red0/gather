import { getDb } from "@/server/db";
import { tableUpdateSchema } from "@/shared/domain/schemas/tables";
import { parseId, readJson, respond, type RouteParams } from "@/server/http";
import { deleteTable, updateTable } from "@/features/seating/server/tables";
import { getTable, summarizeTables } from "@/features/seating/server/table-summary";

/**
 * Get a table
 *
 * @operationId getTable
 * @tag Tables
 * @path idParams
 * @header openWeddingHeader
 * @response 200:table:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such table.
 */
export function GET(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => {
    const db = await getDb();
    const table = await getTable(db, parseId((await params).id));
    return (await summarizeTables(db, [table]))[0];
  });
}

/**
 * Change a table
 *
 * Fields left out stay as they are.
 *
 * @operationId updateTable
 * @tag Tables
 * @path idParams
 * @header openWeddingHeader
 * @body tableUpdateSchema required
 * @response 200:table:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such table.
 * @add 409:errorAnswer:Its guests don't fit; or the number is taken; or it can't have this type.
 */
export function PATCH(request: Request, { params }: RouteParams<"id">) {
  return respond(async () => {
    const id = parseId((await params).id);
    return updateTable(await getDb(), id, await readJson(request, tableUpdateSchema));
  });
}

/**
 * Delete a table
 *
 * Its guests are left without one.
 *
 * @operationId deleteTable
 * @tag Tables
 * @path idParams
 * @header openWeddingHeader
 * @response 200:ok:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such table.
 */
export function DELETE(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => deleteTable(await getDb(), parseId((await params).id)));
}
