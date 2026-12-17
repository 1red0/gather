import { locale, t } from "@/lib/i18n";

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

export const EMPTY_EVENT: EventDetails = {
  event_date: null,
  event_time: null,
  location_name: null,
  location_address: null,
  location_url: null,
};

/** "sâmbătă, 12 septembrie 2027" / "Saturday, 12 September 2027". */
export function longDate(iso: string): string {
  const [year, month, day] = iso.split("-").map(Number);
  return new Date(year, month - 1, day).toLocaleDateString(locale(), { weekday: "long", day: "numeric", month: "long", year: "numeric" });
}

/** The map link entered, or a map search for the address when none was entered. */
export function mapLink(event: EventDetails): string | null {
  // The server only accepts web links; checked again before it becomes a link.
  if (event.location_url && /^https?:\/\//i.test(event.location_url)) return event.location_url;
  const place = [event.location_name, event.location_address].filter(Boolean).join(", ");
  return place ? `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(place)}` : null;
}

export function hasEventDetails(event: EventDetails | null | undefined): event is EventDetails {
  return Boolean(event && (event.event_date || event.event_time || event.location_name || event.location_address || event.location_url));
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

const PLACE_TITLE: Record<InvitationPlace["kind"], string> = {
  city_hall: "Civil ceremony",
  church: "Religious ceremony",
  restaurant: "Party",
};

const asEvent = (place: InvitationPlace): EventDetails => ({
  event_date: place.date,
  event_time: place.time,
  location_name: place.location_name,
  location_address: place.location_address,
  location_url: place.location_url,
});

/**
 * Every place on an invitation, in the order of the day. A single place is
 * shown as before; with ceremonies each place gets a title.
 */
export function InvitationPlaces({ places }: { places: InvitationPlace[] }) {
  const shown = places.filter((place) => hasEventDetails(asEvent(place)));
  if (!shown.length) return null;
  if (shown.length === 1 && shown[0].kind === "restaurant") return <EventInfo event={asEvent(shown[0])} />;
  return (
    <div className="invitation-places">
      {shown.map((place) => (
        <EventInfo key={place.kind} event={asEvent(place)} title={t(PLACE_TITLE[place.kind])} />
      ))}
    </div>
  );
}

/** Date, time and place, with a link that opens the location in a map app. */
export function EventInfo({ event, title }: { event: EventDetails; title?: string }) {
  const map = mapLink(event);
  const when = [event.event_date ? longDate(event.event_date) : null, event.event_time ? t("at {time}", { time: event.event_time }) : null]
    .filter(Boolean)
    .join(" ");
  return (
    <section className="event-info" aria-label={title ?? t("When and where")}>
      {title && <p className="event-place-title">{title}</p>}
      {when && (
        <p className="event-line">
          <svg className="nav-icon" aria-hidden="true" viewBox="0 0 24 24">
            <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
            <path d="M3.5 10h17M8 3v4M16 3v4" />
          </svg>
          <span className="event-when">{when}</span>
        </p>
      )}
      {(event.location_name || event.location_address || map) && (
        <div className="event-line">
          <svg className="nav-icon" aria-hidden="true" viewBox="0 0 24 24">
            <path d="M12 21s-6.5-5.6-6.5-11a6.5 6.5 0 0 1 13 0c0 5.4-6.5 11-6.5 11z" />
            <circle cx="12" cy="10" r="2.4" />
          </svg>
          <div>
            {event.location_name && <strong>{event.location_name}</strong>}
            {event.location_address && <span className="event-address">{event.location_address}</span>}
            {map && (
              <a className="event-map-link" href={map} target="_blank" rel="noopener noreferrer">
                {t("Open in maps")} ↗
              </a>
            )}
          </div>
        </div>
      )}
    </section>
  );
}
