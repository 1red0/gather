import { undoChange } from "@/server/audit/undo";
import { requireBudgetForUndo } from "@/server/budget-access";
import { getDb, getDialect } from "@/server/db";
import { parseId, respond, type RouteParams } from "@/server/http";
import { requireReceiptsForUndo } from "@/features/attachments/server/receipts-access";

/**
 * Undo a change
 *
 * The undo is a change of its own, `redo_id`: undoing that one brings back what was undone.
 *
 * @operationId undoChange
 * @tag History
 * @path idParams
 * @header openWeddingHeader
 * @response 200:undoneEntry:Done.
 * @responseSet wedding,invalid
 * @add 403:errorAnswer:They may not do this with receipts or amounts.
 * @add 404:errorAnswer:No such change.
 * @add 409:errorAnswer:It was undone already or what it changed was changed or erased since.
 */
export function POST(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => {
    const id = parseId((await params).id);
    const db = await getDb();
    await requireReceiptsForUndo(db, id);
    await requireBudgetForUndo(db, id);
    return db.transaction().execute((trx) => undoChange(trx, id, getDialect()));
  });
}
