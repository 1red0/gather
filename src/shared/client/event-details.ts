import { locale, t } from "@/shared/i18n";
import { dateParts } from "@/shared/domain/dates";

/** When and where the wedding is, as the API returns it. */
export interface EventDetails {
  event_date: string | null;
  event_time: string | null;
  /** Only on the planner's own API; RSVP links get the place itself. */
  venue_id?: number | null;
  location_name: string | null;
  location_address: string | null;
  location_url: string | null;
}

/** When and where one ceremony is. */
export interface CeremonyMoment {
  date: string | null;
  time: string | null;
  venue_id?: number | null;
  location_name: string | null;
}

/** The wedding's own dates, as /api/v1/event answers. */
export interface WeddingDates {
  event_date: string | null;
  event_time: string | null;
  location_name: string | null;
  church: CeremonyMoment;
  city_hall: CeremonyMoment;
}

export const EMPTY_EVENT: EventDetails = {
  event_date: null,
  event_time: null,
  location_name: null,
  location_address: null,
  location_url: null,
};

/** "sâmbătă, 12 septembrie 2027" / "Saturday, 12 September 2027". */
export function longDate(iso: string): string {
  const [year, month, day] = dateParts(iso);
  return new Date(year, month - 1, day).toLocaleDateString(locale(), {
    weekday: "long",
    day: "numeric",
    month: "long",
    year: "numeric",
  });
}

/** "Saturday, 12 September 2027 at 17:00 · Restaurant, Street 1" for the PDFs' headers; null when nothing is known. */
export function eventLine(event: EventDetails | null): string | null {
  const place = [event?.location_name, event?.location_address].filter(Boolean).join(", ");
  const when = [
    event?.event_date ? longDate(event.event_date) : null,
    event?.event_time ? t("at {time}", { time: event.event_time }) : null,
  ]
    .filter(Boolean)
    .join(" ");
  return [when, place].filter(Boolean).join(" · ") || null;
}

/** The map link entered, or a map search for the address when none was entered. */
export function mapLink(event: EventDetails): string | null {
  // The server only accepts web links; checked again before it becomes a link.
  if (event.location_url && /^https?:\/\//i.test(event.location_url)) return event.location_url;
  const place = [event.location_name, event.location_address].filter(Boolean).join(", ");
  return place ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}` : null;
}

export function hasEventDetails(event: EventDetails | null | undefined): event is EventDetails {
  return Boolean(
    event &&
    (event.event_date || event.event_time || event.location_name || event.location_address || event.location_url),
  );
}

/** One place on an invitation: a ceremony (City Hall, church) or the party at the restaurant. */
export interface InvitationPlace {
  kind: "restaurant" | "church" | "city_hall";
  date: string | null;
  time: string | null;
  location_name: string | null;
  location_address: string | null;
  location_url: string | null;
}

export const asEvent = (place: InvitationPlace): EventDetails => ({
  event_date: place.date,
  event_time: place.time,
  location_name: place.location_name,
  location_address: place.location_address,
  location_url: place.location_url,
});

/** What happens at each place, in English. */
export const PLACE_NAME: Record<InvitationPlace["kind"], string> = {
  city_hall: "Civil ceremony",
  church: "Religious ceremony",
  restaurant: "Party",
};
