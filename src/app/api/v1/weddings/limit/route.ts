import { getDb } from "@/server/db";
import { respond } from "@/server/http";
import { getOwnLimit } from "@/features/weddings/server/wedding-limit";

/**
 * Get how many weddings you may own
 *
 * @operationId getOwnWeddingLimit
 * @tag Weddings
 * @response 200:ownLimit:Done.
 * @responseSet account
 */
export function GET() {
  return respond(async () => getOwnLimit(await getDb()), { anyWedding: true });
}
