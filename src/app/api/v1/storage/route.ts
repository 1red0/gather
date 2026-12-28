import { getDb } from "@/lib/db";
import { respond } from "@/lib/http";
import { getWeddingStorage } from "@/lib/services/storage";

/**
 * Get the space the wedding's receipts take
 *
 * @operationId getStorage
 * @tag Storage
 * @header openWeddingHeader
 * @response 200:weddingStorage:Done.
 * @responseSet wedding
 * @add 403:errorAnswer:Only for the wedding's admins.
 */
export function GET() {
  return respond(async () => getWeddingStorage(await getDb()));
}
