import { getDb } from "@/lib/db";
import { respond, type RouteParams } from "@/lib/http";
import { searchGuestsByName } from "@/lib/services/guests";

/**
 * List guests whose name contains a text
 *
 * @operationId searchGuests
 * @tag Guests
 * @path guestNameParams
 * @header openWeddingHeader
 * @response 200:guest[]:Done.
 * @responseSet wedding,invalid
 */
export function GET(_request: Request, { params }: RouteParams<"name">) {
  return respond(async () => searchGuestsByName(await getDb(), (await params).name));
}
