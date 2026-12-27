import type { UserRole } from "./enums";

/** An account, as the master account's Accounts page shows it. */
export interface Account {
  id: number;
  username: string;
  /** Null until someone adds it. */
  email: string | null;
  /** Whether they can sign in with Google; the email is then the Google account's. */
  google: boolean;
  /** The master account itself. */
  master: boolean;
  created_at: number;
  last_login_at: number | null;
  /** While they haven't chosen a password of their own: when the temporary one stops working. */
  temp_password_expires_at: number | null;
  /** How many weddings they may own; null for the usual limit (domain/wedding-limit.ts). */
  wedding_limit: number | null;
  /** When it was blocked: nobody can sign in to it until it is unblocked. Null while it isn't. */
  blocked_at: number | null;
  /** The weddings they are part of. */
  weddings: Array<{ id: number; name: string; role: UserRole; owner: boolean }>;
}

/** An account with its new temporary password: the only time it can be read. */
export interface AccountPassword {
  account: Account;
  password: string;
}
