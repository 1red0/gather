import { listHistory } from "@/server/audit/history";
import { mayRead } from "@/server/audit/may-read";
import { getDb } from "@/server/db";
import { parsePagination, parseQuery, respond } from "@/server/http";
import { historyFilterSchema } from "@/shared/domain/history";

/**
 * List changes, newest first
 *
 * All of them, or only those that pass every filter given.
 *
 * @operationId listHistory
 * @tag History
 * @query historyQuery
 * @header openWeddingHeader
 * @response 200:historyEntry[]:Done.
 * @responseSet wedding,invalid
 */
export function GET(request: Request) {
  return respond(async () => {
    const page = parsePagination(request);
    const filter = parseQuery(request, historyFilterSchema);
    return listHistory(await getDb(), page, mayRead(), filter);
  });
}
