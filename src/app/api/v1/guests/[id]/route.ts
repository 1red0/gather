import { getDb } from "@/server/db";
import { guestUpdateSchema } from "@/shared/domain/schemas/guests";
import { parseId, readJson, respond, type RouteParams } from "@/server/http";
import { deleteGuest } from "@/features/guests/server/delete-guest";
import { getGuest } from "@/features/guests/server/guest-store";
import { updateGuest } from "@/features/guests/server/update-guest";

/**
 * Get a guest
 *
 * @operationId getGuest
 * @tag Guests
 * @path idParams
 * @header openWeddingHeader
 * @response 200:guest:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such guest.
 */
export function GET(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => getGuest(await getDb(), parseId((await params).id)));
}

/**
 * Change a guest
 *
 * Fields left out stay as they are. Only `phone`, `table_id`, `gift_amount`, `gift_amount_eur` and `notes` can be
 * emptied with null.
 * A guest and their plus-one bring at most 10 children together. A godparent who becomes an ordinary guest loses the
 * seat at the wedding party's table, and both go on with `rsvp_status` ("pending" when left out).
 *
 * @operationId updateGuest
 * @tag Guests
 * @path idParams
 * @header openWeddingHeader
 * @body guestUpdateSchema required
 * @response 200:guest:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such guest.
 * @add 409:errorAnswer:The table is full or the couple would come apart or `rsvp_status` is given for someone who is no godparent.
 */
export function PATCH(request: Request, { params }: RouteParams<"id">) {
  return respond(async () => {
    const id = parseId((await params).id);
    return updateGuest(await getDb(), id, await readJson(request, guestUpdateSchema));
  });
}

/**
 * Delete a guest and their plus-one
 *
 * For good: they are erased from the history too. With `keep_plus_one` the two are separated first and only this guest
 * is deleted; the other keeps their answer and seat, and the RSVP link and the gift of the two.
 *
 * @operationId deleteGuest
 * @tag Guests
 * @path idParams
 * @query guestDeletionQuery
 * @header openWeddingHeader
 * @response 200:ok:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such guest.
 * @add 409:errorAnswer:The bride and groom can't be separated.
 */
export function DELETE(request: Request, { params }: RouteParams<"id">) {
  return respond(async () => {
    const keepPlusOne = new URL(request.url).searchParams.get("keep_plus_one") === "true";
    return deleteGuest(await getDb(), parseId((await params).id), keepPlusOne);
  });
}
