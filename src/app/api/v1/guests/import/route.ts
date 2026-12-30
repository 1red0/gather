import { importGuests } from "@/features/guests/server/import-guests";
import { getDb } from "@/server/db";
import { readJson, respond } from "@/server/http";
import { guestImportSchema } from "@/shared/domain/schemas/guest-import";

/**
 * Add a list of guests
 *
 * Adds up to 500 guests at once, each with their plus-one if they bring one: all of them, or none when one is refused.
 * It is a single change in the history. The bride and groom can't be among them.
 *
 * @operationId importGuests
 * @tag Guests
 * @header newRecordHeaders
 * @body guestImportSchema required
 * @response 200:importedGuests:Done.
 * @responseSet wedding,invalid
 * @add 409:errorAnswer:The wedding party table is full; or this list was added before.
 */
export function POST(request: Request) {
  return respond(async () => importGuests(await getDb(), await readJson(request, guestImportSchema)));
}
