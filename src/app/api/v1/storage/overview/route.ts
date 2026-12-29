import { getDb } from "@/lib/db";
import { storageTotalSchema } from "@/lib/domain/schemas";
import { readJson, respond } from "@/lib/http";
import { getStorageOverview, setStorageTotal } from "@/lib/services/storage";

/**
 * Get the space of every wedding's receipts
 *
 * @operationId getStorageOverview
 * @tag Storage
 * @response 200:storageOverview:Done.
 * @responseSet account
 * @add 403:errorAnswer:Only for the master account.
 */
export function GET() {
  return respond(async () => getStorageOverview(await getDb()), { anyWedding: true });
}

/**
 * Change how much all the receipts may take together
 *
 * @operationId setStorageTotal
 * @tag Storage
 * @body storageTotalSchema required
 * @response 200:storageOverview:Done.
 * @responseSet account,invalid
 * @add 403:errorAnswer:Only for the master account.
 */
export function PUT(request: Request) {
  return respond(async () => setStorageTotal(await getDb(), (await readJson(request, storageTotalSchema)).total_mb), {
    anyWedding: true,
  });
}
