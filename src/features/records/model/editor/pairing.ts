import { findPartner, isCouple, isSpecialGuest } from "@/features/guests/model/pairs";
import type { ApiRecord } from "@/shared/client/api";
import { plainText } from "@/shared/client/format";
import type { Guest } from "@/shared/domain/records";

import { guestOf, guestsOf, type FormState, type Subject } from "./form-state";

/** The same list once the form's guest and their plus-one are no longer a pair. */
export function unlinked<T extends Pick<Subject, "config" | "record" | "records">>(about: T): T {
  const id = about.record?.id;
  const apart = (one: ApiRecord): ApiRecord =>
    one.id === id || one.partner_id === id || about.record?.partner_id === one.id
      ? { ...one, partner_id: null, plus_one: false }
      : one;
  return { ...about, record: about.record && apart(about.record), records: about.records.map(apart) };
}

/** What a guest's form is about: who they are, and who they come with. */
export interface GuestFacts {
  /** The guest as stored; null for a new one. */
  guest: Guest | null;
  partner: Guest | undefined;
  /** The bride or the groom, as picked in the form. */
  couple: boolean;
  /** The couple and godparents, who sit at the wedding table and come everywhere. */
  special: boolean;
  /** Becoming a godparent, who always comes. */
  joinsParty: boolean;
  /** No longer a godparent: they need an answer and a seat of their own. */
  leavesParty: boolean;
  /** The bride and groom are added in one go: the form asks for both. */
  addingCouple: boolean;
  bringsPlusOne: boolean;
  /** The guest already on the list picked as plus-one. */
  picked: Guest | undefined;
  /** The one picked gave another answer: the two keep one of them. */
  answersDiffer: boolean;
  /** The other half of the pair, as it will be: the children limit is for the two of them together. */
  companion: Guest | undefined;
  /** A pair gives one gift, recorded on the guest who brings the plus-one: here the other one. */
  giftHolder: Guest | undefined;
}

/** What the type picked in the form makes of the guest. */
function roleFacts(guest: Guest | null, type: unknown) {
  // The other lists have no guest type and no plus-one.
  const couple = isCouple(type);
  const special = isSpecialGuest(type);
  const wasSpecial = isSpecialGuest(guest?.guest_type);
  return { couple, special, joinsParty: special && !couple && !wasSpecial, leavesParty: wasSpecial && !special };
}

/** Whether the couple has to pick an answer for the two: godparents always come. */
const differ = (guest: Guest | null, picked: Guest | undefined): boolean =>
  !!guest &&
  !!picked &&
  ![guest, picked].some(({ guest_type }) => isSpecialGuest(guest_type)) &&
  guest.rsvp_status !== picked.rsvp_status;

export function guestFacts(subject: Subject, form: FormState): GuestFacts {
  const { values, partnerMode, partnerGuestId } = form;
  const guest = guestOf(subject);
  const guests = guestsOf(subject);
  const role = roleFacts(guest, values.guest_type);
  const partner = guest ? findPartner(guest, guests) : undefined;
  const picked = partnerMode === "existing" ? guests.find((item) => String(item.id) === partnerGuestId) : undefined;
  const isNew = !subject.record;
  return {
    ...role,
    guest,
    partner,
    addingCouple: isNew && role.couple,
    bringsPlusOne: isNew && (role.couple || Boolean(values.plus_one)),
    picked,
    answersDiffer: !role.special && differ(guest, picked),
    companion: partner ?? picked,
    giftHolder: isPlusOne(guest) ? partner : undefined,
  };
}

/** Came along with another guest, who holds the pair's gift. */
const isPlusOne = (guest: Guest | null): boolean => !!guest && !isCouple(guest.guest_type) && guest.partner_id === null;

/** Everyone this form puts on the guest list. */
export function addedNames(subject: Subject, form: FormState): string[] {
  if (subject.config.key !== "guests") return [];
  const { guest, partner, bringsPlusOne } = guestFacts(subject, form);
  if (!guest) return [plainText(form.values.name), ...(bringsPlusOne ? [form.plusOne.name] : [])];
  const pairing = partner ? null : newPairing(form);
  return pairing?.new_partner ? [pairing.new_partner.name] : [];
}

/** The plus-one to add to a guest who has none, or null: what the server is told. */
export function newPairing({ partnerMode, partnerGuestId, pairAnswer, newPartner }: FormState) {
  if (partnerMode === "existing")
    return partnerGuestId
      ? { partner_guest_id: Number(partnerGuestId), ...(pairAnswer && { rsvp_status: pairAnswer }) }
      : null;
  return newPartner.name.trim() ? { new_partner: newPartner } : null;
}
