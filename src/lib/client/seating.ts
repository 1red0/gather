import type { ApiRecord } from "@/lib/client/api";
import { isSpecialGuest } from "@/lib/client/resources";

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
    });
  }
  return parties;
}
