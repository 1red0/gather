import { z } from "zod";

import { getDb } from "@/server/db";
import type { ExchangeRate } from "@/shared/domain/currency";
import { todayInRomania } from "@/shared/domain/dates";
import { HttpError, respond } from "@/server/http";
import { currentRate, rateOn } from "@/features/expenses/server/exchange-rates";
import { refuse } from "@/shared/errors";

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
    if (date > todayInRomania()) throw refuse(422, "rateInFuture");
    const found = await rateOn(await getDb(), date);
    return found && { ...found, source: "BNR" };
  });
}
