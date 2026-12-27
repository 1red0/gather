import { getDb } from "@/lib/db";
import { respond } from "@/lib/http";
import { getWeddingStorage } from "@/lib/services/storage";

/** How much space the open wedding's receipts take, for its admins. */
export function GET() {
  return respond(async () => getWeddingStorage(await getDb()));
}
