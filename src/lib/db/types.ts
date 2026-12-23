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

/** The room the tables stand in (a single row), in metres. */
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

export interface VenuesTable {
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
  /** Fees of a church or City Hall: a JSON list of { name, amount }; null when none. */
  fees: ColumnType<string | null, string | null | undefined, string | null>;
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

export interface AttiresTable {
  id: Generated<number>;
  attire_type: AttireType;
  /** Dress, suit, shoes…; "other" for anything else. */
  attire_category: ColumnType<AttireCategory, AttireCategory | undefined, AttireCategory>;
  description: string | null;
  price: number | null;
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

export interface DecorationsTable {
  id: Generated<number>;
  name: string;
  description: string | null;
  price: number | null;
  quantity: number | null;
  decoration_type: DecorationType;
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

export interface EntertainmentsTable {
  id: Generated<number>;
  type: EntertainmentType;
  description: string | null;
  price: number | null;
  /** Menus the restaurant serves this vendor's team. */
  team_menus_standard: ColumnType<number | null, number | null | undefined, number | null>;
  team_menus_vegetarian: ColumnType<number | null, number | null | undefined, number | null>;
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

export interface PhotoVideosTable {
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
  /** See USER_ROLES. */
  role: ColumnType<UserRole, UserRole | undefined, UserRole>;
  /** What this account may do with receipts; nothing unless it is given. */
  receipts: ColumnType<ReceiptAccess, ReceiptAccess | undefined, ReceiptAccess>;
  /** Set while the password is a temporary one someone else made: when it stops working. Null once the person chose their own. */
  temp_password_expires_at: ColumnType<number | string | null, number | null | undefined, number | null>;
}

export interface SessionsTable {
  /** SHA-256 (hex) of the session token held in the cookie. */
  id: string;
  user_id: number;
  created_at: Millis;
  expires_at: Millis;
}

/** The wedding's date, time and venue (a single row). */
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
export interface OtherExpensesTable {
  id: Generated<number>;
  name: string;
  /** Rings, invitations, transport…; "other" for anything else. */
  category: ColumnType<OtherExpenseCategory, OtherExpenseCategory | undefined, OtherExpenseCategory>;
  description: string | null;
  price: number | null;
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
  /** Private notes for the couple. */
  notes: ColumnType<string | null, string | null | undefined, string | null>;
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
  sessions: SessionsTable;
  tasks: TasksTable;
  event_details: EventDetailsTable;
  audit_log: AuditLogTable;
  throttle_events: ThrottleEventsTable;
  room_plan: RoomPlanTable;
  room_features: RoomFeaturesTable;
  exchange_rates: ExchangeRatesTable;
}

export type GuestRow = Selectable<GuestsTable>;
export type NewGuest = Insertable<GuestsTable>;
export type GuestPatch = Updateable<GuestsTable>;
export type TableRow = Selectable<TablesTable>;
export type RoomFeatureRow = Selectable<RoomFeaturesTable>;
export type UserRow = Selectable<UsersTable>;
