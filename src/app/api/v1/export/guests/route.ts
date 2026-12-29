import { getDb } from "@/server/db";
import { CURRENCIES } from "@/shared/domain/currency";
import { parseEnum, respondWith } from "@/server/http";
import { csvResponse, guestListCsv } from "@/features/records/server/exports";

/**
 * Download the guest list
 *
 * @operationId exportGuests
 * @tag Overview and exports
 * @query giftCurrencyQuery
 * @header openWeddingHeader
 * @response 200:csvFile:The file.
 * @responseContentType text/csv
 * @responseSet wedding,invalid
 */
export function GET(request: Request) {
  return respondWith(async () => {
    const currency = parseEnum(new URL(request.url).searchParams.get("currency") ?? "RON", CURRENCIES, "currency");
    return csvResponse("guest-list.csv", await guestListCsv(await getDb(), currency));
  });
}
