/** How many weddings an account may own: what the browser and the server share. Those shared with it don't count. */

/** Until the master account chooses another number. */
export const DEFAULT_WEDDINGS_PER_ACCOUNT = 3;

/** It only keeps a slip of the finger out. */
export const MAX_WEDDINGS_PER_ACCOUNT = 1000;

/** The usual limit, for accounts that weren't given one of their own. */
export interface UsualWeddingLimit {
  limit: number;
}

/** The signed-in person's limit. */
export interface OwnWeddingLimit {
  /** Null for the master account, which has none. */
  limit: number | null;
  /** Who to ask for more; null when the server names nobody. */
  contact_email: string | null;
}
