import type { EventDetails, InvitationPlace } from "@/shared/client/event-details";
import type { ChildMenu, MenuType, Palette } from "@/shared/domain/enums";

import type { InvitationCard } from "./invitation-card";

export type Answer = "yes" | "no";
export type Ceremony = Exclude<InvitationPlace["kind"], "restaurant">;

export interface InvitedGuest {
  id: number;
  name: string;
  menu_type: MenuType;
  /** Their allergies or diet, for the restaurant. */
  diet?: string | null;
  rsvp_status: Answer | "pending";
  always_attending: boolean;
  /** They come to the party or a ceremony (true on an invitation not answered yet). */
  coming?: boolean;
}

/** What a link answers with. */
export interface RsvpLink {
  guests: InvitedGuest[];
  responded_at: number | null;
  answered: boolean;
  /** The couple set that answer, from what the guests told them. */
  answered_by_couple?: boolean;
  change_deadline: string | null;
  can_change: boolean;
  /** The wedding's colours. */
  palette: Palette;
  /** What the link opens with before the form, when the couple picked something. */
  card?: InvitationCard | null;
  /** The couple's names; null while the app doesn't know them. */
  couple?: string | null;
  event?: EventDetails;
  /** Whom to call with questions, when the couple wrote a phone. */
  questions_phone?: string | null;
  /** The party's date before the couple changed it, until these guests answer again. */
  previous_date?: string | null;
  /** The ceremonies this invitation's guests attend, then the party. */
  places?: InvitationPlace[];
  /** Their answer for each ceremony on the invitation. */
  ceremony_answers?: Partial<Record<Ceremony, Answer | null>>;
  /** Children coming: what the couple entered, or the guests' own answer. */
  children_count?: number;
  /** Each child's menu, one per child. */
  children_menus?: ChildMenu[];
  /** Whether whoever comes alone may bring a plus-one, named here. */
  plus_one_allowed?: boolean;
  /** The plus-one named on this link, and the invited guest who brings them. */
  plus_one?: {
    id: number;
    name: string;
    menu_type: MenuType;
    diet?: string | null;
    with_guest_id?: number | null;
  } | null;
  /** The message they left the couple. */
  message?: string | null;
}

/** The guest comes somewhere: to the party, or only to a ceremony (then their rsvp_status is "no"). */
export const isComing = (guest: InvitedGuest): boolean => guest.coming ?? guest.rsvp_status !== "no";

/** The couple and godparents always attend; they only choose menus. */
export const alwaysComes = (link: RsvpLink): boolean => link.guests.some((guest) => guest.always_attending);

export const isForSeveral = (link: RsvpLink): boolean => link.guests.length > 1;

/** Full names: the list may hold "Surname Given" or "Given Surname". */
export const namesOn = (link: RsvpLink): string => link.guests.map((guest) => guest.name).join(" & ");

/** The ceremonies on the invitation, in the order of the day. */
export const ceremoniesOf = (link: RsvpLink): Ceremony[] =>
  (link.places ?? []).map((place) => place.kind).filter((kind): kind is Ceremony => kind !== "restaurant");

/** The answer as it was sent: who comes, and where. */
export function sentAnswer(link: RsvpLink) {
  const toParty = link.guests.some((guest) => guest.rsvp_status !== "no");
  const comesTo = (place: InvitationPlace["kind"]) =>
    place === "restaurant" ? toParty : link.ceremony_answers?.[place] === "yes";
  // Whoever comes (to the party, or only to a ceremony), then the plus-one; whoever comes nowhere is named apart.
  const attending = link.guests.filter((guest) => (toParty ? guest.rsvp_status !== "no" : isComing(guest)));
  return {
    toParty,
    comesTo,
    anywhere: toParty || ceremoniesOf(link).some(comesTo),
    people: [...attending, ...(link.plus_one ? [link.plus_one] : [])],
    declined: link.guests.filter((guest) => !isComing(guest)),
  };
}
