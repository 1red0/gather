import { undoChange } from "@/lib/audit";
import { getDb, getDialect } from "@/lib/db";
import { parseId, respond, type RouteParams } from "@/lib/http";
import { requireReceiptsForUndo } from "@/lib/services/attachments";

/** Restores the records of a history entry to how they were before it. */
export function POST(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => {
    const id = parseId((await params).id);
    const db = await getDb();
    await requireReceiptsForUndo(db, id);
    return db.transaction().execute((trx) => undoChange(trx, id, getDialect()));
  });
}
