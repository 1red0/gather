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
  /** They own it: "My events". The others are "Shared with me". */
  mine: boolean;
  /** They were added to it or own it; false only for the master account, which sees the others too. */
  member: boolean;
  /** Who owns it: whoever made it, or was handed it; null when that account is gone. */
  owner: string | null;
  /** May delete it: its owner, the master account or, once the owner's account is gone, any admin. */
  can_delete: boolean;
}

/** The wedding a session has just opened, with its colours, look, lettering and material, so the next page starts in them. */
export interface OpenedWedding {
  id: number;
  palette: Palette;
  look: Look;
  lettering: Lettering;
  material: Material;
}

/** The answer when a page still shows the wedding that was open before (see WEDDING_HEADER). */
export const OTHER_WEDDING_MESSAGE = "Another wedding was opened in this browser. Reload the page to continue";

/**
 * Which wedding the page that asks is showing. All the tabs of a browser share
 * one session, so without it a tab left open on one wedding would add its
 * guests to whichever wedding another tab opened since.
 */
export const WEDDING_HEADER = "X-Wedding";
