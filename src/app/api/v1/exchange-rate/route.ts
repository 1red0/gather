import { z } from "zod";

import { getDb } from "@/lib/db";
import type { ExchangeRate } from "@/lib/domain/currency";
import { todayInRomania } from "@/lib/domain/dates";
import { HttpError, respond } from "@/lib/http";
import { currentRate, rateOn } from "@/lib/services/exchange-rates";

/**
 * RON per euro today, for showing amounts in either currency. With
 * `?date=YYYY-MM-DD`, BNR's rate in force on that day, or null when it can't
 * be had.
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
