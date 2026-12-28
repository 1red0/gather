import { getDb } from "@/lib/db";
import { respond } from "@/lib/http";
import { getOwnLimit } from "@/lib/services/wedding-limit";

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
