import { getDb } from "@/lib/db";
import { respond } from "@/lib/http";
import { getOverview } from "@/lib/services/overview";

/**
 * Get every planning list at once
 *
 * @operationId getOverview
 * @tag Overview and exports
 * @header openWeddingHeader
 * @response 200:overview:Done.
 * @responseSet wedding
 */
export function GET() {
  return respond(async () => getOverview(await getDb()));
}
