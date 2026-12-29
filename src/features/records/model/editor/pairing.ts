import { findPartner, isCouple, isSpecialGuest } from "@/features/guests/model/pairs";
import type { Guest } from "@/shared/domain/records";

import { guestOf, guestsOf, type FormState, type Subject } from "./form-state";

/** What a guest's form is about: who they are, and who they come with. */
export interface GuestFacts {
  /** The guest as stored; null for a new one. */
  guest: Guest | null;
  partner: Guest | undefined;
  /** The bride or the groom, as picked in the form. */
  couple: boolean;
  /** The couple and godparents, who sit at the wedding table and come everywhere. */
  special: boolean;
  /** The bride and groom are added in one go: the form asks for both. */
  addingCouple: boolean;
  bringsPlusOne: boolean;
  /** The guest already on the list picked as plus-one. */
  picked: Guest | undefined;
  /** The other half of the pair, as it will be: the children limit is for the two of them together. */
  companion: Guest | undefined;
  /** A pair gives one gift, recorded on the guest who brings the plus-one: here the other one. */
  giftHolder: Guest | undefined;
}

export function guestFacts(subject: Subject, form: FormState): GuestFacts {
  const { values, partnerMode, partnerGuestId } = form;
  const guest = guestOf(subject);
  const guests = guestsOf(subject);
  // The other lists have no guest type and no plus-one.
  const couple = isCouple(values.guest_type);
  const partner = guest ? findPartner(guest, guests) : undefined;
  const picked = partnerMode === "existing" ? guests.find((item) => String(item.id) === partnerGuestId) : undefined;
  const isNew = !subject.record;
  return {
    guest,
    partner,
    couple,
    special: isSpecialGuest(values.guest_type),
    addingCouple: isNew && couple,
    bringsPlusOne: isNew && (couple || Boolean(values.plus_one)),
    picked,
    companion: partner ?? picked,
    giftHolder: isPlusOne(guest) ? partner : undefined,
  };
}

/** Came along with another guest, who holds the pair's gift. */
const isPlusOne = (guest: Guest | null): boolean => !!guest && !isCouple(guest.guest_type) && guest.partner_id === null;

/** The plus-one to add to a guest who has none, or null: what the server is told. */
export function newPairing({ partnerMode, partnerGuestId, newPartner }: FormState) {
  if (partnerMode === "existing") return partnerGuestId ? { partner_guest_id: Number(partnerGuestId) } : null;
  return newPartner.name.trim() ? { new_partner: newPartner } : null;
}
