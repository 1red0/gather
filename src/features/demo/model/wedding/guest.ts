/** Adds one of the demo's guests, and whoever comes with them. */
import {
  requiresConfirmedRsvp,
  type ChildMenu,
  type GuestSide,
  type GuestType,
  type RsvpStatus,
} from "@/shared/domain/enums";

import type { DemoGuest } from "../blank-rows";
import type { WeddingWriter } from "./writer";

interface Invited {
  name: string;
  type: GuestType;
  side: GuestSide;
  /** Yes, unless it says otherwise. */
  rsvp?: RsvpStatus;
  table: number | null;
  veg?: boolean;
  /** The plus-one's name. */
  with?: string;
  partnerVeg?: boolean;
  /** One menu per child. */
  children?: ChildMenu[];
  church?: boolean;
  cityHall?: boolean;
  diet?: string;
  notes?: string;
  message?: string;
}

/** Two guests never answered at the same moment. */
const BETWEEN_ANSWERS = 7_400_000;

const menuType = (vegetarian = false) => (vegetarian ? "vegetarian" : "standard");

/** Whoever comes to a ceremony answers for it as for the party. The couple and godparents are always at both. */
function ceremonyFields(type: GuestType, rsvp: RsvpStatus, comes: boolean) {
  const special = requiresConfirmedRsvp(type);
  return { attends: special || comes, answer: comes && !special && rsvp !== "pending" ? rsvp : null };
}

/** What a plus-one has in common with their guest. */
function sharedFields({ type, side, rsvp = "yes", table, church = false, cityHall = false }: Invited) {
  const atChurch = ceremonyFields(type, rsvp, church);
  const atCityHall = ceremonyFields(type, rsvp, cityHall);
  return {
    guest_type: type,
    guest_side: side,
    rsvp_status: rsvp,
    table_id: table,
    attends_church: atChurch.attends,
    attends_city_hall: atCityHall.attends,
    church_answer: atChurch.answer,
    city_hall_answer: atCityHall.answer,
  };
}

/** Whoever left a message or answered did it through their RSVP link. */
function answerFields({ type, rsvp = "yes", message }: Invited, number: number) {
  const answered = !!message || (!requiresConfirmedRsvp(type) && rsvp !== "pending");
  return {
    rsvp_message: message ?? null,
    rsvp_responded_at: answered ? Date.now() - (number + 1) * BETWEEN_ANSWERS : null,
    rsvp_by_link: answered,
    rsvp_sent: answered,
    rsvp_token: answered ? `demo-${number}` : null,
  };
}

export function addDemoGuest({ rows, add }: WeddingWriter, invited: Invited): DemoGuest {
  const { name, veg, with: partner, partnerVeg, children = [], diet = null, notes = null } = invited;
  const shared = sharedFields(invited);
  const guest = add("guests", {
    ...shared,
    ...answerFields(invited, rows.guests.length + 1),
    name,
    menu_type: menuType(veg),
    plus_one: !!partner,
    children_count: children.length,
    children_menus: children,
    diet,
    notes,
  });
  if (partner) guest.partner_id = add("guests", { ...shared, name: partner, menu_type: menuType(partnerVeg) }).id;
  return guest;
}
