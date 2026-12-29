import type { ColumnType, Generated } from "kysely";

import type { ReceiptAccess, UserRole } from "@/shared/domain/enums";

import type { Millis } from "./columns";

export interface UsersTable {
  id: Generated<number>;
  /** Stored lowercase; compared case-insensitively. */
  username: string;
  /** scrypt hash in the format produced by src/server/auth/password.ts. */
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
  /** How many weddings it may own; null for the usual limit (features/weddings/server/wedding-limit.ts). */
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

export interface ThrottleEventsTable {
  id: Generated<number>;
  kind: string;
  key: string;
  at: Millis;
}

/** What the master account sets for the whole app; a setting without a row has its usual value. */
export interface AppSettingsTable {
  id: Generated<number>;
  name: "storage_total_mb" | "weddings_per_account";
  value: number;
}

/** Words the master account chose for the whole app (features/privacy/server/contact.ts). */
export interface AppTextsTable {
  id: Generated<number>;
  name: "contact_name" | "contact_email";
  value: string;
}
