import type { ReceiptAccess, UserRole } from "./enums";

/** An account, as the Members page shows it. */
export interface Member {
  id: number;
  username: string;
  /** The wedding is theirs, as they made it or were handed it: always one of its admins. */
  owner: boolean;
  role: UserRole;
  receipts: ReceiptAccess;
  last_login_at: number | null;
  /** While they haven't chosen a password of their own: when the temporary one stops working. */
  temp_password_expires_at: number | null;
}

/** What an account may do with receipts: an admin everything, a view-only one at most see them, others what they were given. */
export function receiptsOf({ role, receipts }: { role: UserRole; receipts: ReceiptAccess }): ReceiptAccess {
  if (role === "admin") return "manage";
  return role === "viewer" && receipts === "manage" ? "see" : receipts;
}

/** What may be changed about it; the rest stays as it is. */
export type MemberChange = Partial<Pick<Member, "role" | "receipts">>;

export type NewMember = Pick<Member, "username" | "role" | "receipts"> & {
  /** They have an account already, and the admin knows it is this person's. */
  existing_account?: boolean;
};

/** An account with its new temporary password: the only time it can be read. */
export interface MemberPassword {
  member: Member;
  password: string;
}

/** Someone who was added: with a password for a new account, null when they had one and keep their own. */
export interface AddedMember {
  member: Member;
  password: string | null;
}

/** The answer when a new member's username belongs to someone: the admin has to say it is the person they mean. */
export const EXISTING_ACCOUNT_MESSAGE = "This username already has an account";

/** The answer to everything else until someone replaces their temporary password. */
export const CHOOSE_PASSWORD_MESSAGE = "Choose your own password first";
