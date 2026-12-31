import { getDb } from "@/server/db";
import { parseId, respond, type RouteParams } from "@/server/http";
import { ensureRsvpToken, markRsvpSent } from "@/features/guests/server/rsvp/token";

/**
 * Get a guest's RSVP link, made on first use
 *
 * @operationId getGuestRsvpLink
 * @tag RSVP
 * @path idParams
 * @header openWeddingHeader
 * @response 200:rsvpToken:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such guest.
 */
export function POST(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => ensureRsvpToken(await getDb(), parseId((await params).id)));
}

/**
 * Note that a guest's RSVP link was sent, for them and whoever shares it
 *
 * @operationId markGuestRsvpLinkSent
 * @tag RSVP
 * @path idParams
 * @header openWeddingHeader
 * @response 200:ok:Done.
 * @responseSet wedding,invalid
 * @add 404:errorAnswer:No such guest.
 */
export function PUT(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => markRsvpSent(await getDb(), parseId((await params).id)));
}
