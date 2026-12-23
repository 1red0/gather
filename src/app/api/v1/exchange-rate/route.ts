import { getDb } from "@/lib/db";
import { respond } from "@/lib/http";
import { currentRate } from "@/lib/services/exchange-rates";

/** RON per euro today, for showing amounts in either currency. */
export function GET() {
  return respond(async () => currentRate(await getDb()));
}
