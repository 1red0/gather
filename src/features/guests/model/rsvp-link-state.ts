import type { Guest } from "@/shared/domain/records";

import { findPartner } from "./pairs";

/** Where a guest's RSVP link stands: none yet, created but no reply, or replied. */
export type RsvpLinkState = "none" | "sent" | "replied";

/**
 * A plus-one shares their guest's link, which only one of the two holds, so the
 * partner's token counts too. Someone who answered apart from their pair stays
 * on that link (`rsvp_group_id`), and so does the plus-one they bring.
 */
export function rsvpLinkState(record: Guest, records: Guest[]): RsvpLinkState {
  if (record.rsvp_responded_at != null) return "replied";
  const partner = findPartner(record, records);
  if (
    record.rsvp_token != null ||
    record.rsvp_group_id != null ||
    partner?.rsvp_token != null ||
    partner?.rsvp_group_id != null
  )
    return "sent";
  return "none";
}
