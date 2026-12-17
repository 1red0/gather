import { getDb } from "@/lib/db";
import { parseId, respond, type RouteParams } from "@/lib/http";
import { countSeated, getTable } from "@/lib/services/tables";

/** Number of guests seated at the table. */
export function GET(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => {
    const db = await getDb();
    const table = await getTable(db, parseId((await params).id));
    return countSeated(db, table.id);
  });
}
