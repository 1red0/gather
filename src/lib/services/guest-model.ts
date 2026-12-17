import type { GuestRow } from "@/lib/db/types";
import type { GuestSide, GuestType, MenuType, RsvpStatus } from "@/lib/domain/enums";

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
  };
}
