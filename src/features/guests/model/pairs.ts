/** The couple, the godparents, and who comes with whom. */
import type { Guest } from "@/shared/domain/records";
import { t } from "@/shared/i18n";

import { searchGuests } from "./guest-search";

/** The guest linked to this one, in either direction. */
export function findPartner(guest: Guest, guests: Guest[]): Guest | undefined {
  if (guest.partner_id != null) return guests.find((other) => other.id === guest.partner_id);
  return guests.find((other) => other.partner_id === guest.id);
}

/** Who of a guest and their plus-one left a message with the answer they share. */
export function messageWriters(guest: Guest, guests: Guest[]): Guest[] {
  return [guest, findPartner(guest, guests)].filter((one) => one !== undefined).filter((one) => one.rsvp_message);
}

/** "Comes with X" on both guests of a pair, or for the couple "Partner of X". */
export function partnerLabel(guest: Guest, guests: Guest[]): string | null {
  const partner = findPartner(guest, guests);
  if (!partner) return null;
  const name = partner.name;
  return isCouple(guest.guest_type) ? t("Partner of {name}", { name }) : t("Comes with {name}", { name });
}

export function isCouple(type: unknown): boolean {
  return type === "bride" || type === "groom";
}

export function isSpecialGuest(type: unknown): boolean {
  return type === "bride" || type === "groom" || type === "godparent";
}

const WEDDING_PARTY = ["bride", "groom", "godparent"];

/** The bride, the groom and the godparents first, then everyone else in the order they were. */
export function weddingPartyFirst<T extends Pick<Guest, "guest_type">>(guests: readonly T[]): T[] {
  const rank = (guest: T) =>
    isSpecialGuest(guest.guest_type) ? WEDDING_PARTY.indexOf(guest.guest_type) : WEDDING_PARTY.length;
  return [...guests].sort((a, b) => rank(a) - rank(b));
}

/** Why a guest with such a name can't be picked: they come with somebody already. */
export function takenGuests(guests: Guest[], query: string): string[] {
  if (!query.trim()) return [];
  return searchGuests(guests, query).flatMap((guest) => {
    const partner = findPartner(guest, guests);
    return partner ? [t("{name} already comes with {partner}", { name: guest.name, partner: partner.name })] : [];
  });
}

/** Who a guest can still be paired with: someone free, and for the bride only the groom. */
export function pairingCandidates(guest: Guest, guests: Guest[]): Guest[] {
  const opposite = guest.guest_type === "bride" ? "groom" : "bride";
  return guests.filter((other) => {
    const owned = guests.some((owner) => owner.partner_id === other.id);
    const available = other.id !== guest.id && other.partner_id == null && !other.plus_one && !owned;
    if (!available) return false;
    return isCouple(guest.guest_type) ? other.guest_type === opposite : !isCouple(other.guest_type);
  });
}

/** Whether all the guests who are ticked one by one come to a ceremony too: then a new one most likely does as well. */
export function everyoneComes(guests: Guest[], field: "attends_church" | "attends_city_hall"): boolean {
  const others = guests.filter(({ guest_type }) => !isSpecialGuest(guest_type));
  return others.length > 0 && others.every((guest) => guest[field]);
}
