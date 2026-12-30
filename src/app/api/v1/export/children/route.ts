import { csvRoute } from "@/features/records/server/csv-route";
import { childrenCsv } from "@/features/records/server/exports";

/**
 * Download the list of children
 *
 * @operationId exportChildren
 * @tag Overview and exports
 * @query exportQuery
 * @header openWeddingHeader
 * @response 200:csvFile:The file.
 * @responseContentType text/csv
 * @responseSet wedding,invalid
 */
export const GET = csvRoute({ en: "children.csv", ro: "copii.csv" }, childrenCsv);
