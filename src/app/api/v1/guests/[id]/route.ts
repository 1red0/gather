import { getDb } from "@/lib/db";
import { guestUpdateSchema } from "@/lib/domain/schemas";
import { parseId, readJson, respond, type RouteParams } from "@/lib/http";
import { deleteGuest, getGuest, updateGuest } from "@/lib/services/guests";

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
 * Fields left out stay as they are. Only `phone`, `table_id`, `gift_amount` and `notes` can be emptied with null.
 * A guest and their plus-one bring at most 10 children together.
 *
 * @operationId updateGuest
 * @tag Guests
 * @path idParams
 * @header openWeddingHeader
 * @body guestUpdateSchema required
 * @response 200:guest:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such guest.
 * @add 409:errorAnswer:The table is full or the couple would come apart.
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
 * For good: they are erased from the history too.
 *
 * @operationId deleteGuest
 * @tag Guests
 * @path idParams
 * @header openWeddingHeader
 * @response 200:ok:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such guest.
 */
export function DELETE(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => deleteGuest(await getDb(), parseId((await params).id)));
}
