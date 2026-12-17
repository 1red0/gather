import { getDb } from "@/lib/db";
import { eventDetailsSchema } from "@/lib/domain/schemas";
import { readJson, respond } from "@/lib/http";
import { getEventDetails, saveEventDetails } from "@/lib/services/event";

/** The wedding's date, time and place, as shown on RSVP links. */
export function GET() {
  return respond(async () => getEventDetails(await getDb()));
}

/** Replaces all event details at once. */
export function PUT(request: Request) {
  return respond(async () => saveEventDetails(await getDb(), await readJson(request, eventDetailsSchema)));
}
