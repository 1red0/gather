import type { BudgetAccess, ReceiptAccess, UserRole } from "./enums";

/** An account, as the Members page shows it. */
export interface Member {
  id: number;
  username: string;
  /** The wedding is theirs, as they made it or were handed it: always one of its admins. */
  owner: boolean;
  role: UserRole;
  receipts: ReceiptAccess;
  budget: BudgetAccess;
  last_login_at: number | null;
  /** While they haven't chosen a password of their own: when the temporary one stops working. */
  temp_password_expires_at: number | null;
}

/** What an account may do with receipts: an admin everything, a view-only one at most see them, others what they were given. */
export function receiptsOf({ role, receipts }: { role: UserRole; receipts: ReceiptAccess }): ReceiptAccess {
  if (role === "admin") return "manage";
  return role === "viewer" && receipts === "manage" ? "see" : receipts;
}

/** Whether an account sees the budget and the gifts: an admin always, others when they were given it. */
export const budgetOf = ({ role, budget }: { role: UserRole; budget: BudgetAccess }): BudgetAccess =>
  role === "admin" ? "see" : budget;

/** What a role usually gets, until an admin says otherwise: whoever only looks at the plan doesn't see what it costs. */
export const usualBudget = (role: UserRole): BudgetAccess => (role === "viewer" ? "none" : "see");

/** What an admin chooses for a member or an invitation. */
export type Access = Pick<Member, "role" | "receipts" | "budget">;

/** What may be changed about it; the rest stays as it is. */
export type MemberChange = { [Field in keyof Access]?: Member[Field] | undefined };

export type NewMember = Pick<Member, "username"> &
  Access & {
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
