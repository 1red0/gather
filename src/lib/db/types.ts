import type { ColumnType, Generated, Insertable, Selectable, Updateable } from "kysely";

import type {
  AttireType,
  DecorationType,
  DrinksPriceMode,
  EntertainmentType,
  GuestSide,
  GuestType,
  MenuType,
  PhotoVideoType,
  RsvpStatus,
  TableType,
} from "@/lib/domain/enums";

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
}

export interface TablesTable {
  id: Generated<number>;
  name: string | null;
  table_type: TableType;
  capacity: number;
}

export interface VenuesTable {
  id: Generated<number>;
  name: string;
  address: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  contact_website: string | null;
  capacity: number | null;
  price_menu_standard: number | null;
  price_menu_vegetarian: number | null;
  price_drinks: number | null;
  drinks_price_mode: DrinksPriceMode;
}

export interface AttiresTable {
  id: Generated<number>;
  attire_type: AttireType;
  description: string | null;
  price: number | null;
}

export interface DecorationsTable {
  id: Generated<number>;
  name: string;
  description: string | null;
  price: number | null;
  quantity: number | null;
  decoration_type: DecorationType;
}

export interface EntertainmentsTable {
  id: Generated<number>;
  type: EntertainmentType;
  description: string | null;
  price: number | null;
}

export interface PhotoVideosTable {
  id: Generated<number>;
  type: PhotoVideoType;
  description: string | null;
  contact_email: string | null;
  contact_phone: string | null;
  contact_website: string | null;
  price: number | null;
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
}

export interface SessionsTable {
  /** SHA-256 (hex) of the session token held in the cookie. */
  id: string;
  user_id: number;
  created_at: Millis;
  expires_at: Millis;
}

export interface Database {
  guests: GuestsTable;
  tables: TablesTable;
  venues: VenuesTable;
  attires: AttiresTable;
  decorations: DecorationsTable;
  entertainments: EntertainmentsTable;
  photo_videos: PhotoVideosTable;
  users: UsersTable;
  sessions: SessionsTable;
}

export type GuestRow = Selectable<GuestsTable>;
export type NewGuest = Insertable<GuestsTable>;
export type GuestPatch = Updateable<GuestsTable>;
export type TableRow = Selectable<TablesTable>;
export type UserRow = Selectable<UsersTable>;
