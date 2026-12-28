import { z } from "zod";

import { getDb } from "@/lib/db";
import type { ExchangeRate } from "@/lib/domain/currency";
import { todayInRomania } from "@/lib/domain/dates";
import { HttpError, respond } from "@/lib/http";
import { currentRate, rateOn } from "@/lib/services/exchange-rates";

/**
 * Get the RON to EUR exchange rate
 *
 * Today's, or BNR's for a `date`: null when that one can't be had.
 *
 * @operationId getExchangeRate
 * @tag Overview and exports
 * @query rateQuery
 * @header openWeddingHeader
 * @response 200:foundExchangeRate:Done.
 * @responseSet wedding,invalid
 */
export function GET(request: Request) {
  return respond(async (): Promise<ExchangeRate | null> => {
    const date = new URL(request.url).searchParams.get("date");
    if (date === null) return currentRate(await getDb());
    if (!z.iso.date().safeParse(date).success) throw new HttpError(422, "date must be a day like 2026-12-31");
    if (date > todayInRomania()) throw new HttpError(422, "The exchange rate can't be from a future day");
    const found = await rateOn(await getDb(), date);
    return found && { ...found, source: "BNR" };
  });
}
