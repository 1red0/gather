import { getDb } from "@/server/db";
import { respond, type RouteParams } from "@/server/http";
import { searchGuestsByName } from "@/features/guests/server/guest-queries";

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
