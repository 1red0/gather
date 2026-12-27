import { getDb } from "@/lib/db";
import { respond } from "@/lib/http";
import { getOwnLimit } from "@/lib/services/wedding-limit";

/** How many weddings the signed-in person may own, and who to ask for more. */
export function GET() {
  return respond(async () => getOwnLimit(await getDb()), { anyWedding: true });
}
