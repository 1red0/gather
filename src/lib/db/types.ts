import type { ColumnType, Generated, Insertable, Selectable, Updateable } from "kysely";

import type {
  AttireCategory,
  AttireType,
  CeremonyAnswer,
  DecorationType,
  DrinksPriceMode,
  EntertainmentType,
  OtherExpenseCategory,
  PaidTable,
  ReceiptAccess,
  UserRole,
  InvitationDesign,
  Lettering,
  Look,
  Material,
  Palette,
  GuestSide,
  GuestType,
  MenuType,
  PhotoVideoType,
  RsvpStatus,
  RoomFeatureKind,
  TableShape,
  TableType,
  VenueType,
} from "@/lib/domain/enums";
import type { Currency } from "@/lib/domain/currency";

/**
 * Booleans are stored as INTEGER 0/1 on SQLite and BOOLEAN on Postgres.
 * Always write 0/1 (Postgres accepts both as boolean input) and read with
 * `Boolean(value)`.
 */
type DbBoolean = ColumnType<boolean | number, 0 | 1, 0 | 1>;

/*
 * The tables listed in EVENT_TABLES (event-scope.ts) also have an `event_id`,
 * the wedding each row belongs to. It isn't in these types because queries
 * never deal with it: it is filled in and filtered on for them.
 */

export interface GuestsTable {
  id: Generated<number>;
  name: string;
  guest_type: GuestType;
  guest_side: GuestSide;
  phone: string | null;
  partner_id: number | null;
  plus_one: DbBoolean;
  rsvp_status: RsvpStatus;
  table_id: number | null;
  menu_type: MenuType;
  gift_amount: ColumnType<number | null, number | null | undefined, number | null>;
  rsvp_token: ColumnType<string | null, string | null | undefined, string | null>;
  rsvp_responded_at: ColumnType<number | string | null, number | null | undefined, number | null>;
  /** Invited to the religious ceremony (everyone comes to the restaurant). */
  attends_church: ColumnType<boolean | number, 0 | 1 | undefined, 0 | 1>;
  /** Invited to the civil ceremony at City Hall. */
  attends_city_hall: ColumnType<boolean | number, 0 | 1 | undefined, 0 | 1>;
  /** The guest's own answer for the church ceremony (null: no answer yet). */
  church_answer: ColumnType<CeremonyAnswer | null, CeremonyAnswer | null | undefined, CeremonyAnswer | null>;
  /** The guest's own answer for City Hall (null: no answer yet). */
  city_hall_answer: ColumnType<CeremonyAnswer | null, CeremonyAnswer | null | undefined, CeremonyAnswer | null>;
  /** No longer used: every guest may bring children (kept for older history entries). */
  children_allowed: ColumnType<boolean | number, 0 | 1 | undefined, 0 | 1>;
  /** Children coming with this guest: not on the list, but they take seats. */
  children_count: ColumnType<number, number | undefined, number>;
  /** JSON list of each child's menu ("child", "standard", "vegetarian"); as long as children_count. */
  children_menus: ColumnType<string | null, string | null | undefined, string | null>;
  /** No longer used: every single guest may name a plus-one (kept for older history entries). */
  plus_one_allowed: ColumnType<boolean | number, 0 | 1 | undefined, 0 | 1>;
  /** This plus-one was added by their guest through the RSVP link. */
  added_by_rsvp: ColumnType<boolean | number, 0 | 1 | undefined, 0 | 1>;
  /** Private notes for the couple; never shown on RSVP links. */
  notes: ColumnType<string | null, string | null | undefined, string | null>;
  /** The message the guest left the couple with their RSVP answer (on the link holder). */
  rsvp_message: ColumnType<string | null, string | null | undefined, string | null>;
  /** The guest holding the RSVP link this guest still answers on after leaving that holder's pair there. */
  rsvp_group_id: ColumnType<number | null, number | null | undefined, number | null>;
}

