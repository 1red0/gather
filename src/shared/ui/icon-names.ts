/** Which icon marks each kind of thing, so the same drawing means the same everywhere. */

/** Sidebar icon of each budget category, so the same drawing marks it everywhere. */
export const CATEGORY_ICON: Record<string, string> = {
  Venue: "venues",
  Attire: "attire",
  Decor: "decor",
  Entertainment: "entertainment",
  "Photo + video": "photo",
  Other: "other",
};

/** Icon of each other-expense category. */
export const OTHER_EXPENSE_ICON: Record<string, string> = {
  rings: "rings",
  invitations: "invitations",
  beauty: "beauty",
  transport: "transport",
  favors: "favors",
  documents: "documents",
  other: "other",
};

/** Icon of each attire category. */
export const ATTIRE_ICON: Record<string, string> = {
  dress: "dress",
  suit: "suit",
  shirt: "shirt",
  shoes: "shoes",
  accessories: "accessories",
  jewelry: "jewelry",
  alterations: "alterations",
  other: "attire",
};

/** Icon of each decor category. */
export const DECOR_ICON: Record<string, string> = {
  flowers: "flowers",
  lighting: "lighting",
  candles: "candles",
  textiles: "textiles",
  tableware: "tableware",
  furniture: "furniture",
  backdrop: "backdrop",
  signage: "signage",
  other: "decor",
};

/** Icon of each kind of entertainment and of photo + video service, which share the "type" field. */
export const SERVICE_ICON: Record<string, string> = {
  music: "entertainment",
  objects: "box",
  photography: "photo",
  videography: "video",
  photo_video: "photo",
  other: "sparkle",
};

/** Icon of each kind of guest. */
export const GUEST_ICON: Record<string, string> = {
  family: "family",
  friend: "heart",
  godparent: "candles",
  bride: "dress",
  groom: "suit",
};
