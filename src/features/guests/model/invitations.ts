/** Who gets an invitation, and how far each is. */
import type { Guest } from "@/shared/domain/records";

import { findPartner, isSpecialGuest } from "./pairs";
import { rsvpLinkState } from "./rsvp-link-state";

export type InvitationStep = "to_send" | "sent" | "answered";

export const INVITATION_STEPS: readonly InvitationStep[] = ["to_send", "sent", "answered"];

/** One link: a guest alone, or two who share it. */
export interface Invited {
  guest: Guest;
  partner: Guest | undefined;
  step: InvitationStep;
}

function stepOf(guest: Guest, partner: Guest | undefined, guests: Guest[]): InvitationStep {
  const both = partner ? [guest, partner] : [guest];
  if (both.some((one) => one.rsvp_responded_at != null || one.rsvp_status !== "pending")) return "answered";
  return rsvpLinkState(guest, guests) === "none" ? "to_send" : "sent";
}

/** Everyone who gets a link, each pair once, by the guest who brings the other. The couple and godparents get none. */
export function invitedOf(guests: Guest[]): Invited[] {
  return guests.flatMap((guest) => {
    const partner = findPartner(guest, guests);
    const isBrought = partner !== undefined && guest.partner_id === null;
    if (isSpecialGuest(guest.guest_type) || isBrought) return [];
    return [{ guest, partner, step: stepOf(guest, partner, guests) }];
  });
}
