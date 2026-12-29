import { getDb } from "@/server/db";
import { ceremonyGuestsSchema } from "@/shared/domain/schemas/guests";
import { readJson, respond } from "@/server/http";
import { setCeremonyGuests } from "@/features/guests/server/ceremony-guests";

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
