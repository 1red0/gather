import type { Lettering, Look, Material, Palette, UserRole } from "./enums";

/** A wedding the signed-in person can open, as the Weddings page lists it. */
export interface Wedding {
  id: number;
  name: string;
  /** The day of the party, once it is set. */
  date: string | null;
  /** Its colours, to tell it from the others. */
  palette: Palette;
  /** What they may do in it. */
  role: UserRole;
  /** They own it: "My events". The others are "Other people's weddings". */
  mine: boolean;
  /** They were added to it or own it; false only for the master account, which sees the others too. */
  member: boolean;
  /** Who owns it: whoever made it, or was handed it; null when that account is gone. */
  owner: string | null;
  /** May delete it: its owner, the master account or, once the owner's account is gone, any admin. */
  can_delete: boolean;
  /** When it was cancelled; null while it takes place. */
  cancelled_at: number | null;
  /** Who it was offered to, to own, while they haven't answered; told only to those who may hand it over. */
  offered_to: string | null;
  /** It was offered to the person who asks. */
  offered_to_me: boolean;
}

/** A member who could own the wedding. */
export interface NextOwner {
  id: number;
  username: string;
  role: UserRole;
}

/** How long the members can still look at the plan of a cancelled wedding. */
export const CANCELLED_DAYS = 30;

/** The wedding a session has just opened, with its colours, look, lettering and material, so the next page starts in them. */
export interface OpenedWedding {
  id: number;
  palette: Palette;
  look: Look;
  lettering: Lettering;
  material: Material;
}

/**
 * Which wedding the page that asks is showing. All the tabs of a browser share
 * one session, which only knows the wedding opened last: with this, each tab
 * goes on with its own.
 */
export const WEDDING_HEADER = "X-Wedding";

/**
 * Names the open form that adds something. When the answer to a save gets lost,
 * the form is sent again: the server then says what it added the first time
 * (`savedBefore`) instead of adding it twice.
 */
export const SAVE_HEADER = "X-Save-Id";
