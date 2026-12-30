import type { ReceiptAccess, UserRole } from "./enums";

/** How long an invite link works. */
export const INVITE_DAYS = 7;

/** An invite link that nobody used yet, as the Members page lists it. The link itself can't be read again. */
export interface Invite {
  id: number;
  role: UserRole;
  receipts: ReceiptAccess;
  expires_at: number;
}

/** A new invite with its token: the only time it can be read. */
export interface NewInvite {
  invite: Invite;
  token: string;
}

/** What an invite link shows whoever opens it. */
export interface Invitation {
  wedding: string;
  role: UserRole;
  expires_at: number;
  /** Who is signed in in this browser, if anyone. */
  username: string | null;
  /** That person can already open the wedding, so the link does nothing for them. */
  joined: boolean;
  /** They joined through this very link, which works for nobody else now. */
  used: boolean;
}
