import { getDb } from "@/lib/db";
import { eventDetailsSchema } from "@/lib/domain/schemas";
import { readJson, respond } from "@/lib/http";
import { getEventDetails, saveEventDetails } from "@/lib/services/event";

/**
 * Get when and where the wedding is
 *
 * @operationId getEvent
 * @tag Event
 * @header openWeddingHeader
 * @response 200:eventDetails:Done.
 * @responseSet wedding
 */
export function GET() {
  return respond(async () => getEventDetails(await getDb()));
}

/**
 * Change when and where the wedding is
 *
 * Replaces everything: what is left out is emptied. The places come from the venues.
 *
 * @operationId setEvent
 * @tag Event
 * @header openWeddingHeader
 * @body eventDetailsSchema required
 * @response 200:eventDetails:Done.
 * @responseSet wedding,invalid
 */
export function PUT(request: Request) {
  return respond(async () => saveEventDetails(await getDb(), await readJson(request, eventDetailsSchema)));
}