export interface TablesTable {
  id: Generated<number>;
  /** The number shown on the table ("Table 3"): 1 is the wedding party table's, the rest are unique and chosen freely. */
  table_number: number;
  name: string | null;
  table_type: TableType;
  capacity: number;
  /** Private notes for the couple; never shown on RSVP links. */
  notes: ColumnType<string | null, string | null | undefined, string | null>;
  /** Where the table's centre stands on the room plan, in metres; null until placed. */
  plan_x: ColumnType<number | null, number | null | undefined, number | null>;
  plan_y: ColumnType<number | null, number | null | undefined, number | null>;
  /** Degrees clockwise; null is 0. */
  plan_rotation: ColumnType<number | null, number | null | undefined, number | null>;
  /** Round or long; null takes the default for the table type. */
  plan_shape: ColumnType<TableShape | null, TableShape | null | undefined, TableShape | null>;
}

/** The room the tables stand in (a single row per wedding), in metres. */
export interface RoomPlanTable {
  id: Generated<number>;
  width: number;
  length: number;
}

/** Something else in the room: dance floor, stage, bar… Position is its centre, in metres. */
export interface RoomFeaturesTable {
  id: Generated<number>;
  kind: RoomFeatureKind;
  label: string | null;
  x: number;
  y: number;
  width: number;
  length: number;
  rotation: ColumnType<number, number | undefined, number>;
}

