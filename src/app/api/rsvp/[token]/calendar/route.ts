import { placeCalendar } from "@/features/guests/server/rsvp/place-calendar";
import { onLink, RSVP_LINK } from "@/features/guests/server/rsvp/public-link";
import { getDb } from "@/server/db";
import { parseEnum, respondWith, type RouteParams } from "@/server/http";
import { icsResponse } from "@/server/ics";
import { INVITATION_PLACES } from "@/shared/domain/enums";
import { LANGS } from "@/shared/i18n";

/**
 * Get a place on an invitation for a calendar
 *
 * @operationId getInvitationCalendar
 * @tag RSVP
 * @auth none
 * @path tokenParams
 * @query placeCalendarQuery
 * @response 200:calendarFile:The file.
 * @responseContentType text/calendar
 * @responseSet invalid
 * @add 404:errorAnswer:The link isn't valid or the place has no day on it.
 * @add 410:errorAnswer:The wedding was cancelled.
 * @add 429:errorAnswer:Too many attempts from this network address. Try again in a few minutes.
 */
export function GET(request: Request, { params }: RouteParams<"token">) {
  return respondWith(async () => {
    const { token } = await params;
    const { searchParams } = new URL(request.url);
    const place = parseEnum(searchParams.get("place") ?? "restaurant", INVITATION_PLACES, "place");
    const lang = parseEnum(searchParams.get("lang") ?? "en", LANGS, "lang");
    const file = await onLink(request, token, async () => placeCalendar(await getDb(), token, place, lang));
    return icsResponse(lang === "ro" ? "nunta.ics" : "wedding.ics", file);
  }, RSVP_LINK);
}
