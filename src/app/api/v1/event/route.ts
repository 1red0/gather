import { getDb } from "@/server/db";
import { eventDetailsSchema, eventVenuesSchema } from "@/shared/domain/schemas/event";
import { definedFields, readJson, respond } from "@/server/http";
import { getEventDetails, pickEventVenues, saveEventDetails } from "@/features/event/server/event";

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

/**
 * Pick the event's venues
 *
 * Changes only the venues given, null for none. The dates stay as they are.
 *
 * @operationId pickEventVenues
 * @tag Event
 * @header openWeddingHeader
 * @body eventVenuesSchema required
 * @response 200:eventDetails:Done.
 * @responseSet wedding,invalid
 */
export function PATCH(request: Request) {
  return respond(async () => pickEventVenues(await getDb(), definedFields(await readJson(request, eventVenuesSchema))));
}
