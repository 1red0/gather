import type { DB } from "@/server/db";
import { type CalendarEntry, toIcs } from "@/server/ics";
import { PLACE_NAME } from "@/shared/client/event-details";
import { type Lang, translator } from "@/shared/i18n";

import { getInvitation, type Invitation } from "./invitation";

type Place = Invitation["places"][number];

/** How long to keep free: a ceremony is over in an hour, a party goes into the night. */
const HOURS: Record<Place["kind"], number> = { city_hall: 1, church: 1, restaurant: 8 };

function entryOf(place: Place & { date: string }, couple: string | null, lang: Lang): CalendarEntry {
  const t = translator(lang);
  const wedding = couple ? t("The wedding of {names}", { names: couple }) : t("The wedding");
  return {
    uid: `${place.kind}-${place.date}`,
    title: `${wedding} · ${t(PLACE_NAME[place.kind])}`,
    date: place.date,
    time: place.time,
    hours: HOURS[place.kind],
    place: [place.location_name, place.location_address].filter(Boolean).join(", "),
    link: place.location_url,
  };
}

/** One place on a guest's invitation as a calendar file; null when it isn't on it or has no day yet. */
export async function placeCalendar(db: DB, token: string, kind: Place["kind"], lang: Lang): Promise<string | null> {
  const invitation = await getInvitation(db, token);
  const place = invitation?.places.find((one) => one.kind === kind);
  if (!invitation || !place?.date) return null;
  return toIcs([entryOf({ ...place, date: place.date }, invitation.couple, lang)]);
}
