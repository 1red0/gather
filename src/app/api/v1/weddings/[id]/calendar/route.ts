import { hasCalendarLink, makeCalendarLink, stopCalendarLink } from "@/features/calendar/server/calendar-link";
import { getDb } from "@/server/db";
import { parseId, respond, type RouteParams } from "@/server/http";

/**
 * Get whether you have a calendar link
 *
 * @operationId getCalendarLink
 * @tag Weddings
 * @path idParams
 * @response 200:calendarLink:Done.
 * @responseSet account,invalid
 * @add 409:errorAnswer:You aren't a member of this wedding.
 */
export function GET(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => hasCalendarLink(await getDb(), parseId((await params).id)), { anyWedding: true });
}

/**
 * Make your calendar link
 *
 * A private address for a calendar app to follow. It stops the one you had.
 *
 * @operationId makeCalendarLink
 * @tag Weddings
 * @path idParams
 * @response 200:newCalendarLink:Done.
 * @responseSet account,invalid
 * @add 409:errorAnswer:You aren't a member of this wedding.
 */
export function POST(_request: Request, { params }: RouteParams<"id">) {
  return respond(async () => makeCalendarLink(await getDb(), parseId((await params).id)), { anyWedding: true });
}

/**
 * Stop your calendar link
 *
 * @operationId stopCalendarLink
 * @tag Weddings
 * @path idParams
 * @response 200:ok:Done.
 * @responseSet account,invalid
 * @add 409:errorAnswer:You aren't a member of this wedding.
 */
export function DELETE(_request: Request, { params }: RouteParams<"id">) {
  const stopped = async () => stopCalendarLink(await getDb(), parseId((await params).id));
  return respond(stopped, { anyWedding: true });
}
