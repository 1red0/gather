import { getDb } from "@/lib/db";
import { CURRENCIES } from "@/lib/domain/currency";
import { parseEnum, respondWith } from "@/lib/http";
import { csvResponse, guestListCsv } from "@/lib/services/exports";

/** `?currency=EUR` gives the gifts in euros; RON without it. */
export function GET(request: Request) {
  return respondWith(async () => {
    const currency = parseEnum(new URL(request.url).searchParams.get("currency") ?? "RON", CURRENCIES, "currency");
    return csvResponse("guest-list.csv", await guestListCsv(await getDb(), currency));
  });
}
