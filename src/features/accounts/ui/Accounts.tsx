"use client";

import { useState } from "react";

import { api } from "@/shared/client/api";
import { formatDateTime } from "@/shared/client/format";
import { matchesSearch } from "@/features/guests/model/guest-search";
import type { Account, AccountPassword } from "@/shared/domain/accounts";
import { MAX_WEDDINGS_PER_ACCOUNT, type UsualWeddingLimit } from "@/shared/domain/wedding-limit";
import { t, tn } from "@/shared/i18n";

import { AccountAccessDialog } from "./AccountAccess";
import { ActionsMenu } from "@/shared/ui/ActionsMenu";
import { Loading } from "@/shared/ui/Loading";
import { NumberDialog } from "@/shared/ui/NumberDialog";
import { PasswordDialog, PasswordNote } from "@/features/weddings/ui/MemberDialogs";
import { PageTitle } from "@/shared/ui/PageTitle";
import { usePlanner } from "@/shared/ui/PlannerContext";
import { SearchBox } from "@/shared/ui/SearchBox";
import { ConfirmDialog, SmallDialog } from "@/shared/ui/SmallDialog";
import { useToast } from "@/shared/ui/Toast";
import { useToastAction } from "@/shared/hooks/useAction";
import { useLoaded } from "@/shared/hooks/useLoaded";
import { useUndoToast } from "@/shared/hooks/useUndo";
import { useSaving } from "@/shared/hooks/useSaving";
import { ErrorMessage } from "@/shared/ui/ErrorMessage";

const ROLE_NAME: Record<Account["weddings"][number]["role"], string> = {
  admin: "Admin",
  editor: "Editor",
  viewer: "Viewer",
};

const byName = (a: Account, b: Account) => a.username.localeCompare(b.username);