/** What every venue, vendor and item that is paid for has. */
interface PaidItemColumns {
  /** The currency this must be paid in; its prices are in it. */
  currency: ColumnType<Currency, Currency | undefined, Currency>;
  /** The day whose BNR rate converts it (YYYY-MM-DD); null for today's rate. */
  rate_on: ColumnType<string | null, string | null | undefined, string | null>;
  /** RON for 1 EUR on `rate_on`; null without a day, or until that rate is known. */
  rate: ColumnType<number | null, number | null | undefined, number | null>;
  /** The same for what is left to pay: a day, "today", or null for the item's own rate. */
  rest_rate_on: ColumnType<string | null, string | null | undefined, string | null>;
  rest_rate: ColumnType<number | null, number | null | undefined, number | null>;
  /** Not used any more: what was paid is in the payments table. Kept as it was before that table. */
  amount_paid: ColumnType<number | null, number | null | undefined, number | null>;
  due_date: ColumnType<string | null, string | null | undefined, string | null>;
  /** Private notes for the couple; never shown on RSVP links. */
  notes: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface VenuesTable extends PaidItemColumns {
  id: Generated<number>;
  name: string;
  venue_type: ColumnType<VenueType, VenueType | undefined, VenueType>;
  address: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  contact_website: string | null;
  /** Map link (http or https), shown to guests when this venue hosts the event. */
  map_url: ColumnType<string | null, string | null | undefined, string | null>;
  capacity: number | null;
  price_menu_standard: number | null;
  /** The standard menu rate when empty. */
  price_menu_vegetarian: number | null;
  /** Children's menu; the standard menu rate when empty. */
  price_menu_child: ColumnType<number | null, number | null | undefined, number | null>;
  /** A child's vegetarian menu; the vegetarian menu rate when empty. */
  price_menu_child_vegetarian: ColumnType<number | null, number | null | undefined, number | null>;
  /** One price for every vendor team menu; empty: they cost the standard or vegetarian menu. */
  price_menu_vendor: ColumnType<number | null, number | null | undefined, number | null>;
  price_drinks: number | null;
  drinks_price_mode: DrinksPriceMode;
  /** The final drinks bill, all guests together, when `price_drinks` was an estimate; empty until it is known. */
  price_drinks_total: ColumnType<number | null, number | null | undefined, number | null>;
  /** Fees of a church or City Hall: a JSON list of { name, amount }; null when none. */
  fees: ColumnType<string | null, string | null | undefined, string | null>;
}

export interface AttiresTable extends PaidItemColumns {
  id: Generated<number>;
  attire_type: AttireType;
  /** Dress, suit, shoes…; "other" for anything else. */
  attire_category: ColumnType<AttireCategory, AttireCategory | undefined, AttireCategory>;
  description: string | null;
  price: number | null;
}

export interface DecorationsTable extends PaidItemColumns {
  id: Generated<number>;
  name: string;
  description: string | null;
  price: number | null;
  quantity: number | null;
  decoration_type: DecorationType;
}

export interface EntertainmentsTable extends PaidItemColumns {
  id: Generated<number>;
  type: EntertainmentType;
  description: string | null;
  price: number | null;
  /** Menus the restaurant serves this vendor's team. */
  team_menus_standard: ColumnType<number | null, number | null | undefined, number | null>;
  team_menus_vegetarian: ColumnType<number | null, number | null | undefined, number | null>;
}

export interface PhotoVideosTable extends PaidItemColumns {
  id: Generated<number>;
  type: PhotoVideoType;
  description: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  contact_website: string | null;
  price: number | null;
  /** Menus the restaurant serves this vendor's team. */
  team_menus_standard: ColumnType<number | null, number | null | undefined, number | null>;
  team_menus_vegetarian: ColumnType<number | null, number | null | undefined, number | null>;
}

/** Epoch milliseconds. Postgres returns BIGINT as a string, so read with Number(). */
type Millis = ColumnType<number | string, number, number>;

export interface UsersTable {
  id: Generated<number>;
  /** Stored lowercase; compared case-insensitively. */
  username: string;
  /** scrypt hash in the format produced by src/lib/auth/password.ts. */
  password_hash: string;
  failed_logins: ColumnType<number, number | undefined, number>;
  locked_until: Millis | null;
  created_at: Millis;
  last_login_at: Millis | null;
  /** Not used any more: roles are given per wedding (event_members). Kept as it was before those. */
  role: ColumnType<UserRole, UserRole | undefined, UserRole>;
  /** Not used any more, like `role`. */
  receipts: ColumnType<ReceiptAccess, ReceiptAccess | undefined, ReceiptAccess>;
  /** Set while the password is a temporary one someone else made: when it stops working. Null once the person chose their own. */
  temp_password_expires_at: ColumnType<number | string | null, number | null | undefined, number | null>;
  /** 1 when the person made the account themselves on the sign-up page: then no wedding's admin, only the master account, may replace its password or delete it. */
  signed_up: ColumnType<number, 0 | 1 | undefined, 0 | 1>;
  /** 1 for the master account, which manages every wedding and every account. There is at most one. */
  master: ColumnType<number, 0 | 1 | undefined, 0 | 1>;
  /**
   * Lowercase, and at most one account per email. With a Google account linked it is that one's, which
   * Google has verified; otherwise what someone typed, so it never lets anyone in. Null for accounts
   * from before there were emails, until they add one.
   */
  email: ColumnType<string | null, string | null | undefined, string | null>;
  /** How many weddings it may own; null for the usual limit (services/wedding-limit.ts). */
  wedding_limit: ColumnType<number | null, number | null | undefined, number | null>;
  /** When the master account blocked it: nobody can sign in to it. Null while it isn't blocked. */
  blocked_at: ColumnType<number | string | null, number | null | undefined, number | null>;
}

/** Accounts elsewhere that sign someone in here: at most one of each provider per user. */
export interface UserIdentitiesTable {
  id: Generated<number>;
  user_id: number;
  provider: "google";
  /** The provider's own id for the account; unlike the email, it never changes. */
  subject: string;
  linked_at: Millis;
}

export interface SessionsTable {
  /** SHA-256 (hex) of the session token held in the cookie. */
  id: string;
  user_id: number;
  created_at: Millis;
  expires_at: Millis;
  /** The wedding that is open; null (or one they left) means the one they joined first. */
  event_id: ColumnType<number | null, number | null | undefined, number | null>;
}

/** A wedding, with planning data and members of its own. Its date and places are in event_details. */
export interface EventsTable {
  id: Generated<number>;
  name: string;
  /** Its owner: whoever made it or was handed it. Null once that account is deleted. */
  created_by: number | null;
  created_at: Millis;
  /** How much its receipts may take; null for the usual limit (domain/storage.ts). */
  storage_limit_mb: ColumnType<number | null, number | null | undefined, number | null>;
}

/** Who may open a wedding, and what they may do in it. */
export interface EventMembersTable {
  id: Generated<number>;
  event_id: number;
  user_id: number;
  /** See USER_ROLES. */
  role: UserRole;
  /** What they may do with receipts; nothing unless it is given. */
  receipts: ColumnType<ReceiptAccess, ReceiptAccess | undefined, ReceiptAccess>;
  created_at: Millis;
}

/** A link that makes whoever signs in through it first a member of a wedding. The row is deleted once it is used. */
export interface EventInvitesTable {
  id: Generated<number>;
  event_id: number;
  /** SHA-256 (hex) of the token in the link. */
  token_hash: string;
  role: UserRole;
  receipts: ReceiptAccess;
  /** The link works only while they manage the wedding (services/invites.ts). */
  created_by: number;
  created_at: Millis;
  expires_at: Millis;
}

/** The wedding's date, time and venue (a single row per wedding). */
export interface EventDetailsTable {
  id: Generated<number>;
  /** ISO date (YYYY-MM-DD). */
  event_date: string | null;
  /** 24-hour time (HH:MM). */
  event_time: string | null;
  /** Where it takes place; name, address and map link come from the venue. */
  venue_id: number | null;
  /** Religious ceremony; its date defaults to the event date when empty. */
  church_venue_id: ColumnType<number | null, number | null | undefined, number | null>;
  church_date: ColumnType<string | null, string | null | undefined, string | null>;
  church_time: ColumnType<string | null, string | null | undefined, string | null>;
  /** Civil ceremony; its date defaults to the event date when empty. */
  city_hall_venue_id: ColumnType<number | null, number | null | undefined, number | null>;
  city_hall_date: ColumnType<string | null, string | null | undefined, string | null>;
  city_hall_time: ColumnType<string | null, string | null | undefined, string | null>;
  /** The wedding's colours, in the app, on RSVP pages and in PDFs. */
  palette: Generated<Palette>;
  /** How the app is decorated. */
  look: Generated<Look>;
  /** What titles are written in. */
  lettering: Generated<Lettering>;
  /** What pages and cards look made of. */
  material: Generated<Material>;
  /** What guests' RSVP links open with; null opens the form. */
  invitation_design: ColumnType<InvitationDesign | null, InvitationDesign | null | undefined, InvitationDesign | null>;
  /** The couple's names as they stand on it. */
  invitation_names: ColumnType<string | null, string | null | undefined, string | null>;
  /** Their own words on it; null shows the usual ones. */
  invitation_message: ColumnType<string | null, string | null | undefined, string | null>;
  /** The most they want to spend in all; null until they set it. */
  budget_amount: ColumnType<number | null, number | null | undefined, number | null>;
  /** What it was typed in; null without a budget. */
  budget_currency: ColumnType<Currency | null, Currency | null | undefined, Currency | null>;
}

export interface TasksTable {
  id: Generated<number>;
  title: string;
  /** ISO date (YYYY-MM-DD). */
  due_date: string | null;
  done: DbBoolean;
  notes: string | null;
}

export interface AuditLogTable {
  id: Generated<number>;
  at: Millis;
  user_id: number | null;
  /** Username, or a label such as "RSVP link" for public changes. */
  actor: string;
  action: string;
  entity: string;
  entity_id: number | null;
  summary: string;
  before_rows: string;
  after_rows: string;
  undone_at: Millis | null;
}

export interface ThrottleEventsTable {
  id: Generated<number>;
  kind: string;
  key: string;
  at: Millis;
}

/** Costs that fit none of the vendor categories. */
export interface OtherExpensesTable extends PaidItemColumns {
  id: Generated<number>;
  name: string;
  /** Rings, invitations, transport…; "other" for anything else. */
  category: ColumnType<OtherExpenseCategory, OtherExpenseCategory | undefined, OtherExpenseCategory>;
  description: string | null;
  /** A page about it, such as the shop's. */
  link: ColumnType<string | null, string | null | undefined, string | null>;
  price: number | null;
}

/** Money paid for one venue, vendor or item. */
export interface PaymentsTable {
  id: Generated<number>;
  /** What was paid for: a row of this table… */
  item_table: PaidTable;
  /** …with this id. */
  item_id: number;
  /** ISO date (YYYY-MM-DD). */
  paid_on: string;
  /** In `currency`, exactly as paid. */
  amount: number;
  currency: Currency;
  /** RON for 1 EUR on that day (BNR), so its value never moves; null until that rate is known. */
  rate: number | null;
  note: string | null;
}

/** A receipt, contract or photo kept with an expense or one of its payments; the file itself is in the file store. */
export interface AttachmentsTable {
  id: Generated<number>;
  item_table: PaidTable;
  item_id: number;
  /** The payment it proves; null when it belongs to the item itself. */
  payment_id: number | null;
  /** Where the file is in the store (src/lib/file-store.ts). */
  storage_key: string;
  file_name: string;
  content_type: string;
  /** Bytes. */
  size: number;
  uploaded_by: number | null;
  created_at: Millis;
  /**
   * Null while it is attached. Otherwise since when it isn't: removed, or
   * not uploaded yet (then equal to created_at). The file is kept for a
   * while, so Undo can bring it back (see services/attachments.ts).
   */
  removed_at: Millis | null;
}

/** RON per euro as published by BNR, one row per banking day. */
export interface ExchangeRatesTable {
  id: Generated<number>;
  /** ISO date (YYYY-MM-DD). */
  date: string;
  rate: number;
}

/** What the master account sets for the whole app; a setting without a row has its usual value. */
export interface AppSettingsTable {
  id: Generated<number>;
  name: "storage_total_mb" | "weddings_per_account";
  value: number;
}

/** Words the master account chose for the whole app (services/contact.ts). */
export interface AppTextsTable {
  id: Generated<number>;
  name: "contact_name" | "contact_email";
  value: string;
}

export interface Database {
  guests: GuestsTable;
  tables: TablesTable;
  venues: VenuesTable;
  attires: AttiresTable;
  decorations: DecorationsTable;
  entertainments: EntertainmentsTable;
  photo_videos: PhotoVideosTable;
  other_expenses: OtherExpensesTable;
  payments: PaymentsTable;
  attachments: AttachmentsTable;
  users: UsersTable;
  user_identities: UserIdentitiesTable;
  sessions: SessionsTable;
  events: EventsTable;
  event_members: EventMembersTable;
  event_invites: EventInvitesTable;
  tasks: TasksTable;
  event_details: EventDetailsTable;
  audit_log: AuditLogTable;
  throttle_events: ThrottleEventsTable;
  room_plan: RoomPlanTable;
  room_features: RoomFeaturesTable;
  exchange_rates: ExchangeRatesTable;
  app_settings: AppSettingsTable;
  app_texts: AppTextsTable;
}

export type GuestRow = Selectable<GuestsTable>;
export type NewGuest = Insertable<GuestsTable>;
export type GuestPatch = Updateable<GuestsTable>;
export type TableRow = Selectable<TablesTable>;
export type RoomFeatureRow = Selectable<RoomFeaturesTable>;
export type UserRow = Selectable<UsersTable>;
