import { followedCalendar } from "@/features/calendar/server/calendar-link";
import { assertNotThrottled, CALENDAR_RULE, clientAddress, noteFailure } from "@/server/auth/throttle";
import { getDb } from "@/server/db";
import { parseEnum, respondWith, type RouteParams } from "@/server/http";
import { icsResponse } from "@/server/ics";
import { refuse } from "@/shared/errors";
import { LANGS } from "@/shared/i18n";

/**
 * Follow a wedding's calendar
 *
 * The ceremonies and the tasks and payments left, for a calendar app. Payments
 * are there only when the link's owner sees the budget, and never with amounts.
 *
 * @operationId followCalendar
 * @tag Weddings
 * @auth none
 * @path tokenParams
 * @query calendarQuery
 * @response 200:calendarFile:The file.
 * @responseContentType text/calendar
 * @responseSet invalid
 * @add 404:errorAnswer:The link was stopped, its owner left the wedding or the wedding is cancelled.
 * @add 429:errorAnswer:Too many attempts from this network address. Try again in a few minutes.
 */
export function GET(request: Request, { params }: RouteParams<"token">) {
  return respondWith(
    async () => {
      const { token } = await params;
      const lang = parseEnum(new URL(request.url).searchParams.get("lang") ?? "en", LANGS, "lang");
      const db = await getDb();
      const address = clientAddress(request);
      await assertNotThrottled(db, CALENDAR_RULE, address);
      const file = await followedCalendar(db, token, lang);
      if (file === null) {
        await noteFailure(db, CALENDAR_RULE, address);
        throw refuse(404, "calendarLinkNotValid");
      }
      return icsResponse(lang === "ro" ? "nunta.ics" : "wedding.ics", file);
    },
    { public: true },
  );
}
