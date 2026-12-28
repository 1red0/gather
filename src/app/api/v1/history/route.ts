import { currentActor, listHistory } from "@/lib/audit";
import { getDb } from "@/lib/db";
import { parsePagination, respond } from "@/lib/http";

/**
 * List changes, newest first
 *
 * @operationId listHistory
 * @tag History
 * @query paginationSchema
 * @header openWeddingHeader
 * @response 200:historyEntry[]:Done.
 * @responseSet wedding,invalid
 */
export function GET(request: Request) {
  return respond(async () => {
    const { offset, limit } = parsePagination(request);
    const db = await getDb();
    return listHistory(db, offset, limit, (currentActor().receipts ?? "none") !== "none");
  });
}
