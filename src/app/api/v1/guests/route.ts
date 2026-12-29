import { getDb } from "@/server/db";
import { guestCreateSchema } from "@/shared/domain/schemas/guests";
import { parsePagination, readJson, respond } from "@/server/http";
import { createGuest } from "@/features/guests/server/create-guest";
import { listGuests } from "@/features/guests/server/guest-queries";

/**
 * List guests
 *
 * @operationId listGuests
 * @tag Guests
 * @query paginationSchema
 * @header openWeddingHeader
 * @response 200:guest[]:Done.
 * @responseSet wedding,invalid
 */
export function GET(request: Request) {
  return respond(async () => listGuests(await getDb(), parsePagination(request)));
}

/**
 * Add a guest
 *
 * With `plus_one: true`, `partner` describes the plus-one, who is added too. The bride and groom are added as a pair.
 * They and the godparents sit at the wedding party table, which is made if there is none.
 *
 * @operationId createGuest
 * @tag Guests
 * @header openWeddingHeader
 * @body guestCreateSchema required
 * @response 200:guest:Done.
 * @responseSet wedding,invalid
 * @add 409:errorAnswer:The table is full; or there is a bride or groom already.
 */
export function POST(request: Request) {
  return respond(async () => createGuest(await getDb(), await readJson(request, guestCreateSchema)));
}
