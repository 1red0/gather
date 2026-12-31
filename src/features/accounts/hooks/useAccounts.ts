"use client";

import { api } from "@/shared/client/api";
import type { Account, AccountPassword } from "@/shared/domain/accounts";
import type { SettledWeddings } from "@/shared/domain/own-account";
import type { UsualWeddingLimit } from "@/shared/domain/wedding-limit";
import { useToastAction } from "@/shared/hooks/useAction";
import { useFreshLoaded, useLoaded } from "@/shared/hooks/useLoaded";
import { useUndoToast } from "@/shared/hooks/useUndo";
import { t } from "@/shared/i18n";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { useToast } from "@/shared/ui/Toast";

import { leftWithoutAdmin } from "../model/left-without-admin";

const PATH = "/api/v1/accounts";

const byName = (left: Account, right: Account) => left.username.localeCompare(right.username);

/** Every account on the server, and what the master account can do about one. */
export function useAccounts() {
  const showToast = useToast();
  const sayUndo = useUndoToast();
  const { run } = useToastAction();
  const { isMaster, reloadAccount } = usePlanner();
  const { data: accounts, setData: setAccounts, error, reload } = useFreshLoaded<Account[]>(isMaster ? PATH : null);

  const put = (account: Account) =>
    setAccounts((current) => [...(current ?? []).filter((other) => other.id !== account.id), account].sort(byName));

  const change = (id: number, body: object) => api<Account>(`${PATH}/${id}`, { method: "PATCH", body });

  async function setBlocked({ id, username: name }: Account, blocked: boolean) {
    put(await change(id, { blocked }));
    showToast(
      blocked
        ? t("The account {name} was blocked.", { name })
        : t("The account {name} is no longer blocked.", { name }),
    );
  }

  const putLimit = async (id: number, wedding_limit: number | null) => put(await change(id, { wedding_limit }));

  return {
    accounts,
    error,
    reload,
    put,
    /** Makes an account that starts in no wedding. */
    make: async (username: string) => {
      const made = await api<AccountPassword>(PATH, { method: "POST", body: { username } });
      put(made.account);
      return made;
    },
    newPassword: async ({ id }: Account) => {
      const made = await api<AccountPassword>(`${PATH}/${id}/password`, { method: "POST" });
      put(made.account);
      return made;
    },
    block: (account: Account) => setBlocked(account, true),
    unblock: (account: Account) => run(() => setBlocked(account, false)),
    /** Null goes back to the usual limit. */
    setLimit: async ({ id, wedding_limit: before }: Account, limit: number | null) => {
      await putLimit(id, limit);
      sayUndo(t("Limit of weddings changed."), () => putLimit(id, before));
    },
    /** Null removes it. */
    setEmail: async ({ id }: Account, email: string | null) => {
      const saved = await change(id, { email });
      put(saved);
      showToast(t("Email saved."));
      // The notice on the dashboard goes by it.
      if (saved.master) reloadAccount();
    },
    /** The weddings that would have nobody to manage them if it were deleted. */
    leftWithout: (account: Account) => leftWithoutAdmin(accounts ?? [], account),
    remove: async ({ id, username: name }: Account, leave_weddings: SettledWeddings["leave_weddings"]) => {
      await api(`${PATH}/${id}`, { method: "DELETE", body: { leave_weddings } });
      setAccounts((current) => current?.filter((other) => other.id !== id) ?? null);
      // Whoever took over a wedding is its admin now.
      if (leave_weddings.length) reload();
      showToast(t("The account {name} was deleted.", { name }));
    },
  };
}

export type AccountActions = Omit<ReturnType<typeof useAccounts>, "accounts" | "error" | "reload">;

/** How many weddings an account without a limit of its own can have. */
export function useUsualLimit() {
  const sayUndo = useUndoToast();
  const { isMaster } = usePlanner();
  const path = `${PATH}/limit`;
  const { data, setData, error, reload } = useLoaded<UsualWeddingLimit>(isMaster ? path : null);
  const put = async (limit: number) => setData(await api<UsualWeddingLimit>(path, { method: "PUT", body: { limit } }));
  return {
    limit: data?.limit ?? null,
    error,
    reload,
    save: async (limit: number, before: number) => {
      await put(limit);
      sayUndo(t("Limit of weddings changed."), () => put(before));
    },
  };
}
