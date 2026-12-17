import type { GuestRow } from "@/lib/db/types";
import type { CeremonyAnswer, GuestSide, GuestType, MenuType, RsvpStatus } from "@/lib/domain/enums";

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
  /** Money gift received (RON). */
  gift_amount: number | null;
  /** Token of the guest's RSVP link, once one was created. */
  rsvp_token: string | null;
  /** When the guest last answered through their RSVP link (epoch ms). */
  rsvp_responded_at: number | null;
  /** Invited to the church ceremony; everyone comes to the restaurant. */
  attends_church: boolean;
  /** Invited to the civil ceremony at City Hall. */
  attends_city_hall: boolean;
  /** Their answer for the church ceremony through their RSVP link; null until they answer. */
  church_answer: CeremonyAnswer | null;
  /** Their answer for City Hall; null until they answer. */
  city_hall_answer: CeremonyAnswer | null;
}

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
    gift_amount: row.gift_amount == null ? null : Number(row.gift_amount),
    rsvp_token: row.rsvp_token ?? null,
    rsvp_responded_at: row.rsvp_responded_at == null ? null : Number(row.rsvp_responded_at),
    attends_church: Boolean(row.attends_church),
    attends_city_hall: Boolean(row.attends_city_hall),
    church_answer: row.church_answer ?? null,
    city_hall_answer: row.city_hall_answer ?? null,
  };
}
