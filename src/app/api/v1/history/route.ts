import { currentActor } from "@/server/actor";
import { listHistory } from "@/server/audit/history";
import { hidesMoney } from "@/server/budget-access";
import { getDb } from "@/server/db";
import { parsePagination, respond } from "@/server/http";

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
    return listHistory(db, offset, limit, {
      receipts: (currentActor().receipts ?? "none") !== "none",
      budget: !hidesMoney(),
    });
  });
}
