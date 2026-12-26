import type { ReceiptAccess, UserRole } from "./enums";

/** An account, as the Members page shows it. */
export interface Member {
  id: number;
  username: string;
  /** They made the wedding: always one of its admins. */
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

export type NewMember = Pick<Member, "username" | "role" | "receipts">;

/** An account with its new temporary password: the only time it can be read. */
export interface MemberPassword {
  member: Member;
  password: string;
}

/** The answer to everything else until someone replaces their temporary password. */
export const CHOOSE_PASSWORD_MESSAGE = "Choose your own password first";
