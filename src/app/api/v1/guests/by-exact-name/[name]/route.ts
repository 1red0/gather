import { getDb } from "@/server/db";
import { respond, type RouteParams } from "@/server/http";
import { findGuestByExactName } from "@/features/guests/server/guest-queries";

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
