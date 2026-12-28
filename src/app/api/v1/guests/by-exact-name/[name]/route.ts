import { getDb } from "@/lib/db";
import { respond, type RouteParams } from "@/lib/http";
import { findGuestByExactName } from "@/lib/services/guests";

/**
 * Get the guest with exactly this name
 *
 * @operationId getGuestByName
 * @tag Guests
 * @path guestNameParams
 * @header openWeddingHeader
 * @response 200:guest:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such guest.
 */
export function GET(_request: Request, { params }: RouteParams<"name">) {
  return respond(async () => findGuestByExactName(await getDb(), (await params).name));
}
