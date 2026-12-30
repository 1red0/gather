import { csvRoute } from "@/features/records/server/csv-route";
import { guestListCsv } from "@/features/records/server/exports";
import { parseEnum } from "@/server/http";
import { CURRENCIES } from "@/shared/domain/currency";

/**
 * Download the guest list
 *
 * @operationId exportGuests
 * @tag Overview and exports
 * @query guestExportQuery
 * @header openWeddingHeader
 * @response 200:csvFile:The file.
 * @responseContentType text/csv
 * @responseSet wedding,invalid
 */
export const GET = csvRoute({ en: "guest-list.csv", ro: "lista-invitati.csv" }, (db, lang, query) =>
  guestListCsv(db, parseEnum(query.get("currency") ?? "RON", CURRENCIES, "currency"), lang),
);
