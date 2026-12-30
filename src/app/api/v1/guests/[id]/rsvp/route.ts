import { getDb } from "@/server/db";
import { guestRsvpUpdateSchema } from "@/shared/domain/schemas/guests";
import { parseId, readJson, respond, type RouteParams } from "@/server/http";
import { updateGuestRsvp } from "@/features/guests/server/guest-rsvp";

/**
 * Set a guest's answer
 *
 * Their plus-one gets the same answer. The message they left on their link stays, unless `keep_message` is false.
 *
 * @operationId setGuestRsvp
 * @tag Guests
 * @path idParams
 * @header openWeddingHeader
 * @body guestRsvpUpdateSchema required
 * @response 200:guest:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such guest.
 */
export function PATCH(request: Request, { params }: RouteParams<"id">) {
  return respond(async () => {
    const id = parseId((await params).id);
    const answer = await readJson(request, guestRsvpUpdateSchema);
    return updateGuestRsvp(await getDb(), id, answer);
  });
}
