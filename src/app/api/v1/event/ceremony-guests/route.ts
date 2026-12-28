import { getDb } from "@/lib/db";
import { ceremonyGuestsSchema } from "@/lib/domain/schemas";
import { readJson, respond } from "@/lib/http";
import { setCeremonyGuests } from "@/lib/services/guests";

/**
 * Set exactly who is invited to a ceremony
 *
 * Answers with those guests. The couple always is.
 *
 * @operationId setCeremonyGuests
 * @tag Event
 * @header openWeddingHeader
 * @body ceremonyGuestsSchema required
 * @response 200:guest[]:Done.
 * @responseSet wedding,invalid
 */
export function PUT(request: Request) {
  return respond(async () => setCeremonyGuests(await getDb(), await readJson(request, ceremonyGuestsSchema)));
}
