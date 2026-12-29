import { getDb } from "@/server/db";
import { respond } from "@/server/http";
import { getOverview } from "@/features/records/server/overview";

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
