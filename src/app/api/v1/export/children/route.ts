import { getDb } from "@/server/db";
import { respondWith } from "@/server/http";
import { childrenCsv, csvResponse } from "@/features/records/server/exports";

/**
 * Download the list of children
 *
 * @operationId exportChildren
 * @tag Overview and exports
 * @header openWeddingHeader
 * @response 200:csvFile:The file.
 * @responseContentType text/csv
 * @responseSet wedding
 */
export function GET() {
  return respondWith(async () => csvResponse("children.csv", await childrenCsv(await getDb())));
}
