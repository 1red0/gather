import { getDb } from "@/server/db";
import { guestPartnerAssignmentSchema } from "@/shared/domain/schemas/guests";
import { parseId, readJson, respond, type RouteParams } from "@/server/http";
import { assignGuestPartner, removeGuestPartner } from "@/features/guests/server/guest-partner";

/**
 * Give a guest a plus-one
 *
 * Either another guest (`partner_guest_id`) or someone new (`new_partner`).
 * The two bring at most 10 children together. When their answers differ, `rsvp_status` says which of the two
 * they keep; left out, a yes or a no goes before "pending", then the guest's own.
 *
 * @operationId setGuestPartner
 * @tag Guests
 * @path idParams
 * @header openWeddingHeader
 * @body guestPartnerAssignmentSchema required
 * @response 200:guest:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such guest.
 * @add 409:errorAnswer:One of them is paired already or neither gave the answer to keep.
 */
export function PATCH(request: Request, { params }: RouteParams<"id">) {
  return respond(async () => {
    const id = parseId((await params).id);
    return assignGuestPartner(await getDb(), id, await readJson(request, guestPartnerAssignmentSchema));
  });
}

/**
 * Unlink a guest from their plus-one
 *
 * Both stay on the list.
 *
 * @operationId removeGuestPartner
 * @tag Guests
 * @path idParams
 * @header openWeddingHeader
 * @response 200:ok:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such guest.
 * @add 409:errorAnswer:The bride and groom stay paired.
 */
export function DELETE(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => removeGuestPartner(await getDb(), parseId((await params).id)));
}
