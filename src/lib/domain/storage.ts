/** The space for receipts: what the browser and the server share. Amounts are in bytes unless they say MB. */

export const MB = 1024 * 1024;

/** What a wedding may keep until the master account gives it another limit. */
export const DEFAULT_WEDDING_LIMIT_MB = 128;

/** More than any plan the app could run on: it only keeps a slip of the finger out. */
export const MAX_STORAGE_MB = 1_000_000;

/** The space of the wedding that is open, for its admins. */
export interface WeddingStorage {
  /** Removed files count until they are deleted for good. */
  used: number;
  /** The part of `used` that is removed files. */
  removed: number;
  limit: number;
  /** Who to ask for more; null when the server names nobody. */
  contact_email: string | null;
}

/** The space of the whole app and how it is shared out, for the master account. */
export interface StorageOverview {
  /** What all the weddings may keep together. */
  total: number;
  used: number;
  weddings: Array<{ id: number; used: number; limit: number }>;
}

/** What the weddings can count on, all but `except`: their limit, or what they already keep when that is more. */
export const givenAway = ({ weddings }: StorageOverview, except?: number): number =>
  weddings.filter(({ id }) => id !== except).reduce((sum, { used, limit }) => sum + Math.max(used, limit), 0);

/** The most a wedding can be given without promising the same space twice, in whole MB; 0 when the others have it all. */
export const mostToGive = (overview: StorageOverview, wedding?: number): number =>
  Math.max(0, Math.floor((overview.total - givenAway(overview, wedding)) / MB));
