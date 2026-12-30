import type { InvitationDesign } from "@/shared/domain/enums";

/** What the couple chose and wrote (GET /api/v1/invitation, and `card` on an RSVP link). */
export interface InvitationCard {
  design: InvitationDesign;
  names: string;
  message: string | null;
}

/** The invitation as one party gets it. */
export interface GuestCard extends InvitationCard {
  /** The people it is for, by full name. */
  guests: string[];
  /** The wedding day (YYYY-MM-DD). */
  date: string | null;
  /** There is an answer already: its button leads there. */
  answered?: boolean;
}
