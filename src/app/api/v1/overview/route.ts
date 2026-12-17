import { getDb } from "@/lib/db";
import { respond } from "@/lib/http";
import { getOverview } from "@/lib/services/overview";

/** All planning lists at once, for the dashboard and the expense report. */
export function GET() {
  return respond(async () => getOverview(await getDb()));
}
