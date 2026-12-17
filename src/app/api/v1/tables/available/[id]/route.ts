import { getDb } from "@/lib/db";
import { parseId, respond, type RouteParams } from "@/lib/http";
import { countSeated, getTable } from "@/lib/services/tables";

/** `true` when the table has at least one free seat. */
export function GET(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => {
    const db = await getDb();
    const table = await getTable(db, parseId((await params).id));
    return table.capacity > (await countSeated(db, table.id));
  });
}
