import type { ApiRecord } from "@/lib/client/api";
import { isSpecialGuest } from "@/lib/client/resources";

/** Children coming with a guest: not on the list, but each takes a seat. */
export const childrenOf = (guest: ApiRecord): number => Number(guest.children_count ?? 0);
/** Seats a guest takes: themselves and their children. */
export const seatsOf = (guest: ApiRecord): number => 1 + childrenOf(guest);
/** Seats a group of guests takes. */
export const seatsFor = (guests: ApiRecord[]): number => guests.reduce((sum, guest) => sum + seatsOf(guest), 0);

/** A guest together with their plus-one: they are always seated together. */
export interface Party {
  key: number;
  /** The guest whose table change moves the whole party. */
  holder: ApiRecord;
  /** Holder first, then their plus-one. */
  members: ApiRecord[];
  tableId: number | null;
  locked: boolean;
  declined: boolean;
  /** Children coming with the party. */
  children: number;
  /** Seats the party needs: guests and children. */
  seats: number;
}

/** Groups guests with their plus-ones, sorted by name. */
export function buildParties(guests: ApiRecord[]): Party[] {
  const byId = new Map(guests.map((guest) => [guest.id, guest]));
  const seen = new Set<number>();
  const parties: Party[] = [];
  for (const guest of [...guests].sort((a, b) => a.name.localeCompare(b.name))) {
    if (seen.has(guest.id)) continue;
    const partner =
      guest.partner_id != null ? byId.get(guest.partner_id) : guests.find((other) => other.partner_id === guest.id);
    const members = partner && !seen.has(partner.id) ? [guest, partner] : [guest];
    members.forEach((member) => seen.add(member.id));
    // Whoever brought the plus-one holds the pair.
    const holder = partner && partner.partner_id === guest.id && guest.partner_id == null ? partner : guest;
    parties.push({
      key: Math.min(...members.map((member) => member.id)),
      holder,
      members: holder === guest ? members : [...members].reverse(),
      tableId: holder.table_id ?? null,
      locked: members.some((member) => isSpecialGuest(member.guest_type)),
      declined: members.every((member) => member.rsvp_status === "no"),
      children: members.reduce((sum, member) => sum + childrenOf(member), 0),
      seats: seatsFor(members),
    });
  }
  return parties;
}
