import { t } from "@/shared/i18n";
import { hasEventDetails, type InvitationPlace } from "@/shared/client/event-details";
import { EventInfo, InvitationPlaces } from "@/shared/ui/EventInfo";

import type { RsvpLink } from "../../model/rsvp-link";
import { stillToCome } from "../../model/wedding-day";
import { AddToCalendar } from "./AddToCalendar";

/** Without a day or a place the page would look broken: it says that they will follow. */
function ToFollow({ link }: { link: RsvpLink }) {
  const missing = stillToCome(link);
  if (!missing) return null;
  return (
    <p className="field-hint rsvp-to-follow">
      {missing === "both" && t("We'll tell you the date and the place soon, on this same link.")}
      {missing === "date" && t("We'll tell you the date soon, on this same link.")}
      {missing === "place" && t("We'll tell you the place soon, on this same link.")}
    </p>
  );
}

/**
 * Where and when: City Hall and church for the guests invited there, then the
 * party. Those they come to (`comesTo`) can be put in their calendar.
 */
export function Places({
  link,
  comesTo = () => false,
}: {
  link: RsvpLink;
  comesTo?: (kind: InvitationPlace["kind"]) => boolean;
}) {
  if (link.places)
    return (
      <>
        <InvitationPlaces
          places={link.places}
          under={(place) => comesTo(place.kind) && <AddToCalendar place={place} />}
        />
        <ToFollow link={link} />
      </>
    );
  return hasEventDetails(link.event) ? <EventInfo event={link.event} /> : null;
}
