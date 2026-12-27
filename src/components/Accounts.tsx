"use client";

import Link from "next/link";
import { useEffect, useState, type FormEvent } from "react";

import { api } from "@/lib/client/api";
import { formatDateTime } from "@/lib/client/format";
import type { Account, AccountPassword } from "@/lib/domain/accounts";
import { t, tServer } from "@/lib/i18n";

import { Loading } from "./Loading";
import { PasswordDialog, PasswordNote } from "./MemberDialogs";
import { usePlanner } from "./PlannerContext";
import { ConfirmDialog, SmallDialog } from "./SmallDialog";
import { useToast } from "./Toast";

const ROLE_NAME: Record<Account["weddings"][number]["role"], string> = { admin: "Admin", editor: "Editor", viewer: "Viewer" };

const byName = (a: Account, b: Account) => a.username.localeCompare(b.username);

/** Every account on the server and the weddings it is in. Only for the master account. */
export function Accounts() {
  const showToast = useToast();
  const { isMaster, username, reloadAccount } = usePlanner();
  const [accounts, setAccounts] = useState<Account[] | null>(null);
  const [adding, setAdding] = useState(false);
  const [asking, setAsking] = useState<{ about: "password" | "email" | "delete"; account: Account } | null>(null);
  const [made, setMade] = useState<AccountPassword | null>(null);

  useEffect(() => {
    if (!isMaster) return;
    let cancelled = false;
    api<Account[]>("/api/v1/accounts")
      .then((loaded) => !cancelled && setAccounts(loaded))
      .catch((error) => !cancelled && showToast(tServer((error as Error).message), true));
    return () => {
      cancelled = true;
    };
  }, [isMaster, showToast]);

  /** Shows the password in place of the dialog that made it. */
  function showPassword(result: AccountPassword) {
    setAccounts((current) => [...(current ?? []).filter((other) => other.id !== result.account.id), result.account].sort(byName));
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

  function emailSaved(saved: Account) {
    setAccounts((current) => current && current.map((other) => (other.id === saved.id ? saved : other)));
    setAsking(null);
    showToast(t("Email saved."));
    // The notice on the dashboard goes by it.
    if (saved.master) reloadAccount();
  }

  const weddingsOf = ({ weddings }: Account) =>
    weddings.length ? weddings.map(({ name, role, owner }) => `${name} (${t(owner ? "Owner" : ROLE_NAME[role])})`).join(", ") : t("In no wedding");

  return (
    <section className="page-content" aria-labelledby="accounts-title">
      <div className="page-heading">
        <div>
          <p className="eyebrow">{t("MASTER ACCOUNT")}</p>
          <h1 id="accounts-title">{t("All accounts")}</h1>
          <p className="page-description">{t("Everyone who can sign in, in any wedding. To change what someone may do in a wedding, open it and go to Members.")}</p>
        </div>
        <div className="heading-actions">
          <Link className="button button-secondary" href="/weddings">{t("Weddings")}</Link>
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
      ) : accounts === null ? (
        <Loading />
      ) : (
        <div className="wedding-lists">
          <ul className="wedding-list list-frame">
            {accounts.map((account) => (
              <li className="wedding" key={account.id} aria-label={account.username}>
                <div className="wedding-name">
                  <strong>{account.username}</strong>
                  {account.master && <span className="tag">{t("Master account")}</span>}
                  <small className="account-email">{account.email ?? t("No email")}{account.google && ` · ${t("Signs in with Google")}`}</small>
                  <small>{weddingsOf(account)}</small>
                  <small>{account.last_login_at === null ? t("Never signed in") : t("Last signed in: {when}", { when: formatDateTime(account.last_login_at) })}</small>
                  <PasswordNote expiresAt={account.temp_password_expires_at} />
                </div>
                {!(account.master && account.google) && (
                  <div className="wedding-actions">
                    {/* With Google linked it is the Google account's. */}
                    {!account.google && (
                      <button className="action-button" type="button" onClick={() => setAsking({ about: "email", account })}>{account.email === null ? t("Add an email") : t("Change the email")}</button>
                    )}
                    {!account.master && (
                      <>
                        <button className="action-button" type="button" onClick={() => setAsking({ about: "password", account })}>{t("Make a new password")}</button>
                        <button className="action-button delete" type="button" onClick={() => setAsking({ about: "delete", account })}>{t("Delete the account")}</button>
                      </>
                    )}
                  </div>
                )}
              </li>
            ))}
          </ul>
        </div>
      )}
      {adding && <NewAccountDialog onMade={showPassword} onClose={() => setAdding(false)} />}
      {asking?.about === "password" && (
        <ConfirmDialog
          title={t("New password for {name}", { name: asking.account.username })}
          text={t("The old password stops working, {name} is signed out everywhere and a linked Google account is unlinked.", { name: asking.account.username })}
          action={t("Make a new password")}
          onConfirm={async () => showPassword(await api<AccountPassword>(`/api/v1/accounts/${asking.account.id}/password`, { method: "POST" }))}
          onClose={() => setAsking(null)}
        />
      )}
      {asking?.about === "email" && <EmailDialog account={asking.account} onSaved={emailSaved} onClose={() => setAsking(null)} />}
      {asking?.about === "delete" && (
        <ConfirmDialog
          title={t("Delete the account {name}?", { name: asking.account.username })}
          text={t("They can no longer sign in and leave every wedding they are in. The weddings stay, also those they own, with what they changed. This can't be undone.")}
          action={t("Delete the account")}
          danger
          onConfirm={() => remove(asking.account)}
          onClose={() => setAsking(null)}
        />
      )}
      {made && <PasswordDialog username={made.account.username} password={made.password} onClose={() => setMade(null)} />}
    </section>
  );
}

