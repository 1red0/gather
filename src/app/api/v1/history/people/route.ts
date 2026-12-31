import { listActors } from "@/server/audit/history";
import { mayRead } from "@/server/audit/may-read";
import { getDb } from "@/server/db";
import { respond } from "@/server/http";

/**
 * List who made changes
 *
 * The names the history can be narrowed to with `actor`.
 *
 * @operationId listHistoryPeople
 * @tag History
 * @header openWeddingHeader
 * @response 200:historyPeople:Done.
 * @responseSet wedding
 */
export function GET() {
  return respond(async () => listActors(await getDb(), mayRead()));
}
