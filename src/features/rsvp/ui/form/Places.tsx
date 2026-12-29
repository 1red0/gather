import { hasEventDetails } from "@/shared/client/event-details";
import { EventInfo, InvitationPlaces } from "@/shared/ui/EventInfo";

import type { RsvpLink } from "../../model/rsvp-link";

/** Where and when: City Hall and church for the guests invited there, then the party. */
export function Places({ link }: { link: RsvpLink }) {
  if (link.places) return <InvitationPlaces places={link.places} />;
  return hasEventDetails(link.event) ? <EventInfo event={link.event} /> : null;
}
