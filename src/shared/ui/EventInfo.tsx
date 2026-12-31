import type { ReactNode } from "react";

import {
  asEvent,
  type EventDetails,
  hasEventDetails,
  type InvitationPlace,
  longDate,
  mapLink,
  PLACE_NAME,
} from "@/shared/client/event-details";
import { t } from "@/shared/i18n";
import { itemAt } from "@/shared/item-at";

import { PlaceIcon } from "./PlaceIcon";

/**
 * Every place on an invitation, in the order of the day. A single place is
 * shown as before; with ceremonies each place gets a title.
 */
export function InvitationPlaces({
  places,
  under = () => null,
}: {
  places: InvitationPlace[];
  /** What there is to do with a place, under it. */
  under?: (place: InvitationPlace) => ReactNode;
}) {
  const shown = places.filter((place) => hasEventDetails(asEvent(place)));
  if (!shown.length) return null;
  const first = itemAt(shown, 0);
  if (shown.length === 1 && first.kind === "restaurant")
    return <EventInfo event={asEvent(first)}>{under(first)}</EventInfo>;
  return (
    <div className="invitation-places">
      {shown.map((place) => (
        <EventInfo key={place.kind} event={asEvent(place)} title={t(PLACE_NAME[place.kind])} kind={place.kind}>
          {under(place)}
        </EventInfo>
      ))}
    </div>
  );
}

/** The day and the hour, as far as they are known. */
function When({ event }: { event: EventDetails }) {
  const when = [
    event.event_date ? longDate(event.event_date) : null,
    event.event_time ? t("at {time}", { time: event.event_time }) : null,
  ]
    .filter(Boolean)
    .join(" ");
  if (!when) return null;
  return (
    <p className="event-line">
      <svg className="nav-icon" aria-hidden="true" viewBox="0 0 24 24">
        <rect x="3.5" y="5" width="17" height="15.5" rx="2" />
        <path d="M3.5 10h17M8 3v4M16 3v4" />
      </svg>
      <span className="event-when">{when}</span>
    </p>
  );
}

/** The place, with a link that opens it in a map app. */
function Where({ event }: { event: EventDetails }) {
  const map = mapLink(event);
  if (!event.location_name && !event.location_address && !map) return null;
  return (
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
  );
}

/** Date, time and place, with a link that opens the location in a map app. */
export function EventInfo({
  event,
  title,
  kind,
  children,
}: {
  event: EventDetails;
  title?: string;
  kind?: InvitationPlace["kind"];
  children?: ReactNode;
}) {
  return (
    <section className={`event-info${kind ? ` is-${kind}` : ""}`} aria-label={title ?? t("When and where")}>
      {title && (
        <p className="event-place-title">
          {kind && <PlaceIcon kind={kind} />}
          {title}
        </p>
      )}
      <When event={event} />
      <Where event={event} />
      {children}
    </section>
  );
}
