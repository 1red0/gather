import type { UserRole } from "./enums";
import type { Access } from "./members";

/** How long an invite link works. */
export const INVITE_DAYS = 7;

/** The longest name on an invite link. */
export const MAX_INVITE_NAME = 80;

/** An invite link that nobody used yet, as the Members page lists it. The link itself can't be read again. */
export interface Invite extends Access {
  id: number;
  /** Who it is for, as whoever made it wrote it down. */
  name: string | null;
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
  /** The username of who made the link; null for someone who isn't a member, like the master account. */
  from: string | null;
  role: UserRole;
  expires_at: number;
  /** Who is signed in in this browser, if anyone. */
  username: string | null;
  /** That person can already open the wedding, so the link does nothing for them. */
  joined: boolean;
  /** They joined through this very link, which works for nobody else now. */
  used: boolean;
}
