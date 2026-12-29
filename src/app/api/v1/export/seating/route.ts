import { getDb } from "@/server/db";
import { respondWith } from "@/server/http";
import { csvResponse, seatingCsv } from "@/features/records/server/exports";

/**
 * Download the seating plan
 *
 * @operationId exportSeating
 * @tag Overview and exports
 * @header openWeddingHeader
 * @response 200:csvFile:The file.
 * @responseContentType text/csv
 * @responseSet wedding
 */
export function GET() {
  return respondWith(async () => csvResponse("seating-plan.csv", await seatingCsv(await getDb())));
}
