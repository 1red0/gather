import { getDb } from "@/server/db";
import { seatSwapSchema } from "@/shared/domain/schemas/guests";
import { parseId, readJson, respond, type RouteParams } from "@/server/http";
import { swapSeats } from "@/features/guests/server/swap-seats";

/**
 * Swap the tables of two guests
 *
 * Each gets the other's table with their plus-one and children. One of them can be without a table: the other is then
 * without one afterwards.
 *
 * @operationId swapSeats
 * @tag Guests
 * @path idParams
 * @header openWeddingHeader
 * @body seatSwapSchema required
 * @response 200:guest:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such guest.
 * @add 409:errorAnswer:One of the tables has too few chairs for who would come.
 */
export function POST(request: Request, { params }: RouteParams<"id">) {
  return respond(async () => {
    const id = parseId((await params).id);
    return swapSeats(await getDb(), id, (await readJson(request, seatSwapSchema)).other_guest_id);
  });
}
