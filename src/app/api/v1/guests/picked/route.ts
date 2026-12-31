import { changePickedGuests, deletePickedGuests } from "@/features/guests/server/picked-guests";
import { getDb } from "@/server/db";
import { readJson, respond } from "@/server/http";
import { pickedGuestsChangeSchema, pickedGuestsDeleteSchema } from "@/shared/domain/schemas/picked-guests";

/**
 * Change several guests
 *
 * Changes one thing for up to 500 guests at once: their answer, type, side, table or a ceremony. Their plus-ones follow.
 * It is a single change in the history: all of them change, or none.
 *
 * @operationId changePickedGuests
 * @tag Guests
 * @header openWeddingHeader
 * @body pickedGuestsChangeSchema required
 * @response 200:changedGuests:Done.
 * @responseSet wedding,invalid
 * @add 409:errorAnswer:The table has too few chairs.
 */
export function PATCH(request: Request) {
  return respond(async () => changePickedGuests(await getDb(), await readJson(request, pickedGuestsChangeSchema)));
}

/**
 * Delete several guests
 *
 * For good, from the history too: up to 500 at once. A plus-one who isn't among them stays on the list.
 *
 * @operationId deletePickedGuests
 * @tag Guests
 * @header openWeddingHeader
 * @response 200:ok:Done.
 * @responseSet wedding,invalid
 * @openapi-override {"requestBody":{"required":true,"content":{"application/json":{"schema":{"type":"object","properties":{"guest_ids":{"type":"array","minItems":1,"maxItems":500,"items":{"type":"integer","minimum":1}}},"required":["guest_ids"],"additionalProperties":false}}}}}
 */
export function DELETE(request: Request) {
  return respond(async () => {
    const { guest_ids } = await readJson(request, pickedGuestsDeleteSchema);
    return deletePickedGuests(await getDb(), guest_ids);
  });
}
