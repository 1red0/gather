export const GUEST_TYPES = ["family", "friend", "godparent", "bride", "groom"] as const;
export const GUEST_SIDES = ["bride", "groom", "both", "none"] as const;
export const MENU_TYPES = ["standard", "vegetarian"] as const;
export const RSVP_STATUSES = ["yes", "no", "pending"] as const;
export const TABLE_TYPES = ["guests", "parents", "wedding_party"] as const;
export const DRINKS_PRICE_MODES = ["fixed_per_person", "average_per_person"] as const;
export const ATTIRE_TYPES = ["bride", "groom", "common"] as const;
/** What an attire item is, so it reads the same in Romanian and English. */
export const ATTIRE_CATEGORIES = [
  "dress",
  "suit",
  "shirt",
  "shoes",
  "accessories",
  "jewelry",
  "alterations",
  "other",
] as const;
export const DECORATION_TYPES = [
  "flowers",
  "lighting",
  "candles",
  "textiles",
  "tableware",
  "furniture",
  "backdrop",
  "signage",
  "other",
] as const;
export const ENTERTAINMENT_TYPES = ["music", "objects", "other"] as const;
export const PHOTO_VIDEO_TYPES = ["photography", "videography", "photo_video", "other"] as const;
/** Kinds of other expenses, so the list and the budget can be grouped. */
export const OTHER_EXPENSE_CATEGORIES = [
  "rings",
  "invitations",
  "beauty",
  "transport",
  "favors",
  "documents",
  "other",
] as const;
/** Where the talks with a vendor stand. Only what is booked counts in the budget; the rest is there to compare. */
export const BOOKING_STATUSES = ["asked", "offer", "booked", "declined"] as const;
export type BookingStatus = (typeof BOOKING_STATUSES)[number];
/** What a purchase is while nothing else was said. */
export const DEFAULT_BOOKING: BookingStatus = "booked";
/** What a venue is used for: the party (restaurant), the religious or the civil ceremony. */
export const VENUE_TYPES = ["restaurant", "church", "city_hall"] as const;
/** The ceremonies only some guests attend; everyone comes to the restaurant. */
export const CEREMONIES = ["church", "city_hall"] as const;
/** Where an invitation can lead: a ceremony or the party. */
export const INVITATION_PLACES = ["restaurant", ...CEREMONIES] as const;

/** The wedding's colours; green is how the app looks until the couple picks another. */
export const PALETTES = ["green", "blue", "red", "orange"] as const;
export type Palette = (typeof PALETTES)[number];

/** How the app is decorated, in the order the picker shows them. */
export const LOOKS = ["vine-numbers", "vine", "leaves", "numbers", "save-the-date", "plain"] as const;
export type Look = (typeof LOOKS)[number];
/** The look of a wedding that hasn't picked one. */
export const DEFAULT_LOOK: Look = "vine-numbers";

/** How much of the app is in calligraphic letters, whatever the look: nothing, the titles, the headings and short texts too, or everything. */
export const LETTERINGS = ["simple", "script", "script-more", "script-all"] as const;
export type Lettering = (typeof LETTERINGS)[number];

/** What pages and cards look made of, whatever the look: plain colour until the couple picks the painted paper. */
export const MATERIALS = ["smooth", "watercolour"] as const;
export type Material = (typeof MATERIALS)[number];

/** The invitations a guest's link can open with, in the order the picker shows them. Without one it opens the form. */
export const INVITATION_DESIGNS = [
  "cats-heart",
  "cats-vine",
  "cats-paws",
  "cats-postcard",
  "wreath",
  "vines",
  "meadow",
  "flower-heart",
  "hearts",
  "envelope",
  "flower-postcard",
] as const;
export type InvitationDesign = (typeof INVITATION_DESIGNS)[number];
export const MAX_COUPLE_NAMES = 80;
export const MAX_INVITATION_MESSAGE = 160;

/**
 * What a child eats: the children's standard menu ("child") or the children's
 * vegetarian menu. (Older answers with "standard" are read as "child".)
 */
export const CHILD_MENU_TYPES = ["child", "vegetarian"] as const;
/** Children one invitation may bring: a guest and their plus-one together. */
export const MAX_CHILDREN = 10;
/** Longest message a guest can leave with their RSVP answer. */
export const MAX_RSVP_MESSAGE_LENGTH = 1000;
/** Longest text about a guest's allergies or diet: it has to fit on the restaurant's lists. */
export const MAX_DIET_LENGTH = 200;

/** Tables whose rows cost money and list their payments. */
export const PAID_TABLES = [
  "venues",
  "attires",
  "decorations",
  "entertainments",
  "photo_videos",
  "other_expenses",
] as const;
export type PaidTable = (typeof PAID_TABLES)[number];

/**
 * "admin" does everything, and manages who has an account and what they may do;
 * "editor" changes the whole plan; "viewer" sees it and changes nothing.
 */
export const USER_ROLES = ["admin", "editor", "viewer"] as const;
export type UserRole = (typeof USER_ROLES)[number];

