import { getDb } from "@/lib/db";
import { parseId, respond, type RouteParams } from "@/lib/http";
import { ensureRsvpToken } from "@/lib/services/guests";

/** The guest's private RSVP link token (created on first use). */
export function POST(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => ensureRsvpToken(await getDb(), parseId((await params).id)));
}
