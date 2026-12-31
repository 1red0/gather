import type { Account } from "@/shared/domain/accounts";

export interface LeftWedding {
  id: number;
  name: string;
  /** The others in it, one of whom has to take it over. */
  others: Array<Pick<Account, "id" | "username">>;
}

const canManage = ({ blocked_at }: Account) => blocked_at === null;

/** The weddings that others would still open once an account is gone, with no admin left among them. */
export function leftWithoutAdmin(accounts: readonly Account[], gone: Account): LeftWedding[] {
  return gone.weddings.flatMap(({ id, name }) => {
    const others = accounts.filter(
      (account) =>
        account.id !== gone.id && canManage(account) && account.weddings.some((wedding) => wedding.id === id),
    );
    const hasAdmin = others.some(({ weddings }) =>
      weddings.some((wedding) => wedding.id === id && wedding.role === "admin"),
    );
    if (hasAdmin || !others.length) return [];
    return [{ id, name, others: others.map((account) => ({ id: account.id, username: account.username })) }];
  });
}
