import { getDb } from "@/server/db";
import { weddingCreateSchema } from "@/shared/domain/schemas/weddings";
import { readJson, respond } from "@/server/http";
import { createWedding, listWeddings } from "@/features/weddings/server/weddings";

/**
 * List your weddings
 *
 * All of them for the master account.
 *
 * @operationId listWeddings
 * @tag Weddings
 * @response 200:wedding[]:Done.
 * @responseSet account
 */
export function GET() {
  return respond(async () => listWeddings(await getDb()), { anyWedding: true });
}

/**
 * Make a wedding and open it
 *
 * It starts with the wedding party table, with 4 seats.
 *
 * @operationId createWedding
 * @tag Weddings
 * @body weddingCreateSchema required
 * @response 200:openedWedding:Done.
 * @responseSet account,invalid
 * @add 409:errorAnswer:You own as many weddings as you may.
 */
export function POST(request: Request) {
  return respond(async () => createWedding(await getDb(), await readJson(request, weddingCreateSchema)), {
    anyWedding: true,
  });
}