/** What an account may do with receipts: nothing, open them, or also add and remove them. */
export const RECEIPT_ACCESS = ["none", "see", "manage"] as const;
export type ReceiptAccess = (typeof RECEIPT_ACCESS)[number];

/** Whether an account sees what things cost: prices, payments, the budget and the guests' gifts. */
export const BUDGET_ACCESS = ["none", "see"] as const;
export type BudgetAccess = (typeof BUDGET_ACCESS)[number];

export type GuestType = (typeof GUEST_TYPES)[number];
export type GuestSide = (typeof GUEST_SIDES)[number];
export type MenuType = (typeof MENU_TYPES)[number];
export type ChildMenu = (typeof CHILD_MENU_TYPES)[number];

/** One menu per child: keeps the chosen ones, fills the rest with the children's menu. */
export function childMenusFor(count: number, menus: readonly ChildMenu[] = []): ChildMenu[] {
  return Array.from({ length: count }, (_, index) => menus[index] ?? "child");
}
export type RsvpStatus = (typeof RSVP_STATUSES)[number];
export type TableType = (typeof TABLE_TYPES)[number];
/** How a table looks on the room plan. */
export const TABLE_SHAPES = ["round", "long"] as const;
export type TableShape = (typeof TABLE_SHAPES)[number];
/** Things in the room besides tables. */
export const ROOM_FEATURE_KINDS = [
  "dance_floor",
  "stage",
  "dj",
  "bar",
  "buffet",
  "cake",
  "candy_bar",
  "salt_bar",
  "gentlemens_corner",
  "photo_corner",
  "entrance",
  "wall",
  "round_pillar",
  "square_pillar",
  "other",
] as const;
export type RoomFeatureKind = (typeof ROOM_FEATURE_KINDS)[number];
export type DrinksPriceMode = (typeof DRINKS_PRICE_MODES)[number];
export type AttireType = (typeof ATTIRE_TYPES)[number];
export type AttireCategory = (typeof ATTIRE_CATEGORIES)[number];
export type DecorationType = (typeof DECORATION_TYPES)[number];
export type EntertainmentType = (typeof ENTERTAINMENT_TYPES)[number];
export type PhotoVideoType = (typeof PHOTO_VIDEO_TYPES)[number];
export type OtherExpenseCategory = (typeof OTHER_EXPENSE_CATEGORIES)[number];
export type VenueType = (typeof VENUE_TYPES)[number];
export type Ceremony = (typeof CEREMONIES)[number];
/** A guest's answer for one ceremony. */
export const CEREMONY_ANSWERS = ["yes", "no"] as const;
export type CeremonyAnswer = (typeof CEREMONY_ANSWERS)[number];

/** The guest column that says whether they attend a ceremony. */
export const CEREMONY_COLUMN = { church: "attends_church", city_hall: "attends_city_hall" } as const satisfies Record<
  Ceremony,
  string
>;
/** The guest column holding their answer for a ceremony. */
export const CEREMONY_ANSWER_COLUMN = {
  church: "church_answer",
  city_hall: "city_hall_answer",
} as const satisfies Record<Ceremony, string>;

/** How many seats a table may have. */
export const MIN_TABLE_SEATS = 2;
export const MAX_TABLE_SEATS = 15;

/** Seats a new table of each type gets when none are given. */
export const DEFAULT_TABLE_CAPACITY: Record<TableType, number> = {
  guests: 10,
  parents: 4,
  wedding_party: 4,
};

/**
 * Where each type of table comes in every list: the wedding party table
 * first, then the parents' table, then guest tables in the order added.
 */
export const TABLE_TYPE_ORDER: Record<TableType, number> = { wedding_party: 0, parents: 1, guests: 2 };

/** Sorts tables the way every list shows them (see TABLE_TYPE_ORDER). */
export function compareTables(
  a: { id: number; table_type?: unknown; table_number?: unknown },
  b: { id: number; table_type?: unknown; table_number?: unknown },
): number {
  const rank = (type: unknown) =>
    type === "wedding_party" || type === "parents" ? TABLE_TYPE_ORDER[type] : TABLE_TYPE_ORDER.guests;
  const number = (table: { id: number; table_number?: unknown }) => Number(table.table_number ?? table.id);
  return rank(a.table_type) - rank(b.table_type) || number(a) - number(b) || a.id - b.id;
}

/** The wedding party table's number; no other table may take it. */
export const WEDDING_PARTY_TABLE_NUMBER = 1;
/** The highest table number allowed. */
export const MAX_TABLE_NUMBER = 999;

/** Table types of which only one may exist. */
export const SINGLE_TABLE_TYPES: readonly TableType[] = ["parents", "wedding_party"];

export const COUPLE_TYPES: readonly GuestType[] = ["bride", "groom"];

export function isCoupleType(type: GuestType): boolean {
  return COUPLE_TYPES.includes(type);
}

/** Bride, groom and godparents always attend and sit at the wedding party table. */
export function requiresConfirmedRsvp(type: GuestType): boolean {
  return type === "bride" || type === "groom" || type === "godparent";
}

export function oppositeCoupleType(type: GuestType): GuestType {
  return type === "bride" ? "groom" : "bride";
}