/** Every account on the server and the weddings it is in. Only for the master account. */
export function Accounts() {
  const showToast = useToast();
  const { isMaster, username, reloadAccount } = usePlanner();
  const sayUndo = useUndoToast();
  const {
    data: accounts,
    setData: setAccounts,
    error,
    reload,
  } = useLoaded<Account[]>(isMaster ? "/api/v1/accounts" : null);
  const {
    data: usual,
    setData: setUsual,
    error: usualError,
    reload: reloadUsual,
  } = useLoaded<UsualWeddingLimit>(isMaster ? "/api/v1/accounts/limit" : null);
  const usualLimit = usual?.limit ?? null;
  const [search, setSearch] = useState("");
  const [adding, setAdding] = useState(false);
  const [asking, setAsking] = useState<{
    about: "access" | "password" | "email" | "limit" | "block" | "delete";
    account: Account;
  } | null>(null);
  const [changingUsual, setChangingUsual] = useState(false);
  const [made, setMade] = useState<AccountPassword | null>(null);

  const put = (account: Account) =>
    setAccounts((current) => [...(current ?? []).filter((other) => other.id !== account.id), account].sort(byName));

  /** Shows the password in place of the dialog that made it. */
  function showPassword(result: AccountPassword) {
    put(result.account);
    setAdding(false);
    setAsking(null);
    setMade(result);
  }

  async function remove(account: Account) {
    await api(`/api/v1/accounts/${account.id}`, { method: "DELETE" });
    setAccounts((current) => current && current.filter((other) => other.id !== account.id));
    setAsking(null);
    showToast(t("The account {name} was deleted.", { name: account.username }));
  }

  async function setBlocked({ id, username: name }: Account, blocked: boolean) {
    put(await api<Account>(`/api/v1/accounts/${id}`, { method: "PATCH", body: { blocked } }));
    setAsking(null);
    showToast(t(blocked ? "The account {name} was blocked." : "The account {name} is no longer blocked.", { name }));
  }

  const { run } = useToastAction();
  const unblock = (account: Account) => run(() => setBlocked(account, false));

  function emailSaved(saved: Account) {
    setAccounts((current) => current && current.map((other) => (other.id === saved.id ? saved : other)));
    setAsking(null);
    showToast(t("Email saved."));
    // The notice on the dashboard goes by it.
    if (saved.master) reloadAccount();
  }

  const limitSaved = (undo: () => Promise<void>) => sayUndo(t("Limit of weddings changed."), undo);

  const putLimit = async (id: number, wedding_limit: number | null) =>
    put(await api<Account>(`/api/v1/accounts/${id}`, { method: "PATCH", body: { wedding_limit } }));

  /** Null goes back to the usual limit. */
  async function saveLimit({ id, wedding_limit: before }: Account, limit: number | null) {
    await putLimit(id, limit);
    setAsking(null);
    limitSaved(() => putLimit(id, before));
  }

  const putUsualLimit = async (limit: number) =>
    setUsual(await api<UsualWeddingLimit>("/api/v1/accounts/limit", { method: "PUT", body: { limit } }));

  async function saveUsualLimit(limit: number, before: number) {
    await putUsualLimit(limit);
    setChangingUsual(false);
    limitSaved(() => putUsualLimit(before));
  }

  const shown = (accounts ?? []).filter(({ username: name, email, weddings }) =>
    matchesSearch([name, email ?? "", ...weddings.map((wedding) => wedding.name)].join(" "), search),
  );

  return (
    <section className="page-content" aria-labelledby="accounts-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("MASTER ACCOUNT")}</p>
          <PageTitle id="accounts-title">{t("All accounts")}</PageTitle>
          <p className="page-description">{t("Everyone who can sign in, and the weddings they can open.")}</p>
        </div>
        <div className="heading-actions">
          {isMaster && (
            <button className="button button-primary" type="button" onClick={() => setAdding(true)}>
              <span aria-hidden="true">+</span> {t("New account")}
            </button>
          )}
        </div>
      </div>
      {username !== null && !isMaster ? (
        <div className="empty-state list-frame">
          <h2>{t("Only for the master account")}</h2>
          <p>{t("The people in your own wedding are on the Members page.")}</p>
        </div>
      ) : accounts === null || usualLimit === null ? (
        <Loading error={error ?? usualError} onRetry={error ? reload : reloadUsual} />
      ) : (
        <>
          <div className="accounts-limit">
            <p>
              {tn(
                usualLimit,
                "An account can have at most {n} wedding of its own, unless you give it another limit.",
                "An account can have at most {n} weddings of its own, unless you give it another limit.",
              )}
            </p>
            <button className="button button-secondary" type="button" onClick={() => setChangingUsual(true)}>
              {t("Change the usual limit")}
            </button>
          </div>
          <div className="toolbar accounts-toolbar">
            <SearchBox
              label={t("Search accounts")}
              placeholder={t("Username, email or wedding")}
              value={search}
              onChange={setSearch}
            />
            <span className="accounts-count" role="status">
              {shown.length ? tn(shown.length, "{n} account", "{n} accounts") : t("No account matches the search.")}
            </span>
          </div>
          {shown.length > 0 && (
            <ul className="account-list list-frame">
              {shown.map((account) => (
                <li className="account" key={account.id} aria-label={account.username}>
                  <span className="user-avatar" aria-hidden="true">
                    {account.username[0].toUpperCase()}
                  </span>
                  <div className="account-name">
                    <strong>{account.username}</strong>
                    {account.master && <span className="tag">{t("Master account")}</span>}
                    {account.blocked_at !== null && <span className="tag tag-blocked">{t("Blocked")}</span>}
                    <small className="account-email">
                      {account.email ?? t("No email")}
                      {account.google && ` · ${t("Signs in with Google")}`}
                    </small>
                    <small>
                      {account.last_login_at === null
                        ? t("Never signed in")
                        : t("Last signed in: {when}", { when: formatDateTime(account.last_login_at) })}
                    </small>
                    {!account.master && (
                      <small>
                        {t("Weddings of their own: {n} of {limit}", {
                          n: account.weddings.filter(({ owner }) => owner).length,
                          limit: account.wedding_limit ?? usualLimit,
                        })}
                      </small>
                    )}
                    <PasswordNote expiresAt={account.temp_password_expires_at} />
                  </div>
                  {account.weddings.length ? (
                    <ul className="account-weddings" aria-label={t("Weddings")}>
                      {account.weddings.map((wedding) => (
                        <li key={wedding.id}>
                          <span>{wedding.name}</span>{" "}
                          <small>{t(wedding.owner ? "Owner" : ROLE_NAME[wedding.role])}</small>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="account-weddings">
                      {account.master ? t("Can open every wedding") : t("In no wedding")}
                    </p>
                  )}
                  {!(account.master && account.google) && (
                    <ActionsMenu
                      label={t("More for {name}", { name: account.username })}
                      actions={[
                        ...(account.master
                          ? []
                          : [
                              {
                                label: t("Access to weddings"),
                                onClick: () => setAsking({ about: "access", account }),
                              },
                            ]),
                        // With Google linked it is the Google account's.
                        ...(account.google
                          ? []
                          : [
                              {
                                label: account.email === null ? t("Add an email") : t("Change the email"),
                                onClick: () => setAsking({ about: "email", account }),
                              },
                            ]),
                        ...(account.master
                          ? []
                          : [
                              {
                                label: t("Change the limit of weddings"),
                                onClick: () => setAsking({ about: "limit", account }),
                              },
                              // A new password wouldn't let them in.
                              ...(account.blocked_at === null
                                ? [
                                    {
                                      label: t("Make a new password"),
                                      onClick: () => setAsking({ about: "password", account }),
                                    },
                                  ]
                                : []),
                              account.blocked_at === null
                                ? {
                                    label: t("Block the account"),
                                    onClick: () => setAsking({ about: "block", account }),
                                  }
                                : { label: t("Unblock the account"), onClick: () => void unblock(account) },
                              {
                                label: t("Delete the account"),
                                danger: true,
                                onClick: () => setAsking({ about: "delete", account }),
                              },
                            ]),
                      ]}
                    />
                  )}
                </li>
              ))}
            </ul>
          )}
        </>
      )}
      {adding && <NewAccountDialog onMade={showPassword} onClose={() => setAdding(false)} />}
      {asking?.about === "access" && (
        <AccountAccessDialog
          account={accounts?.find(({ id }) => id === asking.account.id) ?? asking.account}
          onChanged={put}
          onClose={() => setAsking(null)}
        />
      )}
      {asking?.about === "password" && (
        <ConfirmDialog
          title={t("New password for {name}", { name: asking.account.username })}
          text={t(
            "The old password stops working, {name} is signed out everywhere and a linked Google account is unlinked.",
            { name: asking.account.username },
          )}
          action={t("Make a new password")}
          onConfirm={async () =>
            showPassword(
              await api<AccountPassword>(`/api/v1/accounts/${asking.account.id}/password`, { method: "POST" }),
            )
          }
          onClose={() => setAsking(null)}
        />
      )}
      {asking?.about === "limit" && usualLimit !== null && (
        <NumberDialog
          title={t("Weddings of {name}", { name: asking.account.username })}
          label={t("Weddings of their own, at most")}
          hint={t(
            "Leave it empty for the usual limit, now {n}. Weddings shared with them don't count. With a lower limit they keep the ones they have.",
            { n: usualLimit },
          )}
          before={asking.account.wedding_limit}
          max={MAX_WEDDINGS_PER_ACCOUNT}
          onSave={(limit) => saveLimit(asking.account, limit)}
          onEmpty={() => saveLimit(asking.account, null)}
          onClose={() => setAsking(null)}
        />
      )}
      {changingUsual && usualLimit !== null && (
        <NumberDialog
          title={t("Usual limit of weddings")}
          label={t("Weddings per account, at most")}
          hint={t("For every account without a limit of its own. Nobody loses a wedding they have; you have no limit.")}
          before={usualLimit}
          max={MAX_WEDDINGS_PER_ACCOUNT}
          onSave={(limit) => saveUsualLimit(limit, usualLimit)}
          onClose={() => setChangingUsual(false)}
        />
      )}
      {asking?.about === "email" && (
        <EmailDialog account={asking.account} onSaved={emailSaved} onClose={() => setAsking(null)} />
      )}
      {asking?.about === "block" && (
        <ConfirmDialog
          title={t("Block the account {name}?", { name: asking.account.username })}
          text={t(
            "They are signed out everywhere and can't sign in, with Google either, until you unblock them. Invitation links they made and nobody used stop working. Their weddings stay as they are, and the other members can still open them.",
          )}
          action={t("Block the account")}
          onConfirm={() => setBlocked(asking.account, true)}
          onClose={() => setAsking(null)}
        />
      )}
      {asking?.about === "delete" && (
        <ConfirmDialog
          title={t("Delete the account {name}?", { name: asking.account.username })}
          text={t(
            "They can no longer sign in and leave every wedding they are in. The weddings stay, also those they own, with what they changed. This can't be undone.",
          )}
          action={t("Delete the account")}
          danger
          onConfirm={() => remove(asking.account)}
          onClose={() => setAsking(null)}
        />
      )}
      {made && (
        <PasswordDialog username={made.account.username} password={made.password} onClose={() => setMade(null)} />
      )}
    </section>
  );
}

function NewAccountDialog({ onMade, onClose }: { onMade: (made: AccountPassword) => void; onClose: () => void }) {
  const [username, setUsername] = useState("");
  const { error, saving, submit } = useSaving(async () => {
    if (!username.trim()) throw new Error(t("Fill in a username."));
    onMade(await api<AccountPassword>("/api/v1/accounts", { method: "POST", body: { username } }));
  });

  return (
    <SmallDialog title={t("New account")} isDirty={() => saving || username.trim() !== ""} onClose={onClose}>
      {(close) => (
        <form className="member-form" noValidate onSubmit={submit}>
          <label className={`form-field${error ? " is-invalid" : ""}`}>
            <span>{t("Username")}</span>
            <input
              name="username"
              value={username}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={error !== null || undefined}
              onChange={(event) => setUsername(event.target.value)}
            />
            <small className="field-hint">
              {t("Lowercase letters, digits, dot, dash or underscore. They sign in with it.")}
            </small>
          </label>
          <small className="field-hint">
            {t(
              "It starts in no wedding: they make their own, or you give them access to one. They get a temporary password that you send them.",
            )}
          </small>
          <ErrorMessage error={error} />
          <div className="link-dialog-actions">
            <button className="button button-secondary" type="button" onClick={close}>
              {t("Cancel")}
            </button>
            <button className="button button-primary" type="submit" disabled={saving} aria-busy={saving}>
              {t("Create")}
            </button>
          </div>
        </form>
      )}
    </SmallDialog>
  );
}

/** Fills in or corrects an account's email; empty removes it. */
function EmailDialog({
  account,
  onSaved,
  onClose,
}: {
  account: Account;
  onSaved: (account: Account) => void;
  onClose: () => void;
}) {
  const [email, setEmail] = useState(account.email ?? "");
  const typed = email.trim();
  const { error, saving, submit } = useSaving(async () => {
    if (!typed && account.email === null) throw new Error(t("Fill in an email."));
    onSaved(await api<Account>(`/api/v1/accounts/${account.id}`, { method: "PATCH", body: { email: typed || null } }));
  });

  return (
    <SmallDialog
      title={t("Email of {name}", { name: account.username })}
      isDirty={() => saving || typed !== (account.email ?? "")}
      onClose={onClose}
    >
      {(close) => (
        <form className="member-form" noValidate onSubmit={submit}>
          <label className={`form-field${error ? " is-invalid" : ""}`}>
            <span>{t("Email")}</span>
            <input
              name="email"
              type="email"
              value={email}
              autoComplete="off"
              autoCapitalize="none"
              spellCheck={false}
              aria-invalid={error !== null || undefined}
              onChange={(event) => setEmail(event.target.value)}
            />
            <small className="field-hint">
              {t("Nobody else can make an account with it. Nothing is sent to it, and it doesn't sign anyone in.")}
              {account.email !== null && ` ${t("Leave it empty to remove it.")}`}
            </small>
          </label>
          <ErrorMessage error={error} />
          <div className="link-dialog-actions">
            <button className="button button-secondary" type="button" onClick={close}>
              {t("Cancel")}
            </button>
            <button className="button button-primary" type="submit" disabled={saving} aria-busy={saving}>
              {t("Save")}
            </button>
          </div>
        </form>
      )}
    </SmallDialog>
  );
}