function NewAccountDialog({ onMade, onClose }: { onMade: (made: AccountPassword) => void; onClose: () => void }) {
  const [username, setUsername] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!username.trim()) return setError(t("Fill in a username."));
    setSaving(true);
    setError(null);
    try {
      onMade(await api<AccountPassword>("/api/v1/accounts", { method: "POST", body: { username } }));
    } catch (failure) {
      setError(tServer((failure as Error).message));
      setSaving(false);
    }
  }

  return (
    <SmallDialog title={t("New account")} isDirty={() => saving || username.trim() !== ""} onClose={onClose}>
      {(close) => (
        <form className="member-form" noValidate onSubmit={save}>
          <label className={`form-field${error ? " is-invalid" : ""}`}>
            <span>{t("Username")}</span>
            <input name="username" value={username} autoComplete="off" autoCapitalize="none" spellCheck={false} aria-invalid={error !== null || undefined} onChange={(event) => setUsername(event.target.value)} />
            <small className="field-hint">{t("Lowercase letters, digits, dot, dash or underscore. They sign in with it.")}</small>
          </label>
          <small className="field-hint">{t("It starts in no wedding: they make their own, or you add them on a wedding's Members page. They get a temporary password that you send them.")}</small>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="link-dialog-actions">
            <button className="button button-secondary" type="button" onClick={close}>{t("Cancel")}</button>
            <button className="button button-primary" type="submit" disabled={saving} aria-busy={saving}>{t("Create")}</button>
          </div>
        </form>
      )}
    </SmallDialog>
  );
}

/** Fills in or corrects an account's email; empty removes it. */
function EmailDialog({ account, onSaved, onClose }: { account: Account; onSaved: (account: Account) => void; onClose: () => void }) {
  const [email, setEmail] = useState(account.email ?? "");
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const typed = email.trim();

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!typed && account.email === null) return setError(t("Fill in an email."));
    setSaving(true);
    setError(null);
    try {
      onSaved(await api<Account>(`/api/v1/accounts/${account.id}`, { method: "PATCH", body: { email: typed || null } }));
    } catch (failure) {
      setError(tServer((failure as Error).message));
      setSaving(false);
    }
  }

  return (
    <SmallDialog title={t("Email of {name}", { name: account.username })} isDirty={() => saving || typed !== (account.email ?? "")} onClose={onClose}>
      {(close) => (
        <form className="member-form" noValidate onSubmit={save}>
          <label className={`form-field${error ? " is-invalid" : ""}`}>
            <span>{t("Email")}</span>
            <input name="email" type="email" value={email} autoComplete="off" autoCapitalize="none" spellCheck={false} aria-invalid={error !== null || undefined} onChange={(event) => setEmail(event.target.value)} />
            <small className="field-hint">{t("Nobody else can make an account with it. Nothing is sent to it, and it doesn't sign anyone in.")}{account.email !== null && ` ${t("Leave it empty to remove it.")}`}</small>
          </label>
          {error && <p className="form-error" role="alert">{error}</p>}
          <div className="link-dialog-actions">
            <button className="button button-secondary" type="button" onClick={close}>{t("Cancel")}</button>
            <button className="button button-primary" type="submit" disabled={saving} aria-busy={saving}>{t("Save")}</button>
          </div>
        </form>
      )}
    </SmallDialog>
  );
}
