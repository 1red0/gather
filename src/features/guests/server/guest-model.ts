import type { GuestRow } from "@/server/db/tables/guests";
import {
  CEREMONY_ANSWER_COLUMN,
  CEREMONY_COLUMN,
  CHILD_MENU_TYPES,
  childMenusFor,
  isCoupleType,
  type ChildMenu,
  type Ceremony,
  type CeremonyAnswer,
  type GuestSide,
  type GuestType,
  type MenuType,
  type RsvpStatus,
} from "@/shared/domain/enums";
import { NO_GIFT, type Gift } from "@/shared/domain/gifts";

/** A guest as returned by the API. */
export interface Guest {
  id: number;
  name: string;
  guest_type: GuestType;
  guest_side: GuestSide;
  phone: string | null;
  partner_id: number | null;
  plus_one: boolean;
  rsvp_status: RsvpStatus;
  table_id: number | null;
  menu_type: MenuType;
  /** Money gift received, in RON and in EUR. Always null for the bride and groom. */
  gift_amount: number | null;
  gift_amount_eur: number | null;
  /** Token of the guest's RSVP link, once one was created. */
  rsvp_token: string | null;
  /** When the guest last answered through their RSVP link (epoch ms). */
  rsvp_responded_at: number | null;
  /** The answer came through the link; false for one the couple set. */
  rsvp_by_link: boolean;
  /** The couple sent them their link, or copied it to send it. */
  rsvp_sent: boolean;
  /** Invited to the church ceremony; everyone comes to the restaurant. */
  attends_church: boolean;
  /** Invited to the civil ceremony at City Hall. */
  attends_city_hall: boolean;
  /** Their answer for the church ceremony through their RSVP link; null until they answer. */
  church_answer: CeremonyAnswer | null;
  /** Their answer for City Hall; null until they answer. */
  city_hall_answer: CeremonyAnswer | null;
  /** Children coming with this guest: not guests on the list, but seats. */
  children_count: number;
  /** Each child's menu, one per child. */
  children_menus: ChildMenu[];
  /** This plus-one was named by their guest on the RSVP link. */
  added_by_rsvp: boolean;
  /** Allergies or a diet, for the restaurant; on the RSVP link too, where the guest can change it. */
  diet: string | null;
  /** Private notes for the couple; never on the RSVP link. */
  notes: string | null;
  /** The message the guest left with their RSVP answer; only they write it. */
  rsvp_message: string | null;
  /** The guest holding the RSVP link this guest answers on after leaving that holder's pair there (one came, the other didn't). */
  rsvp_group_id: number | null;
}

function parseChildMenus(value: string | null | undefined): ChildMenu[] {
  if (!value) return [];
  try {
    const list: unknown = JSON.parse(value);
    return Array.isArray(list)
      ? list.map((menu) => (CHILD_MENU_TYPES.includes(menu as ChildMenu) ? (menu as ChildMenu) : "child"))
      : [];
  } catch {
    return [];
  }
}

/** One stored for the bride or groom, from when that was possible, counts nowhere and goes at their next save. */
const giftOf = ({ guest_type, gift_amount, gift_amount_eur }: GuestRow): Gift =>
  isCoupleType(guest_type) ? NO_GIFT : { gift_amount, gift_amount_eur };

export function toGuest(row: GuestRow): Guest {
  return {
    id: row.id,
    name: row.name,
    guest_type: row.guest_type,
    guest_side: row.guest_side,
    phone: row.phone,
    partner_id: row.partner_id,
    plus_one: Boolean(row.plus_one),
    rsvp_status: row.rsvp_status,
    table_id: row.table_id,
    menu_type: row.menu_type,
    ...giftOf(row),
    rsvp_token: row.rsvp_token ?? null,
    rsvp_responded_at: row.rsvp_responded_at == null ? null : Number(row.rsvp_responded_at),
    rsvp_by_link: Boolean(row.rsvp_by_link),
    rsvp_sent: Boolean(row.rsvp_sent),
    attends_church: Boolean(row.attends_church),
    attends_city_hall: Boolean(row.attends_city_hall),
    church_answer: row.church_answer ?? null,
    city_hall_answer: row.city_hall_answer ?? null,
    children_count: row.children_count,
    children_menus: childMenusFor(row.children_count, parseChildMenus(row.children_menus)),
    added_by_rsvp: Boolean(row.added_by_rsvp),
    diet: row.diet ?? null,
    notes: row.notes ?? null,
    rsvp_message: row.rsvp_message ?? null,
    rsvp_group_id: row.rsvp_group_id ?? null,
  };
}

/** Whether a guest is invited to a ceremony, and what they answered. */
export const attends = (guest: Guest, ceremony: Ceremony): boolean => guest[CEREMONY_COLUMN[ceremony]];
export const ceremonyAnswerOf = (guest: Guest, ceremony: Ceremony): CeremonyAnswer | null =>
  guest[CEREMONY_ANSWER_COLUMN[ceremony]];
