import { getEventDetails, type EventDetails } from "@/features/event/server/event";
import {
  coupleOnTheList,
  getInvitationCard,
  invitationPlaces,
  questionsPhone,
  type InvitationCard,
  type InvitationPlace,
} from "@/features/event/server/invitation-settings";
import { previousDate } from "@/features/event/server/date-change";
import { getPalette } from "@/features/event/server/appearance";
import type { DB } from "@/server/db";
import { acrossEvents } from "@/server/db/event-scope";
import { answerChangeDeadline, earliestToday } from "@/shared/domain/dates";
import {
  requiresConfirmedRsvp,
  type Ceremony,
  type CeremonyAnswer,
  type ChildMenu,
  type MenuType,
  type Palette,
  type RsvpStatus,
} from "@/shared/domain/enums";

import { attends, ceremonyAnswerOf, type Guest } from "../guest-model";
import type { Executor } from "../guest-store";
import { findInvitation, invitedMembers, isComingAnywhere, rsvpPlusOne, type FoundInvitation } from "./invited";

interface InvitationGuest {
  id: number;
  name: string;
  menu_type: MenuType;
  /** Their allergies or diet, for the restaurant. */
  diet: string | null;
  rsvp_status: RsvpStatus;
  always_attending: boolean;
  /**
   * They come to at least one place: the party, or a ceremony they are invited
   * to (someone who comes only to a ceremony has rsvp_status "no"). True for
   * everyone on an invitation not answered yet.
   */
  coming: boolean;
}

export interface Invitation {
  /** The people invited on this link by name, A to Z (not a plus-one named here), each with their own answer. */
  guests: InvitationGuest[];
  responded_at: number | null;
  /** The invitation has a yes or no answer (from the link or set by the couple). */
  answered: boolean;
  /** The couple set that answer: nobody on the invitation has answered here. */
  answered_by_couple: boolean;
  /** Last day (YYYY-MM-DD) the link takes an answer; null without an event date. */
  change_deadline: string | null;
  /** False once the deadline has passed: the link then only shows the answer the couple has. */
  can_change: boolean;
  /** The wedding's colours, for the page. */
  palette: Palette;
  /** What the link opens with before the form; null opens the form. */
  card: InvitationCard | null;
  /** Whose wedding it is, as they wrote it on the invitation or from the guest list; null while neither says. */
  couple: string | null;
  /** When and where the party is: the same for every invitation. */
  event: Pick<EventDetails, "event_date" | "event_time" | "location_name" | "location_address" | "location_url">;
  /** Whom they call with questions; null when the couple wrote no phone for that. */
  questions_phone: string | null;
  /** The party's date before the couple changed it, until these guests answer again; null when it stayed. */
  previous_date: string | null;
  /** Every place on this invitation in the order of the day: ceremonies its guests attend, then the party. */
  places: InvitationPlace[];
  /** Their answer for each ceremony on the invitation (null: not answered yet). */
  ceremony_answers: Partial<Record<Ceremony, CeremonyAnswer | null | undefined>>;
  /** Children coming: what the couple entered, or the guests' own answer. */
  children_count: number;
  /** Each child's menu, one per child. */
  children_menus: ChildMenu[];
  /** Whoever comes alone may bring a plus-one and name them here. */
  plus_one_allowed: boolean;
  /** The plus-one named on this link (not listed in `guests`) and the guest who brings them. */
  plus_one: { id: number; name: string; menu_type: MenuType; diet: string | null; with_guest_id: number } | null;
  /** The message they left the couple with their answer. */
  message: string | null;
}

/** What guests see of the party: the place itself, not the planner's venue record. */
function guestEventView(event: EventDetails): Invitation["event"] {
  const { event_date, event_time, location_name, location_address, location_url } = event;
  return { event_date, event_time, location_name, location_address, location_url };
}

/** The ceremonies among these places. */
export const ceremoniesIn = (places: InvitationPlace[]): Ceremony[] =>
  places.map(({ kind }) => kind).filter((kind) => kind !== "restaurant");

/** Someone who doesn't come answers no everywhere, so this is the answer of those who come. */
function sharedAnswer(members: Guest[], ceremony: Ceremony): CeremonyAnswer | null {
  const answers = members.filter((guest) => attends(guest, ceremony)).map((guest) => ceremonyAnswerOf(guest, ceremony));
  return answers.includes("yes") ? "yes" : (answers[0] ?? null);
}

function guestsOn(found: FoundInvitation, answered: boolean): InvitationGuest[] {
  return invitedMembers(found)
    .sort((a, b) => a.name.localeCompare(b.name, "ro") || a.id - b.id)
    .map((guest) => ({
      id: guest.id,
      name: guest.name,
      menu_type: guest.menu_type,
      diet: guest.diet,
      rsvp_status: guest.rsvp_status,
      always_attending: requiresConfirmedRsvp(guest.guest_type),
      coming: !answered || isComingAnywhere(guest),
    }));
}

function plusOneOn(found: FoundInvitation): Invitation["plus_one"] {
  const plusOne = rsvpPlusOne(found);
  if (!plusOne) return null;
  const { id, name, menu_type, diet } = plusOne.guest;
  return { id, name, menu_type, diet, with_guest_id: plusOne.with.id };
}

/** What the people on the link see. */
export async function toInvitation(db: Executor, found: FoundInvitation): Promise<Invitation> {
  const { holder, members } = found;
  const event = await getEventDetails(db);
  const answered = holder.rsvp_responded_at !== null && holder.rsvp_status !== "pending";
  const deadline = answerChangeDeadline(event.event_date);
  const card = await getInvitationCard(db);
  const places = invitationPlaces(event, {
    church: members.some((guest) => guest.attends_church),
    city_hall: members.some((guest) => guest.attends_city_hall),
  });
  return {
    guests: guestsOn(found, answered),
    responded_at: holder.rsvp_responded_at,
    answered,
    answered_by_couple: answered && !members.some((guest) => guest.rsvp_by_link),
    change_deadline: deadline,
    // After the deadline only the couple changes answers, in the guest editor.
    can_change: deadline === null || earliestToday() <= deadline,
    palette: await getPalette(db),
    card,
    couple: card?.names ?? (await coupleOnTheList(db)),
    event: guestEventView(event),
    questions_phone: await questionsPhone(db),
    previous_date: await previousDate(db, holder.rsvp_responded_at),
    places,
    ceremony_answers: Object.fromEntries(ceremoniesIn(places).map((kind) => [kind, sharedAnswer(members, kind)])),
    children_count: members.reduce((sum, { children_count }) => sum + children_count, 0),
    children_menus: members.flatMap(({ children_menus }) => children_menus),
    plus_one_allowed: true,
    plus_one: plusOneOn(found),
    message: holder.rsvp_message,
  };
}

/** The wedding an RSVP link belongs to, or undefined when the token is unknown. The rest of the request is about that one. */
export const weddingOfLink = (db: DB, token: string) =>
  acrossEvents(db)
    .selectFrom("guests")
    .innerJoin("events", "events.id", "guests.event_id")
    .select(["events.id", "events.cancelled_at"])
    .where("rsvp_token", "=", token)
    .executeTakeFirst();

/** The invitation behind a link, or null when the token is unknown. */
export async function getInvitation(db: DB, token: string): Promise<Invitation | null> {
  const found = await findInvitation(db, token);
  return found && toInvitation(db, found);
}
