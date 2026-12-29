import { getDb } from "@/server/db";
import { guestRsvpUpdateSchema } from "@/shared/domain/schemas/guests";
import { parseId, readJson, respond, type RouteParams } from "@/server/http";
import { updateGuestRsvp } from "@/features/guests/server/guest-rsvp";

/**
 * Set a guest's answer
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
    const { status } = await readJson(request, guestRsvpUpdateSchema);
    return updateGuestRsvp(await getDb(), id, status);
  });
}
