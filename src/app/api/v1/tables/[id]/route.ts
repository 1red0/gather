import { getDb } from "@/lib/db";
import { tableUpdateSchema } from "@/lib/domain/schemas";
import { parseId, readJson, respond, type RouteParams } from "@/lib/http";
import { deleteTable, getTable, summarizeTables, updateTable } from "@/lib/services/tables";

export function GET(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => {
    const db = await getDb();
    const table = await getTable(db, parseId((await params).id));
    return (await summarizeTables(db, [table]))[0];
  });
}

export function PATCH(request: Request, { params }: RouteParams<"id">) {
  return respond(async () => {
    const id = parseId((await params).id);
    return updateTable(await getDb(), id, await readJson(request, tableUpdateSchema));
  });
}

/** Deletes the table; its guests become unassigned. */
export function DELETE(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => deleteTable(await getDb(), parseId((await params).id)));
}
