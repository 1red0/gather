import { csvRoute } from "@/features/records/server/csv-route";
import { seatingCsv } from "@/features/records/server/exports";

/**
 * Download the seating plan
 *
 * @operationId exportSeating
 * @tag Overview and exports
 * @query exportQuery
 * @header openWeddingHeader
 * @response 200:csvFile:The file.
 * @responseContentType text/csv
 * @responseSet wedding,invalid
 */
export const GET = csvRoute({ en: "seating-plan.csv", ro: "asezare-la-mese.csv" }, seatingCsv);
